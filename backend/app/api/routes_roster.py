"""
Single source of truth for "who is on which shift, and were they there?"

Both the Shift Management page and the Leave & Absence page read from
GET /api/v1/roster so they can never disagree.

Shift for a date  : active ShiftAssignment > employee.shift_id/default_shift_id > shift on the day's record
Present           : ANY of attendance_records, attendance_days, daily_work_summaries, work_sessions says present
Auto-absent       : rostered on a shift, shift has started, no present signal, no leave, not a weekly off
"""
from datetime import date, datetime, timedelta
from typing import Optional, Dict, List
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from backend.app.core.database import get_db
from backend.app.models.entities import (
    Employee, Shift, ShiftAssignment, AttendanceRecord, AttendanceDay,
    DailyWorkSummary, WorkSession, LeaveApplication,
)

router = APIRouter(prefix="/roster", tags=["Roster"])

PRESENT = {"PRESENT", "P", "LATE", "HALF_DAY", "HD", "HALF DAY"}
ABSENT = {"ABSENT", "A"}
LEAVE = {"LEAVE", "L", "ON_LEAVE"}
OFF = {"WEEKLY_OFF", "WO", "HOLIDAY", "H"}


def sync_shift_assignment(db: Session, employee_id: int, shift_id: Optional[int],
                          effective: Optional[date] = None, end_date: Optional[date] = None,
                          backdate_first: bool = True):
    """Keep shift_assignments in step with the employee's shift so the two never drift apart."""
    if not shift_id:
        return
    start = effective or date.today()
    # First ever assignment: start it at the joining date so past rosters stay correct
    if backdate_first and end_date is None and not db.query(ShiftAssignment.id).filter(ShiftAssignment.employee_id == employee_id).first():
        emp = db.get(Employee, employee_id)
        joined = (emp.joining_date or emp.date_of_joining) if emp else None
        if joined and joined < start:
            start = joined
    current = (
        db.query(ShiftAssignment)
        .filter(
            ShiftAssignment.employee_id == employee_id,
            ShiftAssignment.start_date <= start,
            (ShiftAssignment.end_date.is_(None)) | (ShiftAssignment.end_date >= start),
        )
        .order_by(ShiftAssignment.start_date.desc())
        .first()
    )
    if current and current.shift_id == shift_id and end_date is None:
        return
    if current:
        if current.start_date >= start:
            current.shift_id = shift_id
            current.end_date = end_date
            return
        current.end_date = start - timedelta(days=1)
    db.add(ShiftAssignment(employee_id=employee_id, shift_id=shift_id, start_date=start, end_date=end_date))


def _mins(t: Optional[str]) -> Optional[int]:
    if not t:
        return None
    try:
        h, m = (t.split(":") + ["0"])[:2]
        return int(h) * 60 + int(m)
    except ValueError:
        return None


def _txt(v) -> str:
    return (v or "").strip() if isinstance(v, str) else ""


@router.get("")
def get_roster(
    target_date: Optional[date] = Query(None),
    shift_code: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    today = date.today()
    d = target_date or today
    is_future = d > today
    now_min = datetime.now().hour * 60 + datetime.now().minute

    shifts = db.query(Shift).order_by(Shift.id.asc()).all()
    shift_by_id = {s.id: s for s in shifts}
    shift_by_code = {s.shift_code: s for s in shifts}

    # ---- load everything for the day in six queries ----
    assignments: Dict[int, ShiftAssignment] = {}
    for a in (
        db.query(ShiftAssignment)
        .filter(ShiftAssignment.start_date <= d,
                (ShiftAssignment.end_date.is_(None)) | (ShiftAssignment.end_date >= d))
        .order_by(ShiftAssignment.start_date.asc(), ShiftAssignment.id.asc())
        .all()
    ):
        assignments[a.employee_id] = a  # latest start wins

    rec_by = {r.employee_id: r for r in db.query(AttendanceRecord).filter(AttendanceRecord.date == d).order_by(AttendanceRecord.id.asc())}
    day_by = {r.employee_id: r for r in db.query(AttendanceDay).filter(AttendanceDay.work_date == d).order_by(AttendanceDay.id.asc())}
    sum_by = {r.employee_id: r for r in db.query(DailyWorkSummary).filter(DailyWorkSummary.work_date == d).order_by(DailyWorkSummary.id.asc())}
    sess_by: Dict[int, List[WorkSession]] = {}
    for s in db.query(WorkSession).filter(WorkSession.work_date == d).order_by(WorkSession.start_time.asc()):
        sess_by.setdefault(s.employee_id, []).append(s)
    leave_by: Dict[int, LeaveApplication] = {}
    for l in (
        db.query(LeaveApplication)
        .filter(LeaveApplication.status != "REJECTED", LeaveApplication.start_date <= d, LeaveApplication.end_date >= d)
        .order_by(LeaveApplication.id.asc())
    ):
        if l.employee_id not in leave_by or l.status == "APPROVED":
            leave_by[l.employee_id] = l

    rows = []
    for emp in db.query(Employee).order_by(Employee.employee_id.asc()).all():
        if (emp.status or emp.employment_status or "ACTIVE").upper() != "ACTIVE":
            continue
        joined = emp.joining_date or emp.date_of_joining
        if joined and joined > d:
            continue

        rec, day, summ = rec_by.get(emp.id), day_by.get(emp.id), sum_by.get(emp.id)
        sessions = sess_by.get(emp.id, [])
        leave = leave_by.get(emp.id)

        # ---- which shift ----
        shift, source = None, "NONE"
        asg = assignments.get(emp.id)
        if asg and asg.shift_id in shift_by_id:
            shift, source = shift_by_id[asg.shift_id], "ASSIGNMENT"
        elif (emp.shift_id or emp.default_shift_id) in shift_by_id:
            shift, source = shift_by_id[emp.shift_id or emp.default_shift_id], "EMPLOYEE_DEFAULT"
        else:
            code = (rec.shift_code if rec else None) or (summ.assigned_shift_code if summ else None)
            if code in shift_by_code:
                shift, source = shift_by_code[code], "ATTENDANCE"

        # ---- were they there ----
        signals = []
        if rec: signals.append((rec.status or "").upper())
        if day:
            signals.append((day.status or "").upper())
            if (day.worked_minutes or 0) > 0: signals.append("PRESENT")
        if summ: signals.append((summ.attendance_status or "").upper())
        if sessions: signals.append("PRESENT")
        present = any(s in PRESENT for s in signals) or bool(rec and rec.check_in_time)
        marked_absent = any(s in ABSENT for s in signals)
        marked_leave = any(s in LEAVE for s in signals)
        marked_off = any(s in OFF for s in signals)

        in_time = (rec.check_in_time if rec and rec.check_in_time else (sessions[0].start_time if sessions else None))
        out_time = (rec.check_out_time if rec and rec.check_out_time else (sessions[-1].end_time if sessions else None))
        hours = (rec.total_hours if rec else None) or (summ.total_recorded_hours if summ else None) or (sum(s.duration_hours or 0 for s in sessions) or None)

        started = True
        if d > today:
            started = False
        elif d == today and shift:
            sm = _mins(shift.start_time)
            started = sm is None or now_min >= sm

        absence_source, remarks = None, _txt(rec.remarks if rec else None) or _txt(day.remarks if day else None)
        if present and not is_future:
            status = "PRESENT"
        elif leave:
            status = "ON_LEAVE" if leave.status == "APPROVED" else "LEAVE_PENDING"
        elif marked_leave:
            status = "ON_LEAVE"
        elif is_future:
            status = "SCHEDULED"
        elif marked_off:
            status = "OFF"
        elif marked_absent:
            status, absence_source = "ABSENT", "MARKED"
        elif shift is None:
            status = "UNASSIGNED"
        elif not started:
            status = "NOT_STARTED"
        else:
            status, absence_source = "ABSENT", "AUTO"
            remarks = remarks or "No attendance record"

        rows.append({
            "employee_pk": emp.id,
            "employee_code": emp.employee_code or emp.employee_id,
            "name": (emp.name or f"{emp.first_name or ''} {emp.last_name or ''}".strip()),
            "department": emp.department.name if emp.department else None,
            "shift_code": shift.shift_code if shift else None,
            "shift_name": shift.name if shift else None,
            "shift_source": source,
            "status": status,
            "absence_source": absence_source,
            "in_time": in_time,
            "out_time": out_time,
            "hours": hours,
            "leave_type": leave.leave_type.name if leave and leave.leave_type else None,
            "leave_period": f"{leave.start_date} to {leave.end_date}" if leave else None,
            "leave_reason": leave.reason if leave else None,
            "remarks": remarks or None,
        })

    # ---- headcounts per shift (before filtering) ----
    counts: Dict[str, int] = {"ALL": len(rows), "UNASSIGNED": 0}
    for r in rows:
        k = r["shift_code"] or "UNASSIGNED"
        counts[k] = counts.get(k, 0) + 1

    # "CURRENT" = whichever 12h shift is running right now
    sel = (shift_code or "ALL").upper()
    if sel == "CURRENT":
        sel = "ALL"
        for s in shifts:
            a_, b_ = _mins(s.start_time), _mins(s.end_time)
            if not s.is_active or a_ is None or b_ is None or a_ == b_:
                continue
            if (a_ < b_ and a_ <= now_min < b_) or (a_ > b_ and (now_min >= a_ or now_min < b_)):
                sel = s.shift_code
                break
    if sel == "UNASSIGNED":
        rows = [r for r in rows if r["shift_code"] is None]
    elif sel != "ALL":
        rows = [r for r in rows if r["shift_code"] == sel]

    summary = {k: 0 for k in ["PRESENT", "ABSENT", "ON_LEAVE", "LEAVE_PENDING", "NOT_STARTED", "SCHEDULED", "OFF", "UNASSIGNED"]}
    for r in rows:
        summary[r["status"]] += 1
    summary["rostered"] = len(rows)
    summary["auto_absent"] = sum(1 for r in rows if r["absence_source"] == "AUTO")
    summary["attendance_rate"] = None if (is_future or not rows or summary["NOT_STARTED"] == len(rows)) else round(100 * summary["PRESENT"] / len(rows), 1)

    return {
        "date": str(d),
        "is_future": is_future,
        "shift_code": sel,
        "shifts": [
            {"id": s.id, "code": s.shift_code, "name": s.name, "start_time": s.start_time, "end_time": s.end_time,
             "duration_hours": s.duration_hours, "is_overnight": bool(s.is_overnight), "headcount": counts.get(s.shift_code, 0)}
            for s in shifts if s.is_active
        ],
        "counts": counts,
        "summary": summary,
        "rows": rows,
    }
