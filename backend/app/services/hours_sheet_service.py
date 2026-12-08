"""
Hours Sheet Service
-------------------
Turns a "wide" Excel/CSV sheet like

    Emp ID | Name  | d1 | d2   | d3
    101    | san   | 12 | 10.5 | 6
    102    | sanjay| 4  | 9    | 8.5

(hours worked per person per day) into a summary workbook:

    Emp ID | Name | Days Worked | Absent Days | Hours Worked | OT Hours |
    Total Hours | Daily Salary (8h) | Hourly Salary | Salary (selected days)

Rules (all configurable through the function arguments):
  * A day with hours > 0 counts as a worked day; blank / 0 / "A" = absent.
  * Per day: regular hours = min(hours, standard_hours)
             OT hours      = max(hours - standard_hours, 0)
    e.g. 10.5 h -> 8 regular + 2.5 OT.
  * Hourly salary = daily salary / standard_hours.
  * Salary = regular_hours * hourly + OT_hours * hourly * ot_multiplier.
    (ot_multiplier defaults to 1.0 = OT paid at the normal hourly rate.
     Set it to 1.5 or 2.0 if the mill pays a premium - confirm with the owner.)
  * Daily salary comes from (first match wins):
        1. a "Daily Wage" / "Wage" / "Rate" column in the uploaded sheet
        2. the employee master (wage_lookup)
        3. default_daily_wage
    If none is found the salary cells are left blank and a warning is added.
"""
import io
import re
import calendar
from datetime import date, datetime, timedelta
from dataclasses import dataclass, field
from typing import Dict, Any, List, Optional, Tuple

import openpyxl
import pandas as pd
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ID_HEADERS = {
    "emp id", "empid", "employee id", "employeeid", "id", "emp no", "emp code",
    "e sno", "esno", "sno", "s no", "s.no", "emp sno", "e id", "eid", "worker id", "worker no"
}
NAME_HEADERS = {
    "name", "employee name", "emp name", "employee",
    "e name", "ename", "worker name", "worker", "operator", "operator name"
}
WAGE_HEADERS = {"wage", "daily wage", "daily salary", "rate", "daily rate", "salary"}
ABSENT_MARKERS = {"A", "AB", "ABS", "ABSENT", "OFF", "WO", "-", "--", "—", "X"}
LEAVE_MARKERS = {"L", "LEAVE", "LWP", "PL", "CL", "SL", "ML"}


@dataclass
class ParsedSheet:
    day_labels: List[str]
    rows: List[dict]            # {emp_id, name, hours: [float...], wage: Optional[float]}
    has_wage_column: bool
    warnings: List[str] = field(default_factory=list)
    parsed_dates: List[Optional[str]] = field(default_factory=list) # YYYY-MM-DD if header is date


def normalise_emp_id(value) -> str:
    """101, 101.0 and ' 101 ' all become '101'; text IDs are upper-cased."""
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return str(value).strip().upper()


def _clean_header(h) -> str:
    return re.sub(r"\s+", " ", str(h).strip().lower().replace("_", " "))


def parse_header_date(header_str: Any, default_year: int = 2026) -> Optional[date]:
    """
    Parses date representations in column headers:
      - 16/5/26, 22/10/26, 24/11/2026 (DD/MM/YY or DD/MM/YYYY)
      - 16-5-26, 22-10-2026
      - 2026-10-22, 2026-10-22 00:00:00
      - Excel serial date numbers (e.g. 45620)
      - datetime, date, pandas Timestamp instances
    """
    if header_str is None:
        return None
    if isinstance(header_str, (datetime, date)):
        return header_str.date() if isinstance(header_str, datetime) else header_str
    if hasattr(header_str, "to_pydatetime"):
        return header_str.to_pydatetime().date()

    # Check for Excel serial number (days since 1899-12-30)
    try:
        val_float = float(header_str)
        if 35000 < val_float < 60000:
            return (datetime(1899, 12, 30) + timedelta(days=int(val_float))).date()
    except (ValueError, TypeError):
        pass

    s = str(header_str).strip()
    if not s or s.lower() in ("nan", "none", "unnamed"):
        return None

    # Strip time part if present (e.g. '2026-10-22 00:00:00' -> '2026-10-22')
    if " " in s:
        s = s.split(" ")[0].strip()

    # Match DD/MM/YY or DD/MM/YYYY or DD-MM-YY or DD-MM-YYYY (e.g. 16/5/26 or 24/11/26)
    m1 = re.match(r'^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$', s)
    if m1:
        d, m, y = int(m1.group(1)), int(m1.group(2)), int(m1.group(3))
        if y < 100:
            y += 2000
        try:
            return date(y, m, d)
        except ValueError:
            pass

    # Match YYYY-MM-DD or YYYY/MM/DD
    m2 = re.match(r'^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$', s)
    if m2:
        y, m, d = int(m2.group(1)), int(m2.group(2)), int(m2.group(3))
        try:
            return date(y, m, d)
        except ValueError:
            pass

    # Fallback with python-dateutil (dayfirst=True for Indian spinning mill formats)
    try:
        from dateutil import parser
        parsed_dt = parser.parse(s, dayfirst=True)
        return parsed_dt.date()
    except Exception:
        pass

    return None


def _read_dataframe(contents: bytes, filename: str) -> pd.DataFrame:
    name = (filename or "").lower()
    buf = io.BytesIO(contents)
    if name.endswith(".csv"):
        return pd.read_csv(buf, dtype=object)
    return pd.read_excel(buf, dtype=object)


def parse_hours_sheet(contents: bytes, filename: str) -> ParsedSheet:
    df = _read_dataframe(contents, filename)
    # Clean whitespace from column names (e.g. 'd2 ' -> 'd2', '22/10/26 ' -> '22/10/26')
    df.columns = [str(c).strip() for c in df.columns]
    df = df.dropna(how="all")
    if df.empty:
        raise ValueError("The file has no data rows.")

    cols = list(df.columns)
    id_col = next((c for c in cols if _clean_header(c) in ID_HEADERS), None)
    name_col = next((c for c in cols if _clean_header(c) in NAME_HEADERS), None)
    wage_col = next((c for c in cols if _clean_header(c) in WAGE_HEADERS), None)

    # Fallback: first column = ID, second = Name (matches the sample layout)
    if id_col is None:
        id_col = cols[0]
    if name_col is None:
        name_col = next((c for c in cols if c != id_col), None)

    day_cols = [c for c in cols if c not in (id_col, name_col, wage_col)
                and not str(c).lower().startswith("unnamed")]
    if not day_cols:
        raise ValueError("No day columns found. Expected columns like d1, d2 or dates like 22/10/26 after Emp ID and Name.")

    parsed_dates = [str(parse_header_date(c)) if parse_header_date(c) else None for c in day_cols]

    warnings: List[str] = []
    rows: List[dict] = []
    seen = set()

    for idx, rec in df.iterrows():
        excel_row = idx + 2
        emp_id = normalise_emp_id(rec[id_col])
        if not emp_id:
            warnings.append(f"Row {excel_row}: missing Emp ID - row skipped.")
            continue
        if emp_id in seen:
            warnings.append(f"Row {excel_row}: duplicate Emp ID {emp_id} - both rows are included separately.")
        seen.add(emp_id)

        name = "" if name_col is None or pd.isna(rec[name_col]) else str(rec[name_col]).strip()

        hours: List[float] = []
        statuses: List[str] = []
        for c in day_cols:
            raw = rec[c]
            raw_s = str(raw).strip().upper() if raw is not None and not (isinstance(raw, float) and pd.isna(raw)) else ""
            if not raw_s:
                hours.append(0.0)
                statuses.append("BLANK")
                continue
            if raw_s in LEAVE_MARKERS:
                hours.append(0.0)
                statuses.append("LEAVE")
                continue
            if raw_s in ABSENT_MARKERS:
                hours.append(0.0)
                statuses.append("ABSENT")
                continue
            try:
                h = float(raw)
            except (TypeError, ValueError):
                warnings.append(f"Row {excel_row}, {c}: '{raw}' is not a number - counted as absent.")
                hours.append(0.0)
                statuses.append("ABSENT")
                continue
            if h < 0 or h > 24:
                warnings.append(f"Row {excel_row}, {c}: {h} hours looks wrong (must be 0-24) - please check.")
            hours.append(max(h, 0.0))
            statuses.append("PRESENT" if h > 0 else "ABSENT")

        wage = None
        if wage_col is not None and not pd.isna(rec[wage_col]):
            try:
                wage = float(rec[wage_col])
            except (TypeError, ValueError):
                warnings.append(f"Row {excel_row}: wage '{rec[wage_col]}' is not a number - ignored.")

        rows.append({"emp_id": emp_id, "name": name, "hours": hours, "wage": wage, "statuses": statuses})

    if not rows:
        raise ValueError("No valid employee rows found.")

    return ParsedSheet(
        day_labels=[str(c) for c in day_cols],
        rows=rows,
        has_wage_column=wage_col is not None,
        warnings=warnings,
        parsed_dates=parsed_dates,
    )


def compute_summary(
    parsed: ParsedSheet,
    day_from: int = 1,
    day_to: Optional[int] = None,
    standard_hours: float = 8.0,
    ot_multiplier: float = 1.0,
    default_daily_wage: Optional[float] = None,
    wage_lookup: Optional[Dict[str, float]] = None,
) -> Tuple[List[dict], List[str], Tuple[int, int]]:
    """Returns (result_rows, warnings, (day_from, day_to)) with 1-based inclusive day numbers."""
    total_days = len(parsed.day_labels)
    day_to = total_days if day_to is None else day_to
    if standard_hours <= 0:
        raise ValueError("Standard hours per day must be greater than 0.")
    if ot_multiplier < 0:
        raise ValueError("OT multiplier cannot be negative.")
    if not (1 <= day_from <= total_days) or not (1 <= day_to <= total_days) or day_from > day_to:
        raise ValueError(f"Invalid day range. The file has {total_days} day columns (1 to {total_days}).")

    wage_lookup = wage_lookup or {}
    warnings = list(parsed.warnings)
    results: List[dict] = []

    for r in parsed.rows:
        selected = r["hours"][day_from - 1: day_to]
        worked = [h for h in selected if h > 0]
        regular = sum(min(h, standard_hours) for h in worked)
        ot = sum(max(h - standard_hours, 0.0) for h in worked)

        daily = r["wage"]
        if daily is None:
            daily = wage_lookup.get(r["emp_id"])
        if daily is None:
            daily = default_daily_wage
        if daily is None:
            warnings.append(f"Emp ID {r['emp_id']} ({r['name']}): no wage found - salary left blank.")

        hourly = round(daily / standard_hours, 2) if daily is not None else None
        salary = None
        if daily is not None:
            hourly_exact = daily / standard_hours
            salary = round(regular * hourly_exact + ot * hourly_exact * ot_multiplier, 2)

        results.append({
            "emp_id": r["emp_id"],
            "name": r["name"],
            "days_worked": len(worked),
            "absent_days": len(selected) - len(worked),
            "hours_worked": round(regular, 2),
            "ot_hours": round(ot, 2),
            "total_hours": round(regular + ot, 2),
            "daily_salary": round(daily, 2) if daily is not None else None,
            "hourly_salary": hourly,
            "salary": salary,
        })
    return results, warnings, (day_from, day_to)


def build_summary_workbook(
    results: List[dict],
    warnings: List[str],
    parsed: ParsedSheet,
    day_range: Tuple[int, int],
    standard_hours: float,
    ot_multiplier: float,
) -> io.BytesIO:
    d_from, d_to = day_range
    n_days = d_to - d_from + 1
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Summary"

    std = f"{standard_hours:g}"
    headers = [
        "Emp ID", "Name", "Days Worked", "Absent Days", "Hours Worked",
        "OT Hours", "Total Hours", f"Daily Salary ({std}h)", "Hourly Salary",
        f"Salary ({n_days} days)",
    ]
    head_fill = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid")
    thin = Side(style="thin", color="CBD5E1")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    for ci, h in enumerate(headers, 1):
        c = ws.cell(row=1, column=ci, value=h)
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = head_fill
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        c.border = border
    ws.row_dimensions[1].height = 32

    keys = ["emp_id", "name", "days_worked", "absent_days", "hours_worked",
            "ot_hours", "total_hours", "daily_salary", "hourly_salary", "salary"]
    for ri, row in enumerate(results, 2):
        for ci, k in enumerate(keys, 1):
            value = row[k]
            # Write plain numeric IDs (101) as numbers, but keep IDs like "0101" as text
            if k == "emp_id" and value.isdigit() and not value.startswith("0"):
                value = int(value)
            c = ws.cell(row=ri, column=ci, value=value)
            c.border = border
            if k in ("hours_worked", "ot_hours", "total_hours"):
                c.number_format = "0.00"
            if k in ("daily_salary", "hourly_salary", "salary"):
                c.number_format = "#,##0.00"

    # Totals row (live formulas so edits in Excel keep working)
    last = len(results) + 1
    tr = last + 1
    ws.cell(row=tr, column=2, value="TOTAL").font = Font(bold=True)
    for ci in (3, 4, 5, 6, 7, 10):
        col = get_column_letter(ci)
        c = ws.cell(row=tr, column=ci, value=f"=SUM({col}2:{col}{last})")
        c.font = Font(bold=True)
        c.number_format = "#,##0.00" if ci == 10 else "0.00" if ci in (5, 6, 7) else "0"
    for ci in range(1, len(headers) + 1):
        ws.cell(row=tr, column=ci).border = border
        ws.cell(row=tr, column=ci).fill = PatternFill(start_color="E2E8F0", end_color="E2E8F0", fill_type="solid")

    for ci, h in enumerate(headers, 1):
        width = max(len(str(h)) + 2, 14)
        if ci == 2:
            width = max(width, 22)
        ws.column_dimensions[get_column_letter(ci)].width = width
    ws.freeze_panes = "C2"

    # Notes sheet: settings used + warnings, so the output is auditable
    notes = wb.create_sheet("Notes")
    lines = [
        ("Setting", "Value"),
        ("Days included", f"{parsed.day_labels[d_from - 1]} to {parsed.day_labels[d_to - 1]} ({n_days} days)"),
        ("Standard hours per day", standard_hours),
        ("OT counted above", f"{std} hours per day"),
        ("OT pay multiplier", ot_multiplier),
        ("Worked day", "any day with more than 0 hours"),
        ("Hourly salary", f"daily salary / {std}"),
        ("Salary", "regular hours x hourly + OT hours x hourly x OT multiplier"),
    ]
    for ri, (a, b) in enumerate(lines, 1):
        notes.cell(row=ri, column=1, value=a).font = Font(bold=(ri == 1))
        notes.cell(row=ri, column=2, value=b).font = Font(bold=(ri == 1))
    start = len(lines) + 2
    notes.cell(row=start, column=1, value="Warnings").font = Font(bold=True)
    if warnings:
        for i, w in enumerate(warnings, start + 1):
            notes.cell(row=i, column=1, value=w)
    else:
        notes.cell(row=start + 1, column=1, value="None")
    notes.column_dimensions["A"].width = 34
    notes.column_dimensions["B"].width = 60

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


MONTH_MAP = {
    'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6,
    'jul': 7, 'aug': 8, 'sep': 9, 'sept': 9, 'oct': 10, 'nov': 11, 'dec': 12,
    'january': 1, 'february': 2, 'march': 3, 'april': 4, 'june': 6,
    'july': 7, 'august': 8, 'september': 9, 'october': 10, 'november': 11, 'december': 12
}


def parse_period_from_filename_or_headers(
    filename: str, day_labels: List[str], reference_year: Optional[int] = None
) -> Dict[str, Any]:
    """
    Detects salary / attendance period from filenames like:
      - SEP_16-31.xlsx
      - OCT_01-15.xlsx
      - 16-30_NOV.csv
      - SEP16-30
    Also checks if headers contain actual date representations.
    """
    year = reference_year or date.today().year
    raw_name = filename.rsplit('.', 1)[0]

    p1 = re.search(r'([A-Za-z]+)[_ -]+(\d{1,2})[-_ to]+(\d{1,2})', raw_name)
    p2 = re.search(r'(\d{1,2})[-_ to]+(\d{1,2})[_ -]+([A-Za-z]+)', raw_name)

    month_str = None
    d_start = None
    d_end = None

    if p1:
        month_str, d_start, d_end = p1.group(1), int(p1.group(2)), int(p1.group(3))
    elif p2:
        d_start, d_end, month_str = int(p2.group(1)), int(p2.group(2)), p2.group(3)

    if month_str and month_str.lower() in MONTH_MAP:
        m_num = MONTH_MAP[month_str.lower()]
        _, max_days = calendar.monthrange(year, m_num)
        d_start = min(max(1, d_start), max_days)
        d_end = min(max(d_start, d_end), max_days)
        start_d = date(year, m_num, d_start)
        end_d = date(year, m_num, d_end)
        return {
            "detected": True,
            "period_name": raw_name,
            "month": m_num,
            "month_name": calendar.month_name[m_num],
            "start_day": d_start,
            "end_day": d_end,
            "year": year,
            "start_date": str(start_d),
            "end_date": str(end_d),
            "day_count": (end_d - start_d).days + 1
        }

    # Fallback: check column headers for date format like 22/10/26 or 2026-10-22
    valid_dates = [parse_header_date(c, default_year=year) for c in day_labels]
    valid_dates = [d for d in valid_dates if d is not None]
    if valid_dates:
        min_d = min(valid_dates)
        max_d = max(valid_dates)
        return {
            "detected": True,
            "period_name": f"{min_d.strftime('%d/%m/%y')} to {max_d.strftime('%d/%m/%y')}",
            "month": min_d.month,
            "month_name": calendar.month_name[min_d.month],
            "start_day": min_d.day,
            "end_day": max_d.day,
            "year": min_d.year,
            "start_date": str(min_d),
            "end_date": str(max_d),
            "day_count": len(valid_dates)
        }

    return {
        "detected": False,
        "period_name": raw_name,
        "start_date": str(date.today()),
        "day_count": len(day_labels)
    }


def reconcile_employees(parsed: ParsedSheet, db_session) -> Dict[str, Any]:
    """
    Reconciles rows from the sheet against the Employee database:
    1. Checks match by normalized employee_id or employee_code.
    2. If no ID match, checks normalized Name match.
    3. Categorises into matched and unmatched/missing workers.
    """
    from backend.app.models.entities import Employee

    emps = db_session.query(Employee).all()
    id_map = {}
    name_map = {}

    for e in emps:
        if e.employee_id:
            id_map[normalise_emp_id(e.employee_id)] = e
        if getattr(e, "employee_code", None):
            id_map[normalise_emp_id(e.employee_code)] = e

        # Normalized full name
        full_n = (e.name or f"{e.first_name or ''} {e.last_name or ''}").strip().lower()
        if full_n:
            name_map[full_n] = e
            clean_tokens = " ".join(full_n.split())
            name_map[clean_tokens] = e

    matched = []
    unmatched = []

    for idx, r in enumerate(parsed.rows):
        emp_id = r["emp_id"]
        raw_name = r["name"]
        clean_name = " ".join(raw_name.strip().lower().split())

        found_emp = None
        match_reason = None

        if emp_id and emp_id in id_map:
            found_emp = id_map[emp_id]
            match_reason = "ID"
        elif clean_name and clean_name in name_map:
            found_emp = name_map[clean_name]
            match_reason = "NAME"

        if found_emp:
            matched.append({
                "emp_id": emp_id,
                "name": raw_name,
                "db_id": found_emp.id,
                "db_code": found_emp.employee_code or found_emp.employee_id,
                "db_name": found_emp.name or f"{found_emp.first_name or ''} {found_emp.last_name or ''}".strip(),
                "matched_by": match_reason,
                "daily_wage": float(found_emp.basic_salary_or_daily_wage or 0.0),
                "excel_row": idx + 2
            })
        else:
            unmatched.append({
                "emp_id": emp_id,
                "name": raw_name,
                "excel_row": idx + 2,
                "wage": r.get("wage")
            })

    return {
        "matched": matched,
        "unmatched": unmatched,
        "total_matched": len(matched),
        "total_unmatched": len(unmatched)
    }


def sync_hours_sheet_to_attendance(
    db_session,
    parsed: ParsedSheet,
    day_from: int = 1,
    day_to: Optional[int] = None,
    start_date_str: Optional[str] = None,
    standard_hours: float = 8.0,
    filename: str = "Hours Sheet",
) -> Dict[str, Any]:
    """
    Commits daily attendance and work summaries for matched employees to the database,
    instantly reflecting on the Live Operational Dashboard.
    """
    from backend.app.models.entities import Employee, AttendanceRecord, DailyWorkSummary

    total_days = len(parsed.day_labels)
    day_to = total_days if day_to is None else day_to

    base_date = date.fromisoformat(start_date_str) if start_date_str else date.today()

    reconciliation = reconcile_employees(parsed, db_session)
    matched_by_emp_id = {m["emp_id"]: m for m in reconciliation["matched"]}

    records_created_or_updated = 0
    affected_dates = set()

    for r in parsed.rows:
        match_info = matched_by_emp_id.get(r["emp_id"])
        if not match_info:
            continue

        emp_db_id = match_info["db_id"]
        emp = db_session.query(Employee).filter(Employee.id == emp_db_id).first()
        if not emp:
            continue

        shift_code = "M"
        if getattr(emp, "default_shift", None) and emp.default_shift:
            shift_code = emp.default_shift.shift_code

        for d_idx in range(day_from, day_to + 1):
            offset = d_idx - day_from
            # Use explicit parsed date from column header if available (e.g. 22/10/26 -> 2026-10-22)
            if parsed.parsed_dates and (d_idx - 1) < len(parsed.parsed_dates) and parsed.parsed_dates[d_idx - 1]:
                work_d = date.fromisoformat(parsed.parsed_dates[d_idx - 1])
            else:
                work_d = base_date + timedelta(days=offset)
            affected_dates.add(str(work_d))

            hours = r["hours"][d_idx - 1] if (d_idx - 1) < len(r["hours"]) else 0.0
            day_statuses = r.get("statuses", [])
            explicit_st = day_statuses[d_idx - 1] if (d_idx - 1) < len(day_statuses) else None

            # Skip syncing future days if the supervisor left them blank
            if explicit_st == "BLANK" and work_d > date.today():
                continue

            status = "ABSENT" if explicit_st in ("ABSENT", "BLANK") else (explicit_st or ("PRESENT" if hours > 0 else "ABSENT"))
            reg_h = min(hours, standard_hours)
            ot_h = max(hours - standard_hours, 0.0)

            # 1. Update or create AttendanceRecord
            att = db_session.query(AttendanceRecord).filter(
                AttendanceRecord.employee_id == emp.id,
                AttendanceRecord.date == work_d
            ).first()

            if not att:
                att = AttendanceRecord(
                    employee_id=emp.id,
                    date=work_d,
                    status=status,
                    total_hours=hours,
                    regular_hours=reg_h,
                    extra_hours=ot_h,
                    ot_hours=ot_h,
                    shift_code=shift_code,
                    remarks=f"Imported from {filename}"
                )
                db_session.add(att)
            else:
                att.status = status
                att.total_hours = hours
                att.regular_hours = reg_h
                att.extra_hours = ot_h
                att.ot_hours = ot_h
                att.remarks = f"Updated via {filename}"

            # 2. Update or create DailyWorkSummary
            dws = db_session.query(DailyWorkSummary).filter(
                DailyWorkSummary.employee_id == emp.id,
                DailyWorkSummary.work_date == work_d
            ).first()

            if not dws:
                dws = DailyWorkSummary(
                    employee_id=emp.id,
                    work_date=work_d,
                    assigned_shift_code=shift_code,
                    scheduled_hours=standard_hours,
                    regular_hours=reg_h,
                    extra_shift_hours=0.0,
                    eligible_ot_hours=ot_h,
                    total_recorded_hours=hours,
                    break_hours=0.0,
                    net_payable_hours=hours,
                    late_minutes=0,
                    early_exit_minutes=0,
                    is_overnight=False,
                    attendance_status=status,
                    approval_status="APPROVED",
                    notes=f"Auto-calculated from {filename}"
                )
                db_session.add(dws)
            else:
                dws.regular_hours = reg_h
                dws.eligible_ot_hours = ot_h
                dws.total_recorded_hours = hours
                dws.net_payable_hours = hours
                dws.attendance_status = status
                dws.notes = f"Updated from {filename}"

            records_created_or_updated += 1

    db_session.commit()

    return {
        "success": True,
        "synced_employees": len(matched_by_emp_id),
        "synced_dates": day_to - day_from + 1,
        "total_records": records_created_or_updated,
        "start_date": str(base_date),
        "end_date": str(base_date + timedelta(days=max(0, day_to - day_from))),
        "affected_dates": sorted(list(affected_dates)),
        "unmatched_count": len(reconciliation["unmatched"])
    }


def generate_attendance_template(
    db_session,
    start_date_str: Optional[str] = None,
    num_days: int = 7,
    date_format: str = "DD/MM/YY"
) -> io.BytesIO:
    """
    Generates a pre-filled Excel attendance template containing all active workers
    (Emp ID, Worker Name, Daily Wage) and date column headers like 22/10/26, 23/10/26, etc.
    Matching user requirement: 'download the template like all the workers name and id
    and then we can add the date and then add the attendance then upload it date in top column can be like 22/10/26'
    """
    from backend.app.models.entities import Employee

    if start_date_str:
        parsed_d = parse_header_date(start_date_str)
        if parsed_d:
            base_d = parsed_d
        else:
            try:
                base_d = date.fromisoformat(start_date_str)
            except Exception:
                base_d = date.today()
    else:
        base_d = date.today()

    num_days = max(1, min(int(num_days), 31))

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Attendance Sheet"

    # Build date column headers
    date_cols = []
    for i in range(num_days):
        cur_d = base_d + timedelta(days=i)
        if date_format.upper() in ("DD/M/YY", "D/M/YY", "DD/MM/YY", "DD/MM/20YY"):
            # Generates 16/5/26 format matching user requirement
            header_str = f"{cur_d.day}/{cur_d.month}/{str(cur_d.year)[-2:]}"
        else:
            header_str = cur_d.strftime("%Y-%m-%d")
        date_cols.append((cur_d, header_str))

    headers = ["E_sno", "E_Name"] + [col[1] for col in date_cols]

    # Header styling (navy blue header with white text)
    head_fill = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid")
    head_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    date_fill = PatternFill(start_color="1E40AF", end_color="1E40AF", fill_type="solid")
    thin = Side(style="thin", color="CBD5E1")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    for ci, h in enumerate(headers, 1):
        cell = ws.cell(row=1, column=ci, value=h)
        cell.font = head_font
        cell.fill = date_fill if ci > 2 else head_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = border
    ws.row_dimensions[1].height = 28

    # Query all active employees
    employees = db_session.query(Employee).filter(Employee.status == "ACTIVE").order_by(Employee.id).all()
    if not employees:
        employees = db_session.query(Employee).order_by(Employee.id).all()

    for ri, emp in enumerate(employees, 2):
        emp_code = emp.employee_code or emp.employee_id or str(emp.id)
        emp_name = emp.display_name

        c1 = ws.cell(row=ri, column=1, value=int(emp_code) if str(emp_code).isdigit() else emp_code)
        c2 = ws.cell(row=ri, column=2, value=emp_name)
        c1.alignment = Alignment(horizontal="center", vertical="center")
        c2.alignment = Alignment(horizontal="left", vertical="center")
        c1.border = border
        c2.border = border

        # Cells under date columns left blank (NO 12 pre-filled) so supervisors type hours directly
        for ci in range(3, len(headers) + 1):
            c_day = ws.cell(row=ri, column=ci, value=None)
            c_day.alignment = Alignment(horizontal="center", vertical="center")
            c_day.border = border

    # Set column widths
    ws.column_dimensions["A"].width = 14
    ws.column_dimensions["B"].width = 24
    for ci in range(3, len(headers) + 1):
        col_letter = openpyxl.utils.get_column_letter(ci)
        ws.column_dimensions[col_letter].width = 12

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


def auto_register_missing_workers(
    db_session,
    workers: List[Dict[str, Any]],
    default_wage: float = 750.0,
    default_dept_id: Optional[int] = None,
    default_shift_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    Auto-registers unmatched workers from an uploaded spreadsheet into the Employee master table.
    Enables instant 1-click onboarding so uploaded hours immediately link to real workers.
    """
    from backend.app.models.entities import Employee, Department, Shift

    # Resolve default department and shift if not provided
    if not default_dept_id:
        dept = db_session.query(Department).filter(Department.name.ilike("%spinning%")).first()
        if not dept:
            dept = db_session.query(Department).first()
        default_dept_id = dept.id if dept else None

    if not default_shift_id:
        sh = db_session.query(Shift).filter(Shift.shift_code == "M").first()
        if not sh:
            sh = db_session.query(Shift).first()
        default_shift_id = sh.id if sh else None

    # Load existing identifiers to avoid duplicate creation
    existing_codes = set()
    existing_names = set()
    for e in db_session.query(Employee).all():
        if e.employee_id:
            existing_codes.add(normalise_emp_id(e.employee_id))
        if e.employee_code:
            existing_codes.add(normalise_emp_id(e.employee_code))
        if e.name:
            existing_names.add(e.name.strip().upper())
        if e.first_name:
            existing_names.add(e.first_name.strip().upper())

    created = []
    for w_idx, w in enumerate(workers, 1):
        raw_id = str(w.get("emp_id") or "").strip()
        raw_name = str(w.get("name") or "").strip()
        if not raw_id and not raw_name:
            continue

        norm_id = normalise_emp_id(raw_id) if raw_id else ""
        norm_name = raw_name.upper()

        if norm_id and norm_id in existing_codes:
            continue
        if not norm_id and norm_name in existing_names:
            continue

        wage = w.get("wage")
        try:
            daily_wage = float(wage) if wage is not None else default_wage
        except (ValueError, TypeError):
            daily_wage = default_wage

        code_to_use = raw_id if raw_id else f"EMP{w_idx:03d}"
        new_emp = Employee(
            employee_id=code_to_use,
            employee_code=code_to_use,
            name=raw_name or f"Worker {code_to_use}",
            first_name=raw_name or f"Worker {code_to_use}",
            last_name="",
            department_id=default_dept_id,
            default_shift_id=default_shift_id,
            basic_salary_or_daily_wage=daily_wage,
            wage_type="DAILY",
            status="ACTIVE",
            employment_status="ACTIVE",
            employment_type="DAILY_WAGE",
            date_of_joining=date.today(),
            joining_date=date.today(),
        )
        db_session.add(new_emp)
        created.append({
            "employee_id": code_to_use,
            "name": raw_name or f"Worker {code_to_use}",
            "wage": daily_wage
        })
        if norm_id:
            existing_codes.add(norm_id)
        if norm_name:
            existing_names.add(norm_name)

    db_session.commit()

    return {
        "success": True,
        "created_count": len(created),
        "workers": created
    }


