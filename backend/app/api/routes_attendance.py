from datetime import date
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import AttendanceRecord, Employee, AuditLog, Shift
from backend.app.schemas.schemas import AttendanceRecordOut, AttendanceRecordCreate
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/attendance", tags=["Attendance"])

class MarkAttendanceRequest(BaseModel):
    employee_id: int
    date: date
    status: str = "PRESENT" # PRESENT, ABSENT, HALF_DAY, LATE, LEAVE, WEEKLY_OFF, HOLIDAY
    check_in_time: Optional[str] = "08:00"
    check_out_time: Optional[str] = "20:00"
    total_hours: float = 12.0
    shift_code: str = "M"
    remarks: Optional[str] = None

@router.get("", response_model=List[AttendanceRecordOut])
def list_attendance(
    target_date: Optional[date] = Query(None),
    department_id: Optional[int] = Query(None),
    shift_code: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(AttendanceRecord)
    if target_date:
        query = query.filter(AttendanceRecord.date == target_date)
    if shift_code:
        query = query.filter(AttendanceRecord.shift_code == shift_code)
    if status:
        query = query.filter(AttendanceRecord.status == status)
    if department_id:
        query = query.join(Employee).filter(Employee.department_id == department_id)

    records = query.order_by(AttendanceRecord.date.desc(), AttendanceRecord.id.desc()).all()

    results = []
    for r in records:
        emp = r.employee
        results.append(AttendanceRecordOut(
            id=r.id,
            employee_id=r.employee_id,
            employee_code=emp.employee_id if emp else None,
            employee_name=f"{emp.first_name} {emp.last_name}" if emp else None,
            department_name=emp.department.name if emp and emp.department else None,
            date=r.date,
            status=r.status,
            check_in_time=r.check_in_time,
            check_out_time=r.check_out_time,
            total_hours=r.total_hours,
            regular_hours=r.regular_hours,
            extra_hours=r.extra_hours,
            ot_hours=r.ot_hours,
            shift_code=r.shift_code,
            remarks=r.remarks
        ))
    return results

@router.post("/mark")
def mark_attendance(
    payload: MarkAttendanceRequest,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    emp = db.query(Employee).filter(Employee.id == payload.employee_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    rec = db.query(AttendanceRecord).filter(
        AttendanceRecord.employee_id == payload.employee_id,
        AttendanceRecord.date == payload.date
    ).first()

    if not rec:
        rec = AttendanceRecord(
            employee_id=payload.employee_id,
            date=payload.date
        )
        db.add(rec)

    rec.status = payload.status
    rec.check_in_time = payload.check_in_time
    rec.check_out_time = payload.check_out_time
    rec.total_hours = payload.total_hours
    shift = db.query(Shift).filter(Shift.shift_code == payload.shift_code).first()
    max_reg = shift.duration_hours if shift else 12.0
    rec.regular_hours = min(payload.total_hours, max_reg)
    rec.shift_code = payload.shift_code
    rec.remarks = payload.remarks

    db.add(AuditLog(
        username=current_user.username if current_user else "admin",
        action="MARK_ATTENDANCE",
        target_entity="ATTENDANCE_RECORD",
        target_id=f"{emp.employee_id}:{payload.date}",
        details=f"Marked attendance status {payload.status} with {payload.total_hours} hours"
    ))
    db.commit()
    db.refresh(rec)

    return {"message": "Attendance recorded successfully", "id": rec.id, "status": rec.status}

@router.post("/{id}/approve")
def approve_attendance(
    id: int,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    rec = db.query(AttendanceRecord).filter(AttendanceRecord.id == id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    rec.supervisor_approved = True
    rec.hr_approved = True
    db.commit()
    return {"message": "Attendance verified and approved"}

