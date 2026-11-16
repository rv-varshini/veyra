from datetime import date, datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import (
    WorkSession, DailyWorkSummary, AttendanceRecord, Employee, Shift, AuditLog
)
from backend.app.schemas.schemas import WorkSessionCreate, WorkSessionOut, DailyWorkSummaryOut
from backend.app.services.calculation_engine import (
    WorkingHoursCalculationEngine, SessionCalculationInput
)
from backend.app.api.deps import get_current_user

router = APIRouter(prefix="/work", tags=["Daily Work Register"])

class MultiSessionEntryItem(BaseModel):
    session_type: str = "REGULAR_SHIFT" # REGULAR_SHIFT, EXTRA_SHIFT, OVERTIME_CALLOUT
    start_time: str
    end_time: str
    break_duration_minutes: int = 0
    assigned_shift_id: Optional[int] = None
    is_overnight: Optional[bool] = None
    is_24_hour: Optional[bool] = None
    remarks: Optional[str] = None

class MultiSessionCreateRequest(BaseModel):
    employee_id: int
    work_date: date
    assigned_shift_code: str = "M"
    sessions: List[MultiSessionEntryItem]

def _recalculate_day_summary(db: Session, employee_id: int, work_date: date, shift_code: str = "M"):
    # Fetch all work sessions for this employee and date
    db_sessions = db.query(WorkSession).filter(
        WorkSession.employee_id == employee_id,
        WorkSession.work_date == work_date
    ).all()

    # Look up shift details
    shift = db.query(Shift).filter(Shift.shift_code == shift_code).first()
    if not shift and shift_code in ["A", "MS"]:
        shift = db.query(Shift).filter(Shift.shift_code.in_(["M", "A"])).first()
    elif not shift and shift_code in ["B", "C", "NS"]:
        shift = db.query(Shift).filter(Shift.shift_code.in_(["N", "C"])).first()

    sched_hours = shift.duration_hours if shift else 12.0
    shift_start = shift.start_time if shift else "08:00"
    shift_end = shift.end_time if shift else "20:00"

    calc_inputs = [
        SessionCalculationInput(
            session_type=s.session_type,
            start_time=s.start_time,
            end_time=s.end_time,
            break_duration_minutes=s.break_duration_minutes,
            is_overnight=s.is_overnight,
            is_24_hour=(s.duration_hours >= 23.5 or (s.start_time == s.end_time and s.is_overnight))
        ) for s in db_sessions
    ]

    calc_result = WorkingHoursCalculationEngine.calculate_daily_work(
        sessions=calc_inputs,
        assigned_shift_code=shift_code,
        scheduled_hours=sched_hours,
        shift_start=shift_start,
        shift_end=shift_end,
        ot_threshold_hours=sched_hours
    )

    summary = db.query(DailyWorkSummary).filter(
        DailyWorkSummary.employee_id == employee_id,
        DailyWorkSummary.work_date == work_date
    ).first()

    if not summary:
        summary = DailyWorkSummary(
            employee_id=employee_id,
            work_date=work_date
        )
        db.add(summary)

    summary.assigned_shift_code = shift_code
    summary.regular_hours = calc_result.regular_hours
    summary.extra_shift_hours = calc_result.extra_shift_hours
    summary.eligible_ot_hours = calc_result.eligible_ot_hours
    summary.total_recorded_hours = calc_result.total_recorded_hours
    summary.net_payable_hours = calc_result.net_payable_hours
    summary.late_minutes = calc_result.late_minutes
    summary.early_exit_minutes = calc_result.early_exit_minutes
    summary.attendance_status = calc_result.attendance_status
    summary.approval_status = "APPROVED"

    # Also update or insert AttendanceRecord
    att = db.query(AttendanceRecord).filter(
        AttendanceRecord.employee_id == employee_id,
        AttendanceRecord.date == work_date
    ).first()
    if not att:
        att = AttendanceRecord(employee_id=employee_id, date=work_date)
        db.add(att)

    att.status = calc_result.attendance_status
    att.total_hours = calc_result.total_recorded_hours
    att.regular_hours = calc_result.regular_hours
    att.extra_hours = calc_result.extra_shift_hours
    att.ot_hours = calc_result.eligible_ot_hours
    att.late_minutes = calc_result.late_minutes
    att.shift_code = shift_code

    db.commit()
    return summary

@router.get("/summaries", response_model=List[DailyWorkSummaryOut])
def list_daily_work_summaries(
    target_date: Optional[date] = Query(None),
    department_id: Optional[int] = Query(None),
    shift_code: Optional[str] = Query(None),
    approval_status: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(DailyWorkSummary)
    if target_date:
        query = query.filter(DailyWorkSummary.work_date == target_date)
    if shift_code:
        query = query.filter(DailyWorkSummary.assigned_shift_code == shift_code)
    if approval_status:
        query = query.filter(DailyWorkSummary.approval_status == approval_status)
    if department_id:
        query = query.join(Employee).filter(Employee.department_id == department_id)

    summaries = query.order_by(DailyWorkSummary.work_date.desc(), DailyWorkSummary.id.desc()).all()

    results = []
    for s in summaries:
        emp = s.employee
        dept_name = emp.department.name if emp and emp.department else "Spinning"
        emp_code = emp.employee_id if emp else f"ID-{s.employee_id}"
        emp_name = f"{emp.first_name} {emp.last_name}" if emp else "Unknown"

        # Fetch child sessions
        sessions = db.query(WorkSession).filter(
            WorkSession.employee_id == s.employee_id,
            WorkSession.work_date == s.work_date
        ).all()

        sess_outs = [
            WorkSessionOut(
                id=ws.id,
                employee_id=ws.employee_id,
                employee_code=emp_code,
                employee_name=emp_name,
                department_name=dept_name,
                work_date=ws.work_date,
                session_type=ws.session_type,
                assigned_shift_id=ws.assigned_shift_id,
                start_time=ws.start_time,
                end_time=ws.end_time,
                break_duration_minutes=ws.break_duration_minutes,
                duration_hours=ws.duration_hours,
                is_overnight=ws.is_overnight,
                approval_status=ws.approval_status,
                remarks=ws.remarks
            ) for ws in sessions
        ]

        out = DailyWorkSummaryOut(
            id=s.id,
            employee_id=s.employee_id,
            employee_code=emp_code,
            employee_name=emp_name,
            department_name=dept_name,
            work_date=s.work_date,
            assigned_shift_code=s.assigned_shift_code,
            scheduled_hours=s.scheduled_hours,
            regular_hours=s.regular_hours,
            extra_shift_hours=s.extra_shift_hours,
            eligible_ot_hours=s.eligible_ot_hours,
            total_recorded_hours=s.total_recorded_hours,
            break_hours=s.break_hours,
            net_payable_hours=s.net_payable_hours,
            late_minutes=s.late_minutes,
            early_exit_minutes=s.early_exit_minutes,
            is_overnight=s.is_overnight,
            attendance_status=s.attendance_status,
            approval_status=s.approval_status,
            notes=s.notes,
            sessions=sess_outs
        )
        results.append(out)

    return results

@router.get("/sessions", response_model=List[WorkSessionOut])
def list_work_sessions(
    target_date: Optional[date] = Query(None),
    employee_id: Optional[int] = Query(None),
    session_type: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(WorkSession)
    if target_date:
        query = query.filter(WorkSession.work_date == target_date)
    if employee_id:
        query = query.filter(WorkSession.employee_id == employee_id)
    if session_type:
        query = query.filter(WorkSession.session_type == session_type)

    sessions = query.order_by(WorkSession.work_date.desc(), WorkSession.id.desc()).all()
    results = []
    for s in sessions:
        emp = s.employee
        results.append(WorkSessionOut(
            id=s.id,
            employee_id=s.employee_id,
            employee_code=emp.employee_id if emp else None,
            employee_name=f"{emp.first_name} {emp.last_name}" if emp else None,
            department_name=emp.department.name if emp and emp.department else None,
            work_date=s.work_date,
            session_type=s.session_type,
            assigned_shift_id=s.assigned_shift_id,
            start_time=s.start_time,
            end_time=s.end_time,
            break_duration_minutes=s.break_duration_minutes,
            duration_hours=s.duration_hours,
            is_overnight=s.is_overnight,
            approval_status=s.approval_status,
            remarks=s.remarks
        ))
    return results

@router.post("/multi-session")
def create_multiple_sessions(
    payload: MultiSessionCreateRequest,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    emp = db.query(Employee).filter(Employee.id == payload.employee_id).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    created_ids = []
    for item in payload.sessions:
        raw_h, brk_h, net_h, overnight = WorkingHoursCalculationEngine.calculate_single_session_duration(
            item.start_time, item.end_time, item.break_duration_minutes, item.is_overnight, item.is_24_hour
        )

        ws = WorkSession(
            employee_id=payload.employee_id,
            work_date=payload.work_date,
            session_type=item.session_type,
            assigned_shift_id=item.assigned_shift_id or emp.default_shift_id,
            start_time=item.start_time,
            end_time=item.end_time,
            break_duration_minutes=item.break_duration_minutes,
            duration_hours=net_h,
            is_overnight=overnight,
            remarks=item.remarks,
            approval_status="APPROVED"
        )
        db.add(ws)
        db.flush()
        created_ids.append(ws.id)

    db.commit()

    # Recalculate daily work and update attendance
    summary = _recalculate_day_summary(
        db, payload.employee_id, payload.work_date, payload.assigned_shift_code
    )

    db.add(AuditLog(
        username=current_user.username if current_user else "admin",
        action="RECORD_MULTI_SESSION",
        target_entity="DAILY_WORK_SUMMARY",
        target_id=str(summary.id),
        details=f"Recorded {len(payload.sessions)} sessions for {emp.employee_id} on {payload.work_date}. Total: {summary.total_recorded_hours}h"
    ))
    db.commit()

    return {
        "message": f"Successfully recorded {len(payload.sessions)} work sessions",
        "created_session_ids": created_ids,
        "daily_summary": {
            "regular_hours": summary.regular_hours,
            "extra_shift_hours": summary.extra_shift_hours,
            "total_recorded_hours": summary.total_recorded_hours,
            "attendance_status": summary.attendance_status
        }
    }

@router.put("/sessions/{id}")
def update_work_session(
    id: int,
    session_type: Optional[str] = None,
    start_time: Optional[str] = None,
    end_time: Optional[str] = None,
    break_duration_minutes: Optional[int] = None,
    remarks: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user = Depends(get_current_user)
):
    ws = db.query(WorkSession).filter(WorkSession.id == id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Work session not found")

    if session_type:
        ws.session_type = session_type
    if start_time:
        ws.start_time = start_time
    if end_time:
        ws.end_time = end_time
    if break_duration_minutes is not None:
        ws.break_duration_minutes = break_duration_minutes
    if remarks:
        ws.remarks = remarks

    raw_h, brk_h, net_h, overnight = WorkingHoursCalculationEngine.calculate_single_session_duration(
        ws.start_time, ws.end_time, ws.break_duration_minutes
    )
    ws.duration_hours = net_h
    ws.is_overnight = overnight
    db.commit()

    # Recalculate summary for that day
    _recalculate_day_summary(db, ws.employee_id, ws.work_date)

    db.add(AuditLog(
        username=current_user.username if current_user else "admin",
        action="UPDATE_WORK_SESSION",
        target_entity="WORK_SESSION",
        target_id=str(ws.id),
        details=f"Session {ws.id} updated: {ws.start_time}-{ws.end_time}, Duration: {ws.duration_hours}h"
    ))
    db.commit()

    return {"message": "Session updated successfully", "duration_hours": ws.duration_hours}

