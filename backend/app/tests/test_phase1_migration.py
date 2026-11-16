import os
import shutil
import sqlite3
import pytest
from alembic.config import Config
from alembic import command
from backend.app.core.aadhaar_security import (
    validate_aadhaar, encrypt_aadhaar, decrypt_aadhaar,
    compute_aadhaar_hash, mask_aadhaar
)

def test_aadhaar_security():
    # Valid Aadhaar 12 digits with valid Verhoeff
    aadhaar_valid = "234567890124"
    assert validate_aadhaar(aadhaar_valid) is True
    assert validate_aadhaar("123456789012") is False # Invalid Verhoeff
    assert validate_aadhaar("012345678901") is False # Starts with 0
    assert validate_aadhaar("abcd1234efgh") is False # Non-digits

    encrypted = encrypt_aadhaar(aadhaar_valid)
    assert encrypted != aadhaar_valid
    decrypted = decrypt_aadhaar(encrypted)
    assert decrypted == aadhaar_valid

    h1 = compute_aadhaar_hash(aadhaar_valid)
    h2 = compute_aadhaar_hash(aadhaar_valid)
    assert h1 == h2
    assert len(h1) == 64

    masked = mask_aadhaar(aadhaar_valid)
    assert masked == "XXXX XXXX 0124"

def test_migration_on_copy_and_preservation(tmp_path):
    # Copy hrms_backup_pre_overhaul.db to a temp test DB
    backup_db = "storage/backups/hrms_backup_pre_overhaul.db"
    assert os.path.exists(backup_db), "Backup DB must exist"

    test_db = str(tmp_path / "test_copy.db")
    shutil.copyfile(backup_db, test_db)

    # Inspect initial counts
    con = sqlite3.connect(test_db)
    cur = con.cursor()
    emp_before = cur.execute("SELECT COUNT(*) FROM employees").fetchone()[0]
    payroll_runs_before = cur.execute("SELECT COUNT(*) FROM payroll_runs").fetchone()[0]
    cur.close()
    con.close()

    # Run upgrade
    cfg = Config("alembic.ini")
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{test_db}")
    command.upgrade(cfg, "head")

    # Inspect after migration
    con = sqlite3.connect(test_db)
    cur = con.cursor()
    emp_after = cur.execute("SELECT COUNT(*) FROM employees").fetchone()[0]
    payroll_runs_after = cur.execute("SELECT COUNT(*) FROM payroll_runs").fetchone()[0]

    assert emp_before == emp_after, "Employee count must be preserved"
    assert payroll_runs_before == payroll_runs_after, "Payroll runs count must be preserved"

    # Verify name merge
    emp_rows = cur.execute("SELECT employee_code, name, first_name, last_name FROM employees").fetchall()
    for code, name, fn, ln in emp_rows:
        assert code is not None and len(code) > 0
        assert name is not None and len(name) > 0
        expected = f"{fn or ''} {ln or ''}".strip()
        assert name == expected

    # Verify new tables exist
    tables = [r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
    for req_table in [
        "department_shift_rates", "attendance_days", "attendance_sessions",
        "holidays", "weekly_off_rules", "advance_transactions",
        "deduction_transactions", "other_earning_transactions",
        "payroll_periods", "payroll_period_lines", "company_settings"
    ]:
        assert req_table in tables, f"Table {req_table} must exist"

    cur.close()
    con.close()
