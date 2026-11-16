from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_
from backend.app.core.database import get_db
from backend.app.models.entities import (
    DepartmentShiftRate, Department, Shift, AttendanceDay, AuditLog, User
)
from backend.app.services.calculation_engine import CalculationEngine, round_half_up
from backend.app.api.deps import get_current_user, require_role

router = APIRouter(prefix="/rates", tags=["Department Shift Rates"])

class RateCreate(BaseModel):
    department_id: int
    shift_id: int
    daily_salary: float = Field(..., gt=0)
    standard_hours: float = Field(default=8.0, gt=0)
    ot_multiplier: float = Field(default=1.5, ge=1.0)
    effective_from: date
    is_active: bool = True

class RateUpdate(BaseModel):
    daily_salary: Optional[float] = None
    standard_hours: Optional[float] = None
    ot_multiplier: Optional[float] = None
    effective_from: Optional[date] = None
    is_active: Optional[bool] = None

class RateOut(BaseModel):
    id: int
    department_id: int
    department_name: Optional[str] = None
    shift_id: int
    shift_name: Optional[str] = None
    daily_salary: float
    standard_hours: float
    ot_multiplier: float
    effective_from: date
    is_active: bool
    created_at: Optional[datetime] = None
    created_by: Optional[str] = None
    impacted_unlocked_records: int = 0

    class Config:
        from_attributes = True

class ImpactPreviewRequest(BaseModel):
    department_id: int
    shift_id: int
    effective_from: date

class ImpactPreviewResponse(BaseModel):
    department_id: int
    shift_id: int
    effective_from: date
    unlocked_records_impacted: int
    warning_message: str

@router.get("", response_model=List[RateOut])
def list_rates(
    department_id: Optional[int] = Query(None),
    shift_id: Optional[int] = Query(None),
    active_only: bool = Query(False),
    db: Session = Depends(get_db)
):
    query = db.query(DepartmentShiftRate)
    if department_id:
        query = query.filter(DepartmentShiftRate.department_id == department_id)
    if shift_id:
        query = query.filter(DepartmentShiftRate.shift_id == shift_id)
    if active_only:
        query = query.filter(DepartmentShiftRate.is_active == True)

    rates = query.order_by(
        DepartmentShiftRate.department_id.asc(),
        DepartmentShiftRate.shift_id.asc(),
        DepartmentShiftRate.effective_from.desc()
    ).all()

    results = []
    for r in rates:
        results.append(RateOut(
            id=r.id,
            department_id=r.department_id,
            department_name=r.department.name if r.department else None,
            shift_id=r.shift_id,
            shift_name=r.shift.name if r.shift else None,
            daily_salary=float(r.daily_salary),
            standard_hours=float(r.standard_hours),
            ot_multiplier=float(r.ot_multiplier),
            effective_from=r.effective_from,
            is_active=r.is_active,
            created_at=r.created_at,
            created_by=r.created_by,
            impacted_unlocked_records=0
        ))
    return results

@router.post("/impact-preview", response_model=ImpactPreviewResponse)
def preview_rate_impact(
    payload: ImpactPreviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    impacted = CalculationEngine.check_backdated_rate_impact(
        db=db,
        department_id=payload.department_id,
        shift_id=payload.shift_id,
        effective_from=payload.effective_from
    )
    return ImpactPreviewResponse(
        department_id=payload.department_id,
        shift_id=payload.shift_id,
        effective_from=payload.effective_from,
        unlocked_records_impacted=impacted,
        warning_message=f"Applying rate from {payload.effective_from.strftime('%d-%m-%Y')} will recalculate {impacted} unlocked attendance records. Locked records will remain unchanged."
    )

@router.post("", response_model=RateOut, status_code=status.HTTP_201_CREATED)
def create_rate(
    payload: RateCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["ADMINISTRATOR", "ADMIN"]))
):
    # Check if department and shift exist
    dept = db.query(Department).filter(Department.id == payload.department_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    shift = db.query(Shift).filter(Shift.id == payload.shift_id).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")

    # Reject duplicate effective_from date for the same department and shift
    duplicate = db.query(DepartmentShiftRate).filter(
        DepartmentShiftRate.department_id == payload.department_id,
        DepartmentShiftRate.shift_id == payload.shift_id,
        DepartmentShiftRate.effective_from == payload.effective_from
    ).first()
    if duplicate:
        raise HTTPException(
            status_code=400,
            detail=f"A rate with effective date {payload.effective_from} already exists for {dept.name} / {shift.name}. Duplicate effective dates are rejected."
        )

    rate = DepartmentShiftRate(
        department_id=payload.department_id,
        shift_id=payload.shift_id,
        daily_salary=Decimal(str(payload.daily_salary)),
        standard_hours=Decimal(str(payload.standard_hours)),
        ot_multiplier=Decimal(str(payload.ot_multiplier)),
        effective_from=payload.effective_from,
        is_active=payload.is_active,
        created_by=current_user.username
    )
    db.add(rate)
    db.commit()
    db.refresh(rate)

    # Count unlocked records impacted
    impacted = CalculationEngine.check_backdated_rate_impact(
        db=db,
        department_id=rate.department_id,
        shift_id=rate.shift_id,
        effective_from=rate.effective_from
    )

    # Audit entry
    db.add(AuditLog(
        user_id=current_user.id,
        username=current_user.username,
        action="CREATE_DEPARTMENT_SHIFT_RATE",
        target_entity="DEPARTMENT_SHIFT_RATE",
        target_id=str(rate.id),
        details=f"Created rate for {dept.name} - {shift.name}: Daily ₹{payload.daily_salary}, Std {payload.standard_hours}h, OT {payload.ot_multiplier}x, Effective {payload.effective_from}",
        after_value=f'{{"daily_salary": {payload.daily_salary}, "standard_hours": {payload.standard_hours}, "ot_multiplier": {payload.ot_multiplier}, "effective_from": "{payload.effective_from}"}}'
    ))
    db.commit()

    return RateOut(
        id=rate.id,
        department_id=rate.department_id,
        department_name=dept.name,
        shift_id=rate.shift_id,
        shift_name=shift.name,
        daily_salary=float(rate.daily_salary),
        standard_hours=float(rate.standard_hours),
        ot_multiplier=float(rate.ot_multiplier),
        effective_from=rate.effective_from,
        is_active=rate.is_active,
        created_at=rate.created_at,
        created_by=rate.created_by,
        impacted_unlocked_records=impacted
    )

@router.put("/{rate_id}", response_model=RateOut)
def update_rate(
    rate_id: int,
    payload: RateUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["ADMINISTRATOR", "ADMIN"]))
):
    rate = db.query(DepartmentShiftRate).filter(DepartmentShiftRate.id == rate_id).first()
    if not rate:
        raise HTTPException(status_code=404, detail="Rate not found")

    before_snapshot = f'{{"daily_salary": {float(rate.daily_salary)}, "standard_hours": {float(rate.standard_hours)}, "ot_multiplier": {float(rate.ot_multiplier)}, "effective_from": "{rate.effective_from}", "is_active": {rate.is_active}}}'

    if payload.effective_from and payload.effective_from != rate.effective_from:
        duplicate = db.query(DepartmentShiftRate).filter(
            DepartmentShiftRate.department_id == rate.department_id,
            DepartmentShiftRate.shift_id == rate.shift_id,
            DepartmentShiftRate.effective_from == payload.effective_from,
            DepartmentShiftRate.id != rate.id
        ).first()
        if duplicate:
            raise HTTPException(status_code=400, detail="Another rate exists with that effective date.")
        rate.effective_from = payload.effective_from

    if payload.daily_salary is not None:
        rate.daily_salary = Decimal(str(payload.daily_salary))
    if payload.standard_hours is not None:
        rate.standard_hours = Decimal(str(payload.standard_hours))
    if payload.ot_multiplier is not None:
        rate.ot_multiplier = Decimal(str(payload.ot_multiplier))
    if payload.is_active is not None:
        rate.is_active = payload.is_active

    db.commit()
    db.refresh(rate)

    # Audit entry
    db.add(AuditLog(
        user_id=current_user.id,
        username=current_user.username,
        action="UPDATE_DEPARTMENT_SHIFT_RATE",
        target_entity="DEPARTMENT_SHIFT_RATE",
        target_id=str(rate.id),
        before_value=before_snapshot,
        after_value=f'{{"daily_salary": {float(rate.daily_salary)}, "standard_hours": {float(rate.standard_hours)}, "ot_multiplier": {float(rate.ot_multiplier)}, "effective_from": "{rate.effective_from}", "is_active": {rate.is_active}}}',
        reason="Rate configuration update"
    ))
    db.commit()

    return RateOut(
        id=rate.id,
        department_id=rate.department_id,
        department_name=rate.department.name if rate.department else None,
        shift_id=rate.shift_id,
        shift_name=rate.shift.name if rate.shift else None,
        daily_salary=float(rate.daily_salary),
        standard_hours=float(rate.standard_hours),
        ot_multiplier=float(rate.ot_multiplier),
        effective_from=rate.effective_from,
        is_active=rate.is_active,
        created_at=rate.created_at,
        created_by=rate.created_by,
        impacted_unlocked_records=0
    )

@router.delete("/{rate_id}")
def delete_or_deactivate_rate(
    rate_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["ADMINISTRATOR", "ADMIN"]))
):
    rate = db.query(DepartmentShiftRate).filter(DepartmentShiftRate.id == rate_id).first()
    if not rate:
        raise HTTPException(status_code=404, detail="Rate not found")

    # Check if rate is referenced in attendance_days
    usage_count = db.query(AttendanceDay).filter(AttendanceDay.rate_id == rate.id).count()
    if usage_count > 0:
        # Rows used by attendance are deactivated, never deleted (Section 1.6)
        rate.is_active = False
        db.commit()
        db.add(AuditLog(
            user_id=current_user.id,
            username=current_user.username,
            action="DEACTIVATE_DEPARTMENT_SHIFT_RATE",
            target_entity="DEPARTMENT_SHIFT_RATE",
            target_id=str(rate.id),
            details=f"Deactivated rate {rate.id} (used by {usage_count} attendance records; physical deletion prevented)."
        ))
        db.commit()
        return {"message": f"Rate is referenced by {usage_count} attendance records and has been deactivated rather than deleted."}
    else:
        db.delete(rate)
        db.commit()
        db.add(AuditLog(
            user_id=current_user.id,
            username=current_user.username,
            action="DELETE_DEPARTMENT_SHIFT_RATE",
            target_entity="DEPARTMENT_SHIFT_RATE",
            target_id=str(rate_id),
            details="Unreferenced rate deleted."
        ))
        db.commit()
        return {"message": "Rate deleted successfully."}
