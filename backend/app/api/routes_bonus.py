from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import BonusScheme, BonusRecord, Employee, AuditLog
from backend.app.schemas.schemas import BonusRecordOut, BonusRecordCreate
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/bonuses", tags=["Bonus & Incentives"])

@router.get("/schemes")
def list_bonus_schemes(db: Session = Depends(get_db)):
    return db.query(BonusScheme).filter(BonusScheme.is_active == True).all()

@router.get("", response_model=List[BonusRecordOut])
def list_bonus_records(
    payout_month: Optional[str] = Query(None),
    employee_id: Optional[int] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(BonusRecord)
    if payout_month:
        query = query.filter(BonusRecord.payout_month == payout_month)
    if employee_id:
        query = query.filter(BonusRecord.employee_id == employee_id)

    records = query.order_by(BonusRecord.id.desc()).all()
    results = []
    for r in records:
        emp = r.employee
        results.append(BonusRecordOut(
            id=r.id,
            employee_id=r.employee_id,
            employee_code=emp.employee_id if emp else None,
            employee_name=f"{emp.first_name} {emp.last_name}" if emp else None,
            bonus_name=r.bonus_name,
            amount=r.amount,
            payout_month=r.payout_month,
            status=r.status
        ))
    return results

@router.post("", response_model=BonusRecordOut, status_code=status.HTTP_201_CREATED)
def grant_bonus(
    payload: BonusRecordCreate,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    emp = db.query(Employee).filter(Employee.id == payload.employee_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    rec = BonusRecord(
        employee_id=payload.employee_id,
        bonus_name=payload.bonus_name,
        amount=payload.amount,
        payout_month=payload.payout_month,
        status="APPROVED"
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)

    return BonusRecordOut(
        id=rec.id,
        employee_id=rec.employee_id,
        employee_code=emp.employee_id,
        employee_name=f"{emp.first_name} {emp.last_name}",
        bonus_name=rec.bonus_name,
        amount=rec.amount,
        payout_month=rec.payout_month,
        status=rec.status
    )

