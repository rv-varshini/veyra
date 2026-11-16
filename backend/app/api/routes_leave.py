from datetime import date, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import LeaveType, LeaveApplication, Employee, AttendanceRecord, AuditLog
from backend.app.schemas.schemas import LeaveTypeOut, LeaveApplicationOut, LeaveApplicationCreate
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/leave", tags=["Leave Management"])

@router.get("/types", response_model=List[LeaveTypeOut])
def list_leave_types(db: Session = Depends(get_db)):
    return db.query(LeaveType).all()

@router.get("/applications", response_model=List[LeaveApplicationOut])
def list_leave_applications(
    employee_id: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(LeaveApplication)
    if employee_id:
        query = query.filter(LeaveApplication.employee_id == employee_id)
    if status:
        query = query.filter(LeaveApplication.status == status)

    apps = query.order_by(LeaveApplication.id.desc()).all()
    results = []
    for a in apps:
        emp = a.employee
        results.append(LeaveApplicationOut(
            id=a.id,
            employee_id=a.employee_id,
            employee_code=emp.employee_id if emp else None,
            employee_name=f"{emp.first_name} {emp.last_name}" if emp else None,
            leave_type_name=a.leave_type.name if a.leave_type else None,
            start_date=a.start_date,
            end_date=a.end_date,
            total_days=a.total_days,
            reason=a.reason,
            status=a.status,
            created_at=a.created_at
        ))
    return results

@router.post("/applications", response_model=LeaveApplicationOut, status_code=status.HTTP_201_CREATED)
def apply_leave(
    payload: LeaveApplicationCreate,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    emp = db.query(Employee).filter(Employee.id == payload.employee_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    leave_app = LeaveApplication(
        employee_id=payload.employee_id,
        leave_type_id=payload.leave_type_id,
        start_date=payload.start_date,
        end_date=payload.end_date,
        total_days=payload.total_days,
        reason=payload.reason,
        status="PENDING"
    )
    db.add(leave_app)
    db.commit()
    db.refresh(leave_app)

    return LeaveApplicationOut(
        id=leave_app.id,
        employee_id=leave_app.employee_id,
        employee_code=emp.employee_id,
        employee_name=f"{emp.first_name} {emp.last_name}",
        leave_type_name=leave_app.leave_type.name if leave_app.leave_type else None,
        start_date=leave_app.start_date,
        end_date=leave_app.end_date,
        total_days=leave_app.total_days,
        reason=leave_app.reason,
        status=leave_app.status,
        created_at=leave_app.created_at
    )

@router.post("/applications/{id}/action")
def take_leave_action(
    id: int,
    action: str = Query(..., pattern="^(APPROVE|REJECT)$"),
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    leave_app = db.query(LeaveApplication).filter(LeaveApplication.id == id).first()
    if not leave_app:
        raise HTTPException(status_code=404, detail="Leave application not found")

    if action == "APPROVE":
        leave_app.status = "APPROVED"
        leave_app.approved_by = current_user.username if current_user else "admin"

        # Update attendance records for the dates to LEAVE
        curr_dt = leave_app.start_date
        while curr_dt <= leave_app.end_date:
            att = db.query(AttendanceRecord).filter(
                AttendanceRecord.employee_id == leave_app.employee_id,
                AttendanceRecord.date == curr_dt
            ).first()
            if not att:
                att = AttendanceRecord(employee_id=leave_app.employee_id, date=curr_dt)
                db.add(att)
            att.status = "LEAVE"
            att.total_hours = 0.0
            att.regular_hours = 0.0
            att.remarks = f"Approved Leave ({leave_app.leave_type.code})"
            curr_dt += timedelta(days=1) if 'timedelta' in globals() else (curr_dt.replace(day=curr_dt.day+1))
    else:
        leave_app.status = "REJECTED"

    db.commit()
    return {"message": f"Leave application {leave_app.status.lower()} successfully"}
