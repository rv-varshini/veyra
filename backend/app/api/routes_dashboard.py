from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from backend.app.core.database import get_db
from backend.app.models.entities import (
    Employee, Department, Shift, DailyWorkSummary, AttendanceRecord,
    PayrollRun, LeaveApplication, WorkSession
)
from backend.app.schemas.schemas import DashboardStats

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

@router.get("/stats", response_model=DashboardStats)
def get_dashboard_stats(
    target_date: Optional[date] = Query(None),
    department_id: Optional[int] = Query(None),
    shift_code: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    query_date = target_date or date.today()

    total_employees = db.query(Employee).count()
    active_employees = db.query(Employee).filter(Employee.employment_status == "ACTIVE").count()

    # Query attendance records for this date
    att_query = db.query(AttendanceRecord).filter(AttendanceRecord.date == query_date)
    if department_id:
        att_query = att_query.join(Employee).filter(Employee.department_id == department_id)
    if shift_code:
        att_query = att_query.filter(AttendanceRecord.shift_code == shift_code)

    att_records = att_query.all()
    present_today = sum(1 for a in att_records if a.status in ["PRESENT", "LATE", "HALF_DAY"])
    absent_today = sum(1 for a in att_records if a.status == "ABSENT")
    late_today = sum(1 for a in att_records if a.status == "LATE" or (a.late_minutes and a.late_minutes > 0))
    on_leave_today = sum(1 for a in att_records if a.status == "LEAVE")

    # If no attendance record seeded yet today, fallback to active employee count or summary counts
    sum_query = db.query(DailyWorkSummary).filter(DailyWorkSummary.work_date == query_date)
    if department_id:
        sum_query = sum_query.join(Employee).filter(Employee.department_id == department_id)
    if shift_code:
        sum_query = sum_query.filter(DailyWorkSummary.assigned_shift_code == shift_code)

    summaries = sum_query.all()
    if summaries:
        total_hours = sum(s.total_recorded_hours for s in summaries)
        extra_hours = sum(s.extra_shift_hours for s in summaries)
        ot_hours = sum(s.eligible_ot_hours for s in summaries)
        if not att_records:
            present_today = sum(1 for s in summaries if s.attendance_status in ["PRESENT", "LATE", "HALF_DAY"])
            late_today = sum(1 for s in summaries if s.late_minutes > 0 or s.attendance_status == "LATE")
    else:
        total_hours = present_today * 12.0
        extra_hours = 0.0
        ot_hours = 0.0

    # Pending approvals
    pending_leaves = db.query(LeaveApplication).filter(LeaveApplication.status == "PENDING").count()
    pending_payroll = db.query(PayrollRun).filter(PayrollRun.status.in_(["DRAFT", "CALCULATED"])).count()

    # Department headcounts
    depts = db.query(Department).filter(Department.is_active == True).all()
    dept_headcounts = []
    for d in depts:
        count = db.query(Employee).filter(Employee.department_id == d.id, Employee.employment_status == "ACTIVE").count()
        dept_headcounts.append({"department": d.name, "count": count, "code": d.code})

    # Shift attendance
    shifts = db.query(Shift).filter(Shift.is_active == True).all()
    shift_stats = []
    for s in shifts:
        s_count = sum(1 for a in att_records if a.shift_code == s.shift_code)
        shift_stats.append({
            "shift_name": s.name,
            "shift_code": s.shift_code,
            "count": s_count if att_records else 0,
            "is_overnight": s.is_overnight
        })

    # Recent work sessions
    recent_sessions_db = db.query(WorkSession).order_by(WorkSession.id.desc()).limit(6).all()
    recent_sessions = []
    for ws in recent_sessions_db:
        emp = ws.employee
        recent_sessions.append({
            "id": ws.id,
            "employee_id": emp.employee_id if emp else "SPN",
            "employee_name": f"{emp.first_name} {emp.last_name}" if emp else "Worker",
            "department": emp.department.name if emp and emp.department else "Spinning",
            "work_date": str(ws.work_date),
            "session_type": ws.session_type,
            "start_time": ws.start_time,
            "end_time": ws.end_time,
            "duration_hours": ws.duration_hours,
            "is_overnight": ws.is_overnight,
            "approval_status": ws.approval_status
        })

    return DashboardStats(
        total_employees=total_employees,
        active_employees=active_employees,
        present_today=present_today,
        absent_today=absent_today,
        late_today=late_today,
        on_leave_today=on_leave_today,
        total_working_hours_today=round(total_hours, 1),
        extra_shift_hours_today=round(extra_hours, 1),
        overtime_hours_today=round(ot_hours, 1),
        pending_approvals=pending_leaves,
        pending_payroll=pending_payroll,
        department_headcounts=dept_headcounts,
        shift_attendance=shift_stats,
        recent_work_sessions=recent_sessions
    )

