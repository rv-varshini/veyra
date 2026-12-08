import io
import json
import re
from datetime import date, datetime, timedelta
from typing import Dict, Any, List, Tuple, Optional
import pandas as pd
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from sqlalchemy.orm import Session
from backend.app.models.entities import (
    Employee, Shift, WorkSession, DailyWorkSummary, AttendanceRecord,
    ImportBatch, ImportRow, Department, Designation
)
from backend.app.services.calculation_engine import (
    WorkingHoursCalculationEngine, SessionCalculationInput
)
from backend.app.services.hours_sheet_service import parse_header_date, normalise_emp_id

class ExcelService:

    @classmethod
    def generate_work_register_template(cls) -> io.BytesIO:
        """
        Creates a formatted Excel template for daily work session entry.
        """
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Daily Work Register"

        headers = [
            "Employee ID", "Employee Name (Optional)", "Date (YYYY-MM-DD)",
            "Shift Code (M/N/24H)", "Session Type (REGULAR_SHIFT/EXTRA_SHIFT)",
            "Start Time (HH:MM)", "End Time (HH:MM)", "Break Minutes", "Remarks"
        ]

        # Header styling
        navy_fill = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid")
        white_bold = Font(name="Calibri", size=11, bold=True, color="FFFFFF")

        for col_idx, header in enumerate(headers, 1):
            cell = ws.cell(row=1, column=col_idx, value=header)
            cell.fill = navy_fill
            cell.font = white_bold
            cell.alignment = Alignment(horizontal="center", vertical="center")

        sample_rows = [
            ["SPN0101", "Murugan K", "2026-11-15", "M", "REGULAR_SHIFT", "08:00", "20:00", 0, "Morning shift 12h"],
            ["SPN0101", "Murugan K", "2026-11-15", "M", "EXTRA_SHIFT", "20:00", "23:00", 0, "Extra spinning spindle run"],
            ["SPN0102", "Palanisamy R", "2026-11-15", "M", "REGULAR_SHIFT", "08:00", "20:00", 0, "Morning shift 12h"],
            ["SPN0107", "Dharmaraj A", "2026-11-15", "N", "REGULAR_SHIFT", "20:00", "08:00", 0, "Night shift 12h (overnight)"],
            ["SPN0108", "Kannan R", "2026-11-15", "24H", "REGULAR_SHIFT", "08:00", "08:00", 0, "Continuous 24-hour shift (overnight)"]
        ]

        for row_idx, row_data in enumerate(sample_rows, 2):
            for col_idx, val in enumerate(row_data, 1):
                cell = ws.cell(row=row_idx, column=col_idx, value=val)
                cell.alignment = Alignment(horizontal="left", vertical="center")

        for col in ws.columns:
            max_len = max(len(str(cell.value or '')) for cell in col)
            col_letter = openpyxl.utils.get_column_letter(col[0].column)
            ws.column_dimensions[col_letter].width = max(max_len + 4, 14)

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        return buf

    @classmethod
    def parse_and_stage_excel(
        cls, db: Session, file_contents: bytes, filename: str
    ) -> ImportBatch:
        """
        Reads Excel/CSV, identifies columns, validates rows, detects duplicates,
        and saves into staged ImportBatch and ImportRow tables without yet committing
        to live production tables.
        """
        if filename.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(file_contents))
        else:
            df = pd.read_excel(io.BytesIO(file_contents))

        # Standardize column headers
        col_map = {}
        for col in df.columns:
            c_clean = str(col).strip().lower().replace("_", " ").replace("-", " ")
            if "emp" in c_clean and "id" in c_clean or c_clean == "employee id" or c_clean == "empid":
                col_map[col] = "employee_id"
            elif "date" in c_clean:
                col_map[col] = "work_date"
            elif "shift" in c_clean:
                col_map[col] = "shift_code"
            elif "start" in c_clean:
                col_map[col] = "start_time"
            elif "end" in c_clean:
                col_map[col] = "end_time"
            elif "type" in c_clean:
                col_map[col] = "session_type"
            elif "break" in c_clean:
                col_map[col] = "break_minutes"
            elif "remark" in c_clean or "note" in c_clean:
                col_map[col] = "remarks"

        df_mapped = df.rename(columns=col_map)

        # Check if file is a horizontal matrix attendance / hours sheet (like Book2.xlsx or template)
        has_explicit_session_cols = any(c in col_map.values() for c in ("start_time", "end_time"))
        day_cols = [c for c in df.columns if re.match(r'^(d\d+|day\d+|\d{1,2}[/.-]\d{1,2})', str(c).strip().lower()) or parse_header_date(c) is not None]

        if not has_explicit_session_cols and day_cols:
            id_col = next((c for c, m in col_map.items() if m == "employee_id"), df.columns[0])
            name_col = next((c for c in df.columns if any(k in str(c).lower() for k in ("name", "worker"))), None)

            base_date = date.today()
            unpivoted_rows = []
            for r_idx, r_val in df.iterrows():
                emp_id_val = str(r_val[id_col]).strip() if pd.notna(r_val[id_col]) else ""
                emp_name_val = str(r_val[name_col]).strip() if name_col and pd.notna(r_val[name_col]) else ""
                if not emp_id_val or emp_id_val.lower() == "nan":
                    continue
                for c_day in day_cols:
                    hours_val = r_val[c_day]
                    try:
                        h = float(hours_val) if pd.notna(hours_val) else 0.0
                    except (ValueError, TypeError):
                        h = 0.0

                    parsed_d = parse_header_date(c_day)
                    if parsed_d:
                        w_date = parsed_d.strftime("%Y-%m-%d")
                    else:
                        m_day = re.search(r'\d+', str(c_day))
                        day_num = int(m_day.group(0)) if m_day else 1
                        w_date = (base_date + timedelta(days=day_num - 1)).strftime("%Y-%m-%d")

                    # Calculate session time (standard mill morning start at 08:00)
                    start_h = 8
                    end_h = int(start_h + h) % 24
                    end_m = int(round((h % 1) * 60))
                    start_time_str = f"{start_h:02d}:00"
                    end_time_str = f"{end_h:02d}:{end_m:02d}" if h > 0 else "08:00"

                    unpivoted_rows.append({
                        "employee_id": emp_id_val,
                        "work_date": w_date,
                        "shift_code": "M",
                        "session_type": "REGULAR_SHIFT",
                        "start_time": start_time_str,
                        "end_time": end_time_str,
                        "break_minutes": 0,
                        "remarks": f"Hours sheet ({c_day}: {h}h) {emp_name_val}".strip()
                    })
            if unpivoted_rows:
                df_mapped = pd.DataFrame(unpivoted_rows)

        # Batch creation
        batch = ImportBatch(
            file_name=filename,
            import_type="WORK_REGISTER",
            status="VALIDATED",
            total_rows=len(df_mapped)
        )
        db.add(batch)
        db.flush()

        valid_count = 0
        error_count = 0

        # Query all active employees and shifts for fast memory lookup (multi-key)
        existing_employees = {}
        for e in db.query(Employee).all():
            if e.employee_id:
                existing_employees[str(e.employee_id).upper()] = e
                existing_employees[str(e.employee_id).lstrip("0").upper()] = e
            if getattr(e, "employee_code", None) and e.employee_code:
                existing_employees[str(e.employee_code).upper()] = e
                existing_employees[str(e.employee_code).lstrip("0").upper()] = e
            existing_employees[str(e.id)] = e
            if e.name:
                existing_employees[e.name.strip().upper()] = e
            if e.first_name:
                existing_employees[e.first_name.strip().upper()] = e

        existing_shifts = {s.shift_code.upper(): s for s in db.query(Shift).all()}

        for idx, row in df_mapped.iterrows():
            row_num = idx + 2 # Excel 1-based index with header
            row_dict = row.to_dict()
            is_valid = True
            errors = []

            # Clean and validate employee
            raw_emp_id = str(row_dict.get("employee_id", "")).strip().upper()
            if not raw_emp_id or raw_emp_id == "NAN":
                is_valid = False
                errors.append("Missing Employee ID")
            elif raw_emp_id not in existing_employees:
                is_valid = False
                errors.append(f"Employee ID '{raw_emp_id}' not found in master records")

            # Validate date
            raw_date = row_dict.get("work_date")
            try:
                if pd.isna(raw_date):
                    raise ValueError("Date is empty")
                if isinstance(raw_date, (datetime, date)):
                    clean_date = raw_date.strftime("%Y-%m-%d") if isinstance(raw_date, (datetime, date)) else str(raw_date)
                else:
                    clean_date = pd.to_datetime(raw_date).strftime("%Y-%m-%d")
            except Exception:
                is_valid = False
                errors.append("Invalid work date format")
                clean_date = str(raw_date)

            # Validate times
            raw_start = str(row_dict.get("start_time", "")).strip()
            raw_end = str(row_dict.get("end_time", "")).strip()
            if not raw_start or not raw_end:
                is_valid = False
                errors.append("Start time or End time is missing")
            else:
                m_s = re.match(r'^(\d{1,2}):(\d{2})', raw_start)
                m_e = re.match(r'^(\d{1,2}):(\d{2})', raw_end)
                if not m_s or not m_e:
                    is_valid = False
                    errors.append(f"Invalid time format (expected HH:MM, got '{raw_start}', '{raw_end}')")

            if is_valid:
                valid_count += 1
            else:
                error_count += 1

            clean_row_data = {
                "employee_id": raw_emp_id,
                "work_date": clean_date,
                "shift_code": str(row_dict.get("shift_code", "A")).strip().upper(),
                "session_type": str(row_dict.get("session_type", "REGULAR_SHIFT")).strip().upper(),
                "start_time": raw_start,
                "end_time": raw_end,
                "break_minutes": int(row_dict.get("break_minutes", 0) if pd.notna(row_dict.get("break_minutes")) else 0),
                "remarks": str(row_dict.get("remarks", "")) if pd.notna(row_dict.get("remarks")) else ""
            }

            import_row = ImportRow(
                batch_id=batch.id,
                row_number=row_num,
                raw_data=json.dumps(clean_row_data),
                is_valid=is_valid,
                validation_message="; ".join(errors) if errors else "Valid"
            )
            db.add(import_row)

        batch.valid_rows = valid_count
        batch.error_rows = error_count
        db.commit()
        db.refresh(batch)
        return batch

    @classmethod
    def commit_staged_batch(cls, db: Session, batch_id: int) -> Tuple[int, int]:
        """
        Commits all valid rows in a batch to live work_sessions, recalculates
        daily summaries and attendance records atomically.
        """
        batch = db.query(ImportBatch).filter(ImportBatch.id == batch_id).first()
        if not batch:
            raise ValueError(f"Batch {batch_id} not found")

        rows = db.query(ImportRow).filter(ImportRow.batch_id == batch_id, ImportRow.is_valid == True).all()
        emp_lookup = {e.employee_id.upper(): e for e in db.query(Employee).all()}
        shift_lookup = {s.shift_code.upper(): s for s in db.query(Shift).all()}

        affected_days: Dict[Tuple[int, date], List[SessionCalculationInput]] = {}
        inserted_count = 0

        for r in rows:
            data = json.loads(r.raw_data)
            emp = emp_lookup.get(data["employee_id"])
            if not emp:
                continue

            w_date = datetime.strptime(data["work_date"][:10], "%Y-%m-%d").date()
            s_code = data["shift_code"]
            shift = shift_lookup.get(s_code)
            if not shift and s_code in ["A", "MS"]:
                shift = shift_lookup.get("M", shift_lookup.get("A"))
            elif not shift and s_code in ["B", "C", "NS"]:
                shift = shift_lookup.get("N", shift_lookup.get("C"))

            is_24 = (s_code in ["24H", "24"] or data["start_time"] == data["end_time"])

            raw_h, brk_h, net_h, overnight = WorkingHoursCalculationEngine.calculate_single_session_duration(
                data["start_time"], data["end_time"], data["break_minutes"], is_24_hour=is_24
            )

            # Check if this exact session already exists to ensure idempotency
            existing_sess = db.query(WorkSession).filter(
                WorkSession.employee_id == emp.id,
                WorkSession.work_date == w_date,
                WorkSession.start_time == data["start_time"],
                WorkSession.end_time == data["end_time"]
            ).first()

            if not existing_sess:
                sess = WorkSession(
                    employee_id=emp.id,
                    work_date=w_date,
                    session_type=data.get("session_type", "REGULAR_SHIFT"),
                    assigned_shift_id=shift.id if shift else None,
                    start_time=data["start_time"],
                    end_time=data["end_time"],
                    break_duration_minutes=data["break_minutes"],
                    duration_hours=net_h,
                    is_overnight=overnight,
                    remarks=data.get("remarks")
                )
                db.add(sess)
                inserted_count += 1

            pair_key = (emp.id, w_date)
            if pair_key not in affected_days:
                affected_days[pair_key] = []
            affected_days[pair_key].append(
                SessionCalculationInput(
                    session_type=data.get("session_type", "REGULAR_SHIFT"),
                    start_time=data["start_time"],
                    end_time=data["end_time"],
                    break_duration_minutes=data["break_minutes"]
                )
            )

        db.flush()

        # Recalculate daily summaries and attendance for all affected employee-days
        recalculated_count = 0
        for (emp_id, w_date), sess_inputs in affected_days.items():
            emp = db.query(Employee).filter(Employee.id == emp_id).first()
            # Fetch all sessions for this day from DB
            all_db_sessions = db.query(WorkSession).filter(
                WorkSession.employee_id == emp_id,
                WorkSession.work_date == w_date
            ).all()

            calc_inputs = [
                SessionCalculationInput(
                    session_type=s.session_type,
                    start_time=s.start_time,
                    end_time=s.end_time,
                    break_duration_minutes=s.break_duration_minutes
                ) for s in all_db_sessions
            ]

            summary_calc = WorkingHoursCalculationEngine.calculate_daily_work(
                calc_inputs,
                assigned_shift_code="A"
            )

            summary = db.query(DailyWorkSummary).filter(
                DailyWorkSummary.employee_id == emp_id,
                DailyWorkSummary.work_date == w_date
            ).first()

            if not summary:
                summary = DailyWorkSummary(employee_id=emp_id, work_date=w_date)
                db.add(summary)

            summary.assigned_shift_code = "A"
            summary.regular_hours = summary_calc.regular_hours
            summary.extra_shift_hours = summary_calc.extra_shift_hours
            summary.eligible_ot_hours = summary_calc.eligible_ot_hours
            summary.total_recorded_hours = summary_calc.total_recorded_hours
            summary.net_payable_hours = summary_calc.net_payable_hours
            summary.attendance_status = summary_calc.attendance_status
            summary.approval_status = "APPROVED"

            # Sync attendance record
            att = db.query(AttendanceRecord).filter(
                AttendanceRecord.employee_id == emp_id,
                AttendanceRecord.date == w_date
            ).first()
            if not att:
                att = AttendanceRecord(employee_id=emp_id, date=w_date)
                db.add(att)

            att.status = summary_calc.attendance_status
            att.total_hours = summary_calc.total_recorded_hours
            att.regular_hours = summary_calc.regular_hours
            att.extra_hours = summary_calc.extra_shift_hours
            att.ot_hours = summary_calc.eligible_ot_hours

            recalculated_count += 1

        batch.status = "COMMITTED"
        db.commit()
        return inserted_count, recalculated_count

    @classmethod
    def export_daily_work_register(cls, db: Session, target_date: Optional[date] = None) -> io.BytesIO:
        """
        Exports full daily work summary with all session details to Excel.
        """
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Work Summary"

        headers = [
            "Emp ID", "Employee Name", "Department", "Work Date", "Shift",
            "Regular Hours", "Extra Shift Hours", "Eligible OT Hours",
            "Total Recorded Hours", "Net Payable Hours", "Status", "Approval"
        ]

        navy_fill = PatternFill(start_color="1E3A8A", end_color="1E3A8A", fill_type="solid")
        white_bold = Font(name="Calibri", size=11, bold=True, color="FFFFFF")

        for col_idx, h in enumerate(headers, 1):
            cell = ws.cell(row=1, column=col_idx, value=h)
            cell.fill = navy_fill
            cell.font = white_bold
            cell.alignment = Alignment(horizontal="center", vertical="center")

        query = db.query(DailyWorkSummary)
        if target_date:
            query = query.filter(DailyWorkSummary.work_date == target_date)
        summaries = query.all()

        for row_idx, s in enumerate(summaries, 2):
            emp = s.employee
            dept_name = emp.department.name if emp and emp.department else "Spinning"
            emp_name = emp.display_name if emp else "Unknown"
            emp_code = emp.display_code if emp else f"ID-{s.employee_id}"

            vals = [
                emp_code, emp_name, dept_name, str(s.work_date), s.assigned_shift_code,
                s.regular_hours, s.extra_shift_hours, s.eligible_ot_hours,
                s.total_recorded_hours, s.net_payable_hours, s.attendance_status, s.approval_status
            ]
            for col_idx, v in enumerate(vals, 1):
                cell = ws.cell(row=row_idx, column=col_idx, value=v)
                cell.alignment = Alignment(horizontal="left", vertical="center")

        for col in ws.columns:
            max_len = max(len(str(cell.value or '')) for cell in col)
            col_letter = openpyxl.utils.get_column_letter(col[0].column)
            ws.column_dimensions[col_letter].width = max(max_len + 3, 12)

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        return buf

