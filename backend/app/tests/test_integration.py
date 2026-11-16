import os
import pytest
from datetime import date
from fastapi.testclient import TestClient
from backend.app.main import app
from backend.app.core.database import SessionLocal, Base, engine
from backend.app.services.seed_service import seed_database
from backend.app.models.entities import Employee, DailyWorkSummary, WorkSession

# Ensure DB tables exist and are seeded
Base.metadata.create_all(bind=engine)
_db = SessionLocal()
seed_database(_db)
_db.close()

client = TestClient(app)

def test_app_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "healthy"}

def test_database_seeding_and_employees():
    res = client.get("/api/v1/employees")
    assert res.status_code == 200
    employees = res.json()
    assert len(employees) >= 1
    emp_ids = [e["employee_id"] for e in employees]
    assert "SPN0001" in emp_ids

def test_dashboard_stats():
    res = client.get("/api/v1/dashboard/stats")
    assert res.status_code == 200
    data = res.json()
    assert data["total_employees"] >= 1
    assert data["active_employees"] >= 1
    assert len(data["department_headcounts"]) > 0
    assert len(data["shift_attendance"]) > 0

def test_multi_session_work_registration():
    """
    Test recording Session 1 (Regular Shift: 06:00-14:00) + Session 2 (Extra Shift: 16:00-20:00)
    for SPN0001 on a test date.
    Should automatically calculate:
      regular_hours = 8.0
      extra_shift_hours = 4.0
      total_recorded_hours = 12.0
    """
    # Find employee SPN0001
    emp_res = client.get("/api/v1/employees?search=SPN0001")
    assert emp_res.status_code == 200
    emp_id = emp_res.json()[0]["id"]

    test_date = "2026-11-20"
    payload = {
        "employee_id": emp_id,
        "work_date": test_date,
        "assigned_shift_code": "A",
        "sessions": [
            {
                "session_type": "REGULAR_SHIFT",
                "start_time": "06:00",
                "end_time": "14:00",
                "break_duration_minutes": 0,
                "remarks": "Morning shift"
            },
            {
                "session_type": "EXTRA_SHIFT",
                "start_time": "16:00",
                "end_time": "20:00",
                "break_duration_minutes": 0,
                "remarks": "Spindle extra coverage"
            }
        ]
    }

    # Clean up any existing sessions for this test date to ensure idempotency
    db = SessionLocal()
    db.query(WorkSession).filter(WorkSession.employee_id == emp_id, WorkSession.work_date == date(2026, 11, 20)).delete()
    db.query(DailyWorkSummary).filter(DailyWorkSummary.employee_id == emp_id, DailyWorkSummary.work_date == date(2026, 11, 20)).delete()
    db.commit()
    db.close()

    post_res = client.post("/api/v1/work/multi-session", json=payload)
    assert post_res.status_code == 200
    data = post_res.json()
    assert data["daily_summary"]["regular_hours"] == 8.0
    assert data["daily_summary"]["extra_shift_hours"] == 4.0
    assert data["daily_summary"]["total_recorded_hours"] == 12.0

def test_excel_template_download():
    res = client.get("/api/v1/excel/template/work-register")
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    assert len(res.content) > 1000 # Valid non-empty workbook

def test_payroll_generation_and_payslip_pdf():
    # Generate payroll run for 2026-11
    gen_res = client.post("/api/v1/payroll/runs/generate", json={"month_year": "2026-11"})
    assert gen_res.status_code == 200
    run = gen_res.json()
    assert run["month_year"] == "2026-11"
    assert run["status"] == "CALCULATED"
    assert len(run["items"]) > 0

    first_item_id = run["items"][0]["id"]
    # Download PDF payslip
    pdf_res = client.get(f"/api/v1/payroll/payslip/{first_item_id}/pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF")
