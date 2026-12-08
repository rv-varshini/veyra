import io
import pandas as pd
import openpyxl
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.hours_sheet_service import (
    normalise_emp_id,
    parse_hours_sheet,
    compute_summary,
    build_summary_workbook,
)

client = TestClient(app)


def _make_excel_bytes(data: list, columns: list) -> bytes:
    df = pd.DataFrame(data, columns=columns)
    buf = io.BytesIO()
    df.to_excel(buf, index=False)
    buf.seek(0)
    return buf.getvalue()


def test_normalise_emp_id():
    assert normalise_emp_id(101) == "101"
    assert normalise_emp_id(101.0) == "101"
    assert normalise_emp_id(" 101 ") == "101"
    assert normalise_emp_id("emp-01") == "EMP-01"
    assert normalise_emp_id(None) == ""


def test_parse_and_calculate_spec_example():
    """Verify exact example from prompt:
    san: 12, 10.5, 6 -> Days: 3, Absent: 0, Reg: 22, OT: 6.5, Total: 28.5, Salary: 2850
    sanjay: 4, 9, 8.5 -> Days: 3, Absent: 0, Reg: 20, OT: 1.5, Total: 21.5, Salary: 2150
    """
    data = [
        ["101", "san", 12, 10.5, 6],
        ["102", "sanjay", 4, 9, 8.5],
    ]
    cols = ["Emp ID", "Name", "d1", "d2", "d3"]
    file_bytes = _make_excel_bytes(data, cols)

    parsed = parse_hours_sheet(file_bytes, "sample.xlsx")
    assert len(parsed.rows) == 2
    assert parsed.day_labels == ["d1", "d2", "d3"]
    assert not parsed.has_wage_column

    results, warnings, rng = compute_summary(
        parsed,
        standard_hours=8.0,
        ot_multiplier=1.0,
        default_daily_wage=800.0,
    )

    san = next(r for r in results if r["emp_id"] == "101")
    assert san["days_worked"] == 3
    assert san["absent_days"] == 0
    assert san["hours_worked"] == 22.0
    assert san["ot_hours"] == 6.5
    assert san["total_hours"] == 28.5
    assert san["daily_salary"] == 800.0
    assert san["hourly_salary"] == 100.0
    assert san["salary"] == 2850.0

    sanjay = next(r for r in results if r["emp_id"] == "102")
    assert sanjay["days_worked"] == 3
    assert sanjay["absent_days"] == 0
    assert sanjay["hours_worked"] == 20.0
    assert sanjay["ot_hours"] == 1.5
    assert sanjay["total_hours"] == 21.5
    assert sanjay["daily_salary"] == 800.0
    assert sanjay["hourly_salary"] == 100.0
    assert sanjay["salary"] == 2150.0


def test_partial_day_range_days_2_to_3():
    """Choosing days 2 to 3 only gives san 14 regular plus 2.5 OT = Rs 1,650."""
    data = [
        ["101", "san", 12, 10.5, 6],
    ]
    cols = ["Emp ID", "Name", "d1", "d2", "d3"]
    file_bytes = _make_excel_bytes(data, cols)
    parsed = parse_hours_sheet(file_bytes, "sample.xlsx")

    results, warnings, rng = compute_summary(
        parsed,
        day_from=2,
        day_to=3,
        standard_hours=8.0,
        ot_multiplier=1.0,
        default_daily_wage=800.0,
    )
    san = results[0]
    assert san["days_worked"] == 2
    assert san["absent_days"] == 0
    assert san["hours_worked"] == 14.0
    assert san["ot_hours"] == 2.5
    assert san["total_hours"] == 16.5
    assert san["salary"] == 1650.0


def test_wage_resolution_precedence():
    """Daily salary precedence:
    1. Sheet wage column
    2. Employee master lookup
    3. Default daily wage
    """
    data = [
        ["101", "Worker 1", 8, 900.0],  # Has sheet wage 900
        ["102", "Worker 2", 8, None],   # No sheet wage, lookup has 700
        ["103", "Worker 3", 8, None],   # No sheet wage, no lookup, default is 600
        ["104", "Worker 4", 8, None],   # No sheet wage, no lookup, no default -> blank
    ]
    cols = ["Emp ID", "Name", "d1", "Daily Wage"]
    file_bytes = _make_excel_bytes(data, cols)
    parsed = parse_hours_sheet(file_bytes, "wages.xlsx")
    assert parsed.has_wage_column

    wage_lookup = {"102": 700.0}
    results, warnings, rng = compute_summary(
        parsed,
        default_daily_wage=600.0,
        wage_lookup=wage_lookup,
    )

    r101 = next(r for r in results if r["emp_id"] == "101")
    assert r101["daily_salary"] == 900.0
    assert r101["salary"] == 900.0

    r102 = next(r for r in results if r["emp_id"] == "102")
    assert r102["daily_salary"] == 700.0
    assert r102["salary"] == 700.0

    r103 = next(r for r in results if r["emp_id"] == "103")
    assert r103["daily_salary"] == 600.0
    assert r103["salary"] == 600.0


def test_summary_workbook_generation():
    data = [
        ["101", "san", 12, 10.5, 6],
        ["102", "sanjay", 4, 9, 8.5],
    ]
    cols = ["Emp ID", "Name", "d1", "d2", "d3"]
    file_bytes = _make_excel_bytes(data, cols)
    parsed = parse_hours_sheet(file_bytes, "sample.xlsx")
    results, warnings, rng = compute_summary(
        parsed, standard_hours=8.0, ot_multiplier=1.0, default_daily_wage=800.0
    )

    buf = build_summary_workbook(results, warnings, parsed, rng, 8.0, 1.0)
    wb = openpyxl.load_workbook(buf)
    assert "Summary" in wb.sheetnames
    assert "Notes" in wb.sheetnames

    ws = wb["Summary"]
    # Check headers
    assert ws.cell(row=1, column=1).value == "Emp ID"
    assert ws.cell(row=1, column=2).value == "Name"
    assert ws.cell(row=1, column=10).value == "Salary (3 days)"

    # Check TOTAL row formulas
    total_row = len(results) + 2
    assert ws.cell(row=total_row, column=2).value == "TOTAL"
    assert "=SUM(E2:E3)" in str(ws.cell(row=total_row, column=5).value)
    assert "=SUM(J2:J3)" in str(ws.cell(row=total_row, column=10).value)


def test_api_endpoints():
    data = [
        ["101", "san", 12, 10.5, 6],
        ["102", "sanjay", 4, 9, 8.5],
    ]
    cols = ["Emp ID", "Name", "d1", "d2", "d3"]
    file_bytes = _make_excel_bytes(data, cols)

    # 1. Preview
    resp_prev = client.post(
        "/api/v1/hours-sheet/preview",
        files={"file": ("hours.xlsx", file_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert resp_prev.status_code == 200, resp_prev.text
    prev_data = resp_prev.json()
    assert prev_data["employees"] == 2
    assert prev_data["day_count"] == 3
    assert prev_data["day_labels"] == ["d1", "d2", "d3"]

    # 2. Process
    resp_proc = client.post(
        "/api/v1/hours-sheet/process",
        files={"file": ("hours.xlsx", file_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        data={
            "day_from": 1,
            "day_to": 3,
            "standard_hours": 8.0,
            "ot_multiplier": 1.0,
            "default_daily_wage": 800.0,
            "use_master_wages": "false",
        },
    )
    assert resp_proc.status_code == 200
    assert "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" in resp_proc.headers["content-type"]
    wb = openpyxl.load_workbook(io.BytesIO(resp_proc.content))
    assert "Summary" in wb.sheetnames


def test_period_filename_detection():
    from backend.app.services.hours_sheet_service import parse_period_from_filename_or_headers
    p1 = parse_period_from_filename_or_headers("SEP_16-31.xlsx", ["d1", "d2"], reference_year=2026)
    assert p1["detected"] is True
    assert p1["month"] == 9
    assert p1["month_name"] == "September"
    assert p1["start_day"] == 16
    assert p1["end_day"] == 30
    assert p1["start_date"] == "2026-09-16"
    assert p1["end_date"] == "2026-09-30"

    p2 = parse_period_from_filename_or_headers("OCT_01-15.xlsx", ["d1"], reference_year=2026)
    assert p2["detected"] is True
    assert p2["month"] == 10
    assert p2["start_date"] == "2026-10-01"


def test_preview_with_reconciliation_and_sync():
    data = [
        ["101", "san", 12, 10.5],
        ["UNKNOWN_999", "Non Existent Person", 8, 8],
    ]
    cols = ["Emp ID", "Name", "d1", "d2"]
    file_bytes = _make_excel_bytes(data, cols)

    # Preview endpoint should report reconciliation
    resp_prev = client.post(
        "/api/v1/hours-sheet/preview",
        files={"file": ("SEP_16-31.xlsx", file_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
    )
    assert resp_prev.status_code == 200
    prev_data = resp_prev.json()
    assert prev_data["period_info"]["detected"] is True
    assert prev_data["period_info"]["month_name"] == "September"
    assert "reconciliation" in prev_data
    assert prev_data["reconciliation"]["total_unmatched"] >= 1
    unmatched_names = [u["name"] for u in prev_data["reconciliation"]["unmatched"]]
    assert "Non Existent Person" in unmatched_names

    # Sync endpoint should commit matched attendance
    resp_sync = client.post(
        "/api/v1/hours-sheet/sync-attendance",
        files={"file": ("SEP_16-31.xlsx", file_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        data={
            "day_from": 1,
            "day_to": 2,
            "start_date": "2026-09-16",
            "standard_hours": 8.0,
        }
    )
    assert resp_sync.status_code == 200
    sync_data = resp_sync.json()
    assert sync_data["success"] is True
    assert sync_data["synced_dates"] == 2

