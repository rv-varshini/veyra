"""HRMS Master Schema & Data Migration

Revision ID: 001_master_schema
Revises: 
Create Date: 2026-11-16
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector

# revision identifiers, used by Alembic.
revision: str = '001_master_schema'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def get_existing_tables(conn):
    inspector = Inspector.from_engine(conn)
    return inspector.get_table_names()

def get_existing_columns(conn, table_name):
    inspector = Inspector.from_engine(conn)
    if table_name not in inspector.get_table_names():
        return []
    return [col['name'] for col in inspector.get_columns(table_name)]

def upgrade() -> None:
    conn = op.get_bind()
    tables = get_existing_tables(conn)

    # 1. Company Settings
    if "company_settings" not in tables:
        op.create_table(
            "company_settings",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("name", sa.String(150), nullable=False, server_default="MillCore Spinning Mills Pvt Ltd"),
            sa.Column("address", sa.Text(), nullable=True, server_default="Plot 42-48, Industrial Area, Palladam Road, Coimbatore, Tamil Nadu"),
            sa.Column("logo_path", sa.String(255), nullable=True),
            sa.Column("payroll_policy_weekly_off", sa.String(20), nullable=False, server_default="UNPAID"),
            sa.Column("payroll_policy_holiday", sa.String(20), nullable=False, server_default="UNPAID"),
            sa.Column("payroll_policy_leave", sa.String(20), nullable=False, server_default="UNPAID"),
            sa.Column("auto_approve_ot", sa.Boolean(), nullable=False, server_default=sa.text("0")),
            sa.Column("bulk_mark_present_enabled", sa.Boolean(), nullable=False, server_default=sa.text("1")),
            sa.Column("cash_round_off", sa.String(30), nullable=False, server_default="NONE"),
            sa.Column("supervisor_backdating_window_days", sa.Integer(), nullable=False, server_default="3"),
            sa.Column("paper_size_default", sa.String(10), nullable=False, server_default="A4"),
            sa.Column("updated_at", sa.DateTime(), nullable=True)
        )
        conn.execute(sa.text("""
            INSERT INTO company_settings (
                name, address, payroll_policy_weekly_off, payroll_policy_holiday,
                payroll_policy_leave, auto_approve_ot, bulk_mark_present_enabled,
                cash_round_off, supervisor_backdating_window_days, paper_size_default
            ) VALUES (
                'MillCore Spinning Mills Pvt Ltd',
                'Plot 42-48, Industrial Area, Palladam Road, Coimbatore, Tamil Nadu',
                'UNPAID', 'UNPAID', 'UNPAID', 0, 1, 'NONE', 3, 'A4'
            )
        """))

    # 2. Update shifts table using batch_alter_table
    if "shifts" in tables:
        shift_cols = get_existing_columns(conn, "shifts")
        with op.batch_alter_table("shifts") as batch_op:
            if "standard_hours" not in shift_cols:
                batch_op.add_column(sa.Column("standard_hours", sa.Numeric(5, 2), server_default="8.00", nullable=True))
            if "allows_midnight_crossing" not in shift_cols:
                batch_op.add_column(sa.Column("allows_midnight_crossing", sa.Boolean(), server_default=sa.text("0"), nullable=True))
        conn.execute(sa.text("UPDATE shifts SET allows_midnight_crossing = 1 WHERE is_overnight = 1"))

    # 3. Department Shift Rates
    if "department_shift_rates" not in tables:
        op.create_table(
            "department_shift_rates",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("department_id", sa.Integer(), sa.ForeignKey("departments.id"), nullable=False, index=True),
            sa.Column("shift_id", sa.Integer(), sa.ForeignKey("shifts.id"), nullable=False, index=True),
            sa.Column("daily_salary", sa.Numeric(12, 2), nullable=False),
            sa.Column("standard_hours", sa.Numeric(5, 2), nullable=False, server_default="8.00"),
            sa.Column("ot_multiplier", sa.Numeric(5, 2), nullable=False, server_default="1.50"),
            sa.Column("effective_from", sa.Date(), nullable=False, index=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1"), index=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
            sa.Column("created_by", sa.String(80), nullable=True),
            sa.UniqueConstraint("department_id", "shift_id", "effective_from", name="uq_dept_shift_rate_effective")
        )

    # 4. Update employees table using batch_alter_table
    if "employees" in tables:
        emp_cols = get_existing_columns(conn, "employees")
        with op.batch_alter_table("employees") as batch_op:
            if "employee_code" not in emp_cols:
                batch_op.add_column(sa.Column("employee_code", sa.String(50), nullable=True))
            if "name" not in emp_cols:
                batch_op.add_column(sa.Column("name", sa.String(150), nullable=True))
            if "mobile" not in emp_cols:
                batch_op.add_column(sa.Column("mobile", sa.String(25), nullable=True))
            if "joining_date" not in emp_cols:
                batch_op.add_column(sa.Column("joining_date", sa.Date(), nullable=True))
            if "exit_date" not in emp_cols:
                batch_op.add_column(sa.Column("exit_date", sa.Date(), nullable=True))
            if "designation" not in emp_cols:
                batch_op.add_column(sa.Column("designation", sa.String(100), nullable=True))
            if "shift_id" not in emp_cols:
                batch_op.add_column(sa.Column("shift_id", sa.Integer(), nullable=True))
            if "status" not in emp_cols:
                batch_op.add_column(sa.Column("status", sa.String(50), server_default="ACTIVE", nullable=True))
            if "bank_details" not in emp_cols:
                batch_op.add_column(sa.Column("bank_details", sa.Text(), nullable=True))
            if "aadhaar_encrypted" not in emp_cols:
                batch_op.add_column(sa.Column("aadhaar_encrypted", sa.Text(), nullable=True))
            if "aadhaar_hash" not in emp_cols:
                batch_op.add_column(sa.Column("aadhaar_hash", sa.String(128), nullable=True))
            if "aadhaar_last4" not in emp_cols:
                batch_op.add_column(sa.Column("aadhaar_last4", sa.String(20), nullable=True))

        conn.execute(sa.text("""
            UPDATE employees
            SET 
                employee_code = UPPER(TRIM(employee_id)),
                name = TRIM(CASE 
                    WHEN first_name IS NOT NULL AND last_name IS NOT NULL THEN first_name || ' ' || last_name
                    WHEN first_name IS NOT NULL THEN first_name
                    WHEN last_name IS NOT NULL THEN last_name
                    ELSE employee_id
                END),
                mobile = COALESCE(mobile, mobile_number),
                joining_date = COALESCE(joining_date, date_of_joining),
                exit_date = COALESCE(exit_date, date_of_exit),
                status = COALESCE(status, employment_status, 'ACTIVE'),
                shift_id = COALESCE(shift_id, default_shift_id)
        """))

    # 5. Attendance Days
    if "attendance_days" not in tables:
        op.create_table(
            "attendance_days",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("employee_id", sa.Integer(), sa.ForeignKey("employees.id"), nullable=False, index=True),
            sa.Column("work_date", sa.Date(), nullable=False, index=True),
            sa.Column("department_id", sa.Integer(), sa.ForeignKey("departments.id"), nullable=True, index=True),
            sa.Column("shift_id", sa.Integer(), sa.ForeignKey("shifts.id"), nullable=True, index=True),
            sa.Column("status", sa.String(20), nullable=False, server_default="PRESENT"),
            sa.Column("source", sa.String(20), nullable=False, server_default="PUNCH"),
            sa.Column("worked_minutes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("regular_minutes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("ot_minutes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("break_minutes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("rate_id", sa.Integer(), sa.ForeignKey("department_shift_rates.id"), nullable=True),
            sa.Column("daily_salary", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("hourly_rate", sa.Numeric(12, 4), nullable=False, server_default="0.0000"),
            sa.Column("ot_multiplier", sa.Numeric(5, 2), nullable=False, server_default="1.50"),
            sa.Column("calc_version", sa.String(30), nullable=False, server_default="v2"),
            sa.Column("regular_pay", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("ot_pay", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("total_pay", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("ot_status", sa.String(20), nullable=False, server_default="PENDING"),
            sa.Column("approval_status", sa.String(20), nullable=False, server_default="DRAFT"),
            sa.Column("remarks", sa.String(255), nullable=True),
            sa.Column("correction_reason", sa.Text(), nullable=True),
            sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("created_by", sa.String(80), nullable=True),
            sa.Column("updated_by", sa.String(80), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
            sa.UniqueConstraint("employee_id", "work_date", name="uq_attendance_day_emp_date")
        )
        op.create_index("ix_attendance_days_work_date_employee_id", "attendance_days", ["work_date", "employee_id"])
        op.create_index("ix_attendance_days_department_work_date", "attendance_days", ["department_id", "work_date"])

    # 6. Attendance Sessions
    if "attendance_sessions" not in tables:
        op.create_table(
            "attendance_sessions",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("attendance_day_id", sa.Integer(), sa.ForeignKey("attendance_days.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("in_at", sa.String(10), nullable=False),
            sa.Column("out_at", sa.String(10), nullable=False),
            sa.Column("break_minutes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("duration_minutes", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("session_order", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("created_at", sa.DateTime(), nullable=True)
        )

    # 7. Holidays & Weekly Off Rules
    if "holidays" not in tables:
        op.create_table(
            "holidays",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("date", sa.Date(), nullable=False, unique=True, index=True),
            sa.Column("name", sa.String(100), nullable=False),
            sa.Column("applies_to_all", sa.Boolean(), nullable=False, server_default=sa.text("1")),
            sa.Column("department_id", sa.Integer(), sa.ForeignKey("departments.id"), nullable=True)
        )

    if "weekly_off_rules" not in tables:
        op.create_table(
            "weekly_off_rules",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("department_id", sa.Integer(), sa.ForeignKey("departments.id"), nullable=True),
            sa.Column("employee_id", sa.Integer(), sa.ForeignKey("employees.id"), nullable=True),
            sa.Column("day_of_week", sa.Integer(), nullable=False, server_default="6")
        )

    # 8. Payroll Periods & Lines
    if "payroll_periods" not in tables:
        op.create_table(
            "payroll_periods",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("start_date", sa.Date(), nullable=False, index=True),
            sa.Column("end_date", sa.Date(), nullable=False, index=True),
            sa.Column("department_id", sa.Integer(), sa.ForeignKey("departments.id"), nullable=True, index=True),
            sa.Column("status", sa.String(30), nullable=False, server_default="DRAFT", index=True),
            sa.Column("revision", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("document_no", sa.String(50), nullable=True, unique=True, index=True),
            sa.Column("paid_date", sa.Date(), nullable=True),
            sa.Column("payment_mode", sa.String(50), nullable=True),
            sa.Column("generated_by", sa.String(80), nullable=True),
            sa.Column("approved_by", sa.String(80), nullable=True),
            sa.Column("locked_by", sa.String(80), nullable=True),
            sa.Column("reopened_by", sa.String(80), nullable=True),
            sa.Column("reopen_reason", sa.Text(), nullable=True),
            sa.Column("snapshot_metadata", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True)
        )

    if "payroll_period_lines" not in tables:
        op.create_table(
            "payroll_period_lines",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("payroll_period_id", sa.Integer(), sa.ForeignKey("payroll_periods.id", ondelete="CASCADE"), nullable=False, index=True),
            sa.Column("employee_id", sa.Integer(), sa.ForeignKey("employees.id"), nullable=False, index=True),
            sa.Column("primary_department_id", sa.Integer(), sa.ForeignKey("departments.id"), nullable=True),
            sa.Column("employee_code", sa.String(50), nullable=False),
            sa.Column("employee_name", sa.String(150), nullable=False),
            sa.Column("department_name", sa.String(100), nullable=True),
            sa.Column("shift_name", sa.String(100), nullable=True),
            sa.Column("daily_salary_display", sa.String(50), nullable=True),
            sa.Column("present_days", sa.Numeric(6, 2), nullable=False, server_default="0.00"),
            sa.Column("half_days", sa.Numeric(6, 2), nullable=False, server_default="0.00"),
            sa.Column("effective_days", sa.Numeric(6, 2), nullable=False, server_default="0.00"),
            sa.Column("regular_hours", sa.Numeric(8, 2), nullable=False, server_default="0.00"),
            sa.Column("ot_hours", sa.Numeric(8, 2), nullable=False, server_default="0.00"),
            sa.Column("basic_earnings", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("ot_earnings", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("other_earnings", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("gross_total", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("previous_advance", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("advance_issued", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("advance_deduction", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("other_deductions", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("net_payable", sa.Numeric(12, 2), nullable=False, server_default="0.00"),
            sa.Column("rate_breakdown", sa.Text(), nullable=True),
            sa.Column("attendance_day_ids", sa.Text(), nullable=True),
            sa.Column("signature_text", sa.String(100), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True)
        )

    # 9. Advance, Deduction & Other Earning Transactions
    if "advance_transactions" not in tables:
        op.create_table(
            "advance_transactions",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("employee_id", sa.Integer(), sa.ForeignKey("employees.id"), nullable=False, index=True),
            sa.Column("transaction_date", sa.Date(), nullable=False, index=True),
            sa.Column("transaction_type", sa.String(30), nullable=False),
            sa.Column("amount", sa.Numeric(12, 2), nullable=False),
            sa.Column("description", sa.String(255), nullable=True),
            sa.Column("remarks", sa.Text(), nullable=True),
            sa.Column("user_id", sa.Integer(), nullable=True),
            sa.Column("username", sa.String(80), nullable=True),
            sa.Column("payroll_period_id", sa.Integer(), sa.ForeignKey("payroll_periods.id"), nullable=True, index=True),
            sa.Column("is_reversal", sa.Boolean(), nullable=False, server_default=sa.text("0")),
            sa.Column("reversed_transaction_id", sa.Integer(), sa.ForeignKey("advance_transactions.id"), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True)
        )

    if "deduction_transactions" not in tables:
        op.create_table(
            "deduction_transactions",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("employee_id", sa.Integer(), sa.ForeignKey("employees.id"), nullable=False, index=True),
            sa.Column("transaction_date", sa.Date(), nullable=False, index=True),
            sa.Column("category", sa.String(50), nullable=False),
            sa.Column("amount", sa.Numeric(12, 2), nullable=False),
            sa.Column("reason", sa.Text(), nullable=True),
            sa.Column("user_id", sa.Integer(), nullable=True),
            sa.Column("username", sa.String(80), nullable=True),
            sa.Column("payroll_period_id", sa.Integer(), sa.ForeignKey("payroll_periods.id"), nullable=True, index=True),
            sa.Column("created_at", sa.DateTime(), nullable=True)
        )

    if "other_earning_transactions" not in tables:
        op.create_table(
            "other_earning_transactions",
            sa.Column("id", sa.Integer(), primary_key=True, index=True),
            sa.Column("employee_id", sa.Integer(), sa.ForeignKey("employees.id"), nullable=False, index=True),
            sa.Column("transaction_date", sa.Date(), nullable=False, index=True),
            sa.Column("category", sa.String(50), nullable=False),
            sa.Column("amount", sa.Numeric(12, 2), nullable=False),
            sa.Column("reason", sa.Text(), nullable=True),
            sa.Column("user_id", sa.Integer(), nullable=True),
            sa.Column("username", sa.String(80), nullable=True),
            sa.Column("payroll_period_id", sa.Integer(), sa.ForeignKey("payroll_periods.id"), nullable=True, index=True),
            sa.Column("created_at", sa.DateTime(), nullable=True)
        )

    # 10. Update AuditLog columns using batch_alter_table
    if "audit_logs" in tables:
        audit_cols = get_existing_columns(conn, "audit_logs")
        with op.batch_alter_table("audit_logs") as batch_op:
            if "before_value" not in audit_cols:
                batch_op.add_column(sa.Column("before_value", sa.Text(), nullable=True))
            if "after_value" not in audit_cols:
                batch_op.add_column(sa.Column("after_value", sa.Text(), nullable=True))
            if "reason" not in audit_cols:
                batch_op.add_column(sa.Column("reason", sa.Text(), nullable=True))

    # 11. Update Users columns using batch_alter_table
    if "users" in tables:
        user_cols = get_existing_columns(conn, "users")
        with op.batch_alter_table("users") as batch_op:
            if "department_id" not in user_cols:
                batch_op.add_column(sa.Column("department_id", sa.Integer(), nullable=True))

def downgrade() -> None:
    conn = op.get_bind()
    tables = get_existing_tables(conn)

    for t in [
        "other_earning_transactions", "deduction_transactions", "advance_transactions",
        "payroll_period_lines", "payroll_periods", "weekly_off_rules", "holidays",
        "attendance_sessions", "attendance_days", "department_shift_rates", "company_settings"
    ]:
        if t in tables:
            op.drop_table(t)
