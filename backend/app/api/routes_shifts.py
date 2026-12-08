from typing import List, Optional
from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import Shift, ShiftAssignment, Employee, AuditLog
from backend.app.schemas.schemas import ShiftOut, ShiftCreate
from backend.app.services.calculation_engine import WorkingHoursCalculationEngine
from backend.app.api.routes_roster import sync_shift_assignment

router = APIRouter(prefix="/shifts", tags=["Shifts"])

@router.get("", response_model=List[ShiftOut])
def list_shifts(db: Session = Depends(get_db)):
    return db.query(Shift).filter(Shift.is_active == True).order_by(Shift.id.asc()).all()

@router.post("", response_model=ShiftOut, status_code=status.HTTP_201_CREATED)
def create_shift(payload: ShiftCreate, db: Session = Depends(get_db)):
    existing = db.query(Shift).filter(Shift.shift_code == payload.shift_code.upper()).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Shift code '{payload.shift_code}' already exists")

    # Verify duration and overnight
    raw_h, brk_h, net_h, overnight = WorkingHoursCalculationEngine.calculate_single_session_duration(
        payload.start_time, payload.end_time, payload.break_duration_minutes, payload.is_overnight
    )

    shift = Shift(
        name=payload.name,
        shift_code=payload.shift_code.upper(),
        start_time=payload.start_time,
        end_time=payload.end_time,
        break_duration_minutes=payload.break_duration_minutes,
        duration_hours=net_h,
        is_overnight=overnight or payload.is_overnight,
        category=payload.category,
        color_code=payload.color_code
    )
    db.add(shift)
    db.commit()
    db.refresh(shift)
    return shift

@router.get("/assignments")
def list_shift_assignments(
    target_date: Optional[date] = Query(None),
    shift_id: Optional[int] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(ShiftAssignment)
    if target_date:
        query = query.filter(
            ShiftAssignment.start_date <= target_date,
            (ShiftAssignment.end_date >= target_date) | (ShiftAssignment.end_date.is_(None))
        )
    if shift_id:
        query = query.filter(ShiftAssignment.shift_id == shift_id)

    assignments = query.all()
    results = []
    for a in assignments:
        emp = a.employee
        results.append({
            "id": a.id,
            "employee_id": emp.id,
            "employee_code": emp.employee_id,
            "employee_name": f"{emp.first_name} {emp.last_name}",
            "department": emp.department.name if emp.department else "Spinning",
            "shift_id": a.shift_id,
            "shift_name": a.shift.name,
            "shift_code": a.shift.shift_code,
            "start_date": str(a.start_date),
            "end_date": str(a.end_date) if a.end_date else "Ongoing"
        })
    return results

@router.post("/assignments")
def assign_shift(
    employee_id: int,
    shift_id: int,
    start_date: date,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db)
):
    emp = db.query(Employee).filter(Employee.id == employee_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")
    shift = db.query(Shift).filter(Shift.id == shift_id).first()
    if not shift:
        raise HTTPException(status_code=404, detail="Shift not found")

    sync_shift_assignment(db, employee_id, shift_id, effective=start_date, end_date=end_date, backdate_first=False)
    # Employees page reads shift_id first, so both columns must change together
    emp.shift_id = shift_id
    emp.default_shift_id = shift_id
    db.commit()
    assignment = (
        db.query(ShiftAssignment)
        .filter(ShiftAssignment.employee_id == employee_id, ShiftAssignment.start_date == start_date)
        .order_by(ShiftAssignment.id.desc()).first()
    )
    return {"message": "Shift successfully assigned", "assignment_id": assignment.id if assignment else None}

