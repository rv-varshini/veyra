from datetime import date
from typing import Optional, List
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from backend.app.core.database import get_db
from backend.app.models.entities import (
    Employee, Department, DailyWorkSummary, AttendanceRecord, PayrollRun, PayrollItem
)

router = APIRouter(prefix="/reports", tags=["Reports & Analytics"])

@router.get("/headcount")
def get_headcount_report(db: Session = Depends(get_db)):
    depts = db.query(Department).all()
    data = []
    total = 0
    for d in depts:
        count = db.query(Employee).filter(Employee.department_id == d.id).count()
        active = db.query(Employee).filter(Employee.department_id == d.id, Employee.employment_status == "ACTIVE").count()
        total += count
        data.append({
            "department": d.name,
            "code": d.code,
            "total_count": count,
            "active_count": active,
            "inactive_count": count - active
        })
    return {"total_employees": total, "by_department": data}

@router.get("/attendance-summary")
def get_attendance_summary_report(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(AttendanceRecord)
    if start_date:
        query = query.filter(AttendanceRecord.date >= start_date)
    if end_date:
        query = query.filter(AttendanceRecord.date <= end_date)

    records = query.all()
    present_cnt = sum(1 for r in records if r.status in ["PRESENT", "LATE"])
    absent_cnt = sum(1 for r in records if r.status == "ABSENT")
    half_day_cnt = sum(1 for r in records if r.status == "HALF_DAY")
    leave_cnt = sum(1 for r in records if r.status == "LEAVE")
    late_cnt = sum(1 for r in records if r.status == "LATE" or (r.late_minutes and r.late_minutes > 0))

    total = len(records)
    att_pct = round((present_cnt / total * 100.0), 1) if total > 0 else 0.0

    return {
        "total_records": total,
        "present": present_cnt,
        "absent": absent_cnt,
        "half_day": half_day_cnt,
        "leave": leave_cnt,
        "late_arrivals": late_cnt,
        "attendance_percentage": att_pct
    }

@router.get("/work-hours-summary")
def get_work_hours_summary(
    month_year: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    # Returns regular hours, extra shift hours, overtime hours aggregate
    summaries = db.query(DailyWorkSummary).all()
    total_reg = sum(s.regular_hours for s in summaries)
    total_extra = sum(s.extra_shift_hours for s in summaries)
    total_ot = sum(s.eligible_ot_hours for s in summaries)
    total_recorded = sum(s.total_recorded_hours for s in summaries)

    return {
        "total_recorded_hours": round(total_recorded, 1),
        "regular_hours": round(total_reg, 1),
        "extra_shift_hours": round(total_extra, 1),
        "eligible_ot_hours": round(total_ot, 1),
        "total_days_logged": len(summaries)
    }

