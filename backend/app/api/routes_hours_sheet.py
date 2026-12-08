from typing import Dict, Optional, List, Any
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, Query, Body
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.models.entities import Employee
from backend.app.services.hours_sheet_service import (
    build_summary_workbook, compute_summary, normalise_emp_id, parse_hours_sheet,
    parse_period_from_filename_or_headers, reconcile_employees, sync_hours_sheet_to_attendance,
    generate_attendance_template, auto_register_missing_workers
)

router = APIRouter(prefix="/hours-sheet", tags=["Hours Sheet"])

MONTHLY_DIVISOR = 26  # a monthly wage is converted to a daily wage by dividing by 26 working days


def _check_filename(file: UploadFile):
    name = (file.filename or "").lower()
    if not name.endswith((".xlsx", ".xls", ".csv")):
        raise HTTPException(status_code=400, detail="Only .xlsx, .xls and .csv files are supported.")


def _master_wages(db: Session) -> Dict[str, float]:
    """Daily wage per employee from the employee master, keyed by normalised Employee ID."""
    wages: Dict[str, float] = {}
    for e in db.query(Employee).all():
        if e.basic_salary_or_daily_wage is None:
            continue
        daily = float(e.basic_salary_or_daily_wage)
        if (e.wage_type or "DAILY").upper() == "MONTHLY":
            daily = daily / MONTHLY_DIVISOR
        if e.employee_id:
            wages[normalise_emp_id(e.employee_id)] = daily
        if getattr(e, "employee_code", None):
            wages[normalise_emp_id(e.employee_code)] = daily
    return wages


@router.get("/template")
def download_attendance_template(
    start_date: Optional[str] = Query(None, description="Start date (YYYY-MM-DD or DD/MM/YY)"),
    days: int = Query(7, ge=1, le=31, description="Number of day columns (1-31)"),
    date_format: str = Query("DD/MM/YY", description="Date format in headers (DD/MM/YY or YYYY-MM-DD)"),
    db: Session = Depends(get_db)
):
    """
    Downloads an Excel attendance template pre-filled with all active workers' ID and Name,
    with date column headers (e.g. 22/10/26, 23/10/26...) ready for supervisors to fill attendance hours.
    """
    buf = generate_attendance_template(db, start_date_str=start_date, num_days=days, date_format=date_format)
    file_label = start_date.replace("/", "-") if start_date else "Master"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=MillCore_Attendance_Template_{file_label}.xlsx"}
    )


@router.post("/auto-register-missing")
def auto_register_workers(
    payload: Dict[str, Any] = Body(...),
    db: Session = Depends(get_db)
):
    """
    Auto-registers unmatched workers from an uploaded spreadsheet into the Employee master table.
    Enables instant 1-click onboarding so uploaded hours immediately link to real workers.
    """
    workers = payload.get("workers", [])
    default_wage = float(payload.get("default_wage", 750.0))
    dept_id = payload.get("department_id")
    shift_id = payload.get("shift_id")
    return auto_register_missing_workers(
        db_session=db,
        workers=workers,
        default_wage=default_wage,
        default_dept_id=dept_id,
        default_shift_id=shift_id
    )


@router.post("/preview")
async def preview_hours_sheet(
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """Reads the file and reports day count, period name detection, and master employee reconciliation."""
    _check_filename(file)
    try:
        content = await file.read()
        parsed = parse_hours_sheet(content, file.filename)
        period_info = parse_period_from_filename_or_headers(file.filename or "", parsed.day_labels)
        reconciliation = reconcile_employees(parsed, db)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not read the file: {e}")
    return {
        "employees": len(parsed.rows),
        "day_count": len(parsed.day_labels),
        "day_labels": parsed.day_labels,
        "has_wage_column": parsed.has_wage_column,
        "period_info": period_info,
        "reconciliation": reconciliation,
        "warnings": parsed.warnings[:25],
    }


@router.post("/sync-attendance")
async def sync_attendance_from_hours_sheet(
    file: UploadFile = File(...),
    day_from: int = Form(1),
    day_to: Optional[int] = Form(None),
    start_date: Optional[str] = Form(None),
    standard_hours: float = Form(8.0),
    db: Session = Depends(get_db),
):
    """Synchronizes daily attendance and hours to the live database, updating the executive dashboard."""
    _check_filename(file)
    try:
        content = await file.read()
        parsed = parse_hours_sheet(content, file.filename)
        res = sync_hours_sheet_to_attendance(
            db_session=db,
            parsed=parsed,
            day_from=day_from,
            day_to=day_to,
            start_date_str=start_date,
            standard_hours=standard_hours,
            filename=file.filename or "Hours Sheet"
        )
        return res
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Sync failed: {e}")


@router.post("/process")
async def process_hours_sheet(
    file: UploadFile = File(...),
    day_from: int = Form(1),
    day_to: Optional[int] = Form(None),          # empty = all days in the file
    standard_hours: float = Form(8.0),
    ot_multiplier: float = Form(1.0),
    default_daily_wage: Optional[float] = Form(None),
    use_master_wages: bool = Form(True),
    db: Session = Depends(get_db),
):
    _check_filename(file)
    try:
        parsed = parse_hours_sheet(await file.read(), file.filename)
        results, warnings, rng = compute_summary(
            parsed,
            day_from=day_from,
            day_to=day_to,
            standard_hours=standard_hours,
            ot_multiplier=ot_multiplier,
            default_daily_wage=default_daily_wage,
            wage_lookup=_master_wages(db) if use_master_wages else {},
        )
        buf = build_summary_workbook(results, warnings, parsed, rng, standard_hours, ot_multiplier)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not process the file: {e}")

    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=Hours_Salary_Summary.xlsx"},
    )
