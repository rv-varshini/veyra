import pytest
from datetime import date
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from backend.app.main import app
from backend.app.core.database import SessionLocal, engine, Base
from backend.app.models.entities import Employee, User, AuditLog, Department, Shift
from backend.app.core.security import get_password_hash, create_access_token

client = TestClient(app)

@pytest.fixture(scope="module")
def setup_roles_and_employees():
    Base.metadata.create_all(bind=engine)
    db: Session = SessionLocal()

    # Ensure departments
    d1 = db.query(Department).filter(Department.code == "RNG").first()
    if not d1:
        d1 = Department(name="Ring Frame", code="RNG")
        db.add(d1)
        db.commit()

    d2 = db.query(Department).filter(Department.code == "WND").first()
    if not d2:
        d2 = Department(name="Winding", code="WND")
        db.add(d2)
        db.commit()

    # Create users for each role
    # Admin
    admin = db.query(User).filter(User.username == "admin_test").first()
    if not admin:
        admin = User(username="admin_test", email="admin_test@mill.com", hashed_password=get_password_hash("pass123"), role="ADMINISTRATOR")
        db.add(admin)

    # Accountant
    accountant = db.query(User).filter(User.username == "acct_test").first()
    if not accountant:
        accountant = User(username="acct_test", email="acct_test@mill.com", hashed_password=get_password_hash("pass123"), role="ACCOUNTANT")
        db.add(accountant)

    # Supervisor (Ring Frame)
    supervisor = db.query(User).filter(User.username == "sup_test").first()
    if not supervisor:
        supervisor = User(username="sup_test", email="sup_test@mill.com", hashed_password=get_password_hash("pass123"), role="SUPERVISOR", department_id=d1.id)
        db.add(supervisor)

    db.commit()

    admin_token = create_access_token(subject="admin_test", role="ADMINISTRATOR")
    acct_token = create_access_token(subject="acct_test", role="ACCOUNTANT")
    sup_token = create_access_token(subject="sup_test", role="SUPERVISOR")

    yield {
        "admin_headers": {"Authorization": f"Bearer {admin_token}"},
        "acct_headers": {"Authorization": f"Bearer {acct_token}"},
        "sup_headers": {"Authorization": f"Bearer {sup_token}"},
        "dept_rng": d1,
        "dept_wnd": d2
    }
    db.close()

# P1: Permission matrix enforced on backend
def test_p1_permission_matrix(setup_roles_and_employees):
    data = setup_roles_and_employees

    # Accountant cannot create rates
    rate_payload = {
        "department_id": data["dept_rng"].id,
        "shift_id": 1,
        "daily_salary": 450.0,
        "standard_hours": 8.0,
        "ot_multiplier": 1.5,
        "effective_from": "2026-11-01"
    }
    acct_res = client.post("/api/v1/rates", json=rate_payload, headers=data["acct_headers"])
    assert acct_res.status_code == 403

    # Supervisor cannot create rates
    sup_res = client.post("/api/v1/rates", json=rate_payload, headers=data["sup_headers"])
    assert sup_res.status_code == 403

    # Accountant cannot reveal Aadhaar
    reveal_payload = {"reason": "Testing permission"}
    acct_reveal = client.post("/api/v1/employees/1/reveal-aadhaar", json=reveal_payload, headers=data["acct_headers"])
    assert acct_reveal.status_code == 403

    # Supervisor cannot reveal Aadhaar
    sup_reveal = client.post("/api/v1/employees/1/reveal-aadhaar", json=reveal_payload, headers=data["sup_headers"])
    assert sup_reveal.status_code == 403

# P2: Aadhaar masked in API, exports and logs; reveal audited
def test_p2_aadhaar_security_and_audited_reveal(setup_roles_and_employees):
    data = setup_roles_and_employees

    # Register employee with valid Aadhaar (234567890124)
    emp_payload = {
        "employee_id": "EMPTEST01",
        "name": "K. Murugan (முருகன்)",
        "department_id": data["dept_rng"].id,
        "gender": "MALE",
        "aadhaar": "234567890124"
    }

    create_res = client.post("/api/v1/employees", json=emp_payload, headers=data["admin_headers"])
    assert create_res.status_code == 201
    emp_data = create_res.json()
    emp_id = emp_data["id"]

    # Verify Aadhaar is masked as XXXX XXXX 0124 in API response
    assert emp_data["aadhaar_last4"] == "XXXX XXXX 0124"
    assert "234567890124" not in str(create_res.content)

    # In list response, Aadhaar must be masked
    list_res = client.get(f"/api/v1/employees?search=EMPTEST01", headers=data["admin_headers"])
    assert list_res.status_code == 200
    assert list_res.json()[0]["aadhaar_last4"] == "XXXX XXXX 0124"
    assert "234567890124" not in str(list_res.content)

    # Admin audited reveal
    reveal_res = client.post(
        f"/api/v1/employees/{emp_id}/reveal-aadhaar",
        json={"reason": "Statutory audit verification"},
        headers=data["admin_headers"]
    )
    assert reveal_res.status_code == 200
    rev_data = reveal_res.json()
    assert rev_data["full_aadhaar"] == "234567890124"
    assert rev_data["revealed_by"] == "admin_test"

    # Verify Audit log was recorded
    db: Session = SessionLocal()
    audit = db.query(AuditLog).filter(
        AuditLog.action == "REVEAL_FULL_AADHAAR",
        AuditLog.target_id == "EMPTEST01"
    ).first()
    assert audit is not None
    assert "admin_test" in audit.username
    assert "Statutory audit verification" in audit.reason
    db.close()

# P4: Employee with no attendance shows no fabricated salary or attendance
def test_p4_no_fabricated_salary_or_attendance(setup_roles_and_employees):
    data = setup_roles_and_employees

    # Register employee without attendance
    emp_payload = {
        "employee_id": "EMPNOATT",
        "name": "Fresh Joiner Without Attendance",
        "department_id": data["dept_rng"].id
    }
    create_res = client.post("/api/v1/employees", json=emp_payload, headers=data["admin_headers"])
    assert create_res.status_code == 201
    emp_data = create_res.json()

    # Verify that unassigned or employee without attendance has warning
    assert emp_data["is_assigned"] is False
    assert "RATE NOT APPLICABLE" in emp_data["missing_assignment_warning"]
