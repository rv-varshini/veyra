from datetime import datetime, date, time
from typing import Optional, List
from decimal import Decimal
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, Date, Time, DateTime,
    ForeignKey, Text, Numeric, UniqueConstraint, Index
)
from sqlalchemy.orm import relationship
from backend.app.core.database import Base

class Organization(Base):
    __tablename__ = "organizations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False, default="MillCore Spinning Mills Pvt Ltd")
    code = Column(String(50), unique=True, index=True, default="MILL-01")
    address = Column(String(255), default="Plot No. 42-48, Industrial Area, Textile Zone")
    phone = Column(String(50), default="+91 422 2891000")
    email = Column(String(100), default="admin@millcoretextiles.com")
    created_at = Column(DateTime, default=datetime.utcnow)

    departments = relationship("Department", back_populates="organization")

class Department(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), default=1)
    name = Column(String(100), nullable=False, unique=True, index=True)
    code = Column(String(30), unique=True, index=True)
    description = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    organization = relationship("Organization", back_populates="departments")
    employees = relationship("Employee", back_populates="department")
    rates = relationship("DepartmentShiftRate", back_populates="department")
    attendance_days = relationship("AttendanceDay", back_populates="department")

class Designation(Base):
    __tablename__ = "designations"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(100), nullable=False, unique=True)
    code = Column(String(30), unique=True, index=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    grade = Column(String(20), default="OPERATOR")
    is_active = Column(Boolean, default=True)

    employees = relationship("Employee", back_populates="designation_rel")

class Shift(Base):
    __tablename__ = "shifts"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(80), nullable=False) # "Morning Shift", "Night Shift", "General Shift"
    shift_code = Column(String(20), unique=True, index=True, nullable=False)
    start_time = Column(String(10), nullable=False) # e.g. "08:00"
    end_time = Column(String(10), nullable=False)   # e.g. "16:00" or "06:00"
    break_duration_minutes = Column(Integer, default=0)
    duration_hours = Column(Float, default=8.0)
    standard_hours = Column(Numeric(5, 2), default=8.00)
    is_overnight = Column(Boolean, default=False)
    allows_midnight_crossing = Column(Boolean, default=False)
    category = Column(String(50), default="PRODUCTION") # PRODUCTION, MAINTENANCE, ADMIN
    color_code = Column(String(20), default="#3B82F6")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    assignments = relationship("ShiftAssignment", back_populates="shift")
    rates = relationship("DepartmentShiftRate", back_populates="shift")
    attendance_days = relationship("AttendanceDay", back_populates="shift")

class DepartmentShiftRate(Base):
    __tablename__ = "department_shift_rates"

    id = Column(Integer, primary_key=True, index=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False, index=True)
    shift_id = Column(Integer, ForeignKey("shifts.id"), nullable=False, index=True)
    daily_salary = Column(Numeric(12, 2), nullable=False)
    standard_hours = Column(Numeric(5, 2), nullable=False, default=8.00)
    ot_multiplier = Column(Numeric(5, 2), nullable=False, default=1.50)
    effective_from = Column(Date, nullable=False, index=True)
    is_active = Column(Boolean, default=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    created_by = Column(String(80), nullable=True)

    __table_args__ = (
        UniqueConstraint("department_id", "shift_id", "effective_from", name="uq_dept_shift_rate_effective"),
    )

    department = relationship("Department", back_populates="rates")
    shift = relationship("Shift", back_populates="rates")

class Employee(Base):
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(String(50), unique=True, index=True, nullable=False) # e.g. "SPN0101"
    employee_code = Column(String(50), index=True, nullable=True)             # Trimmed, case-insensitive
    name = Column(String(150), nullable=True)                                  # Single field, Unicode
    first_name = Column(String(80), nullable=True)                             # Legacy deprecated
    last_name = Column(String(80), nullable=True)                              # Legacy deprecated
    gender = Column(String(20), default="MALE")
    date_of_birth = Column(Date, nullable=True)
    mobile_number = Column(String(25), nullable=True)
    mobile = Column(String(25), nullable=True)
    email = Column(String(120), nullable=True)
    address = Column(Text, nullable=True)
    emergency_contact = Column(String(100), nullable=True)
    nominee_name = Column(String(100), nullable=True)
    nominee_relation = Column(String(50), nullable=True)

    # Employment Details (Department and Designation optional)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    designation_id = Column(Integer, ForeignKey("designations.id"), nullable=True)
    designation = Column(String(100), nullable=True)
    default_shift_id = Column(Integer, ForeignKey("shifts.id"), nullable=True)
    shift_id = Column(Integer, ForeignKey("shifts.id"), nullable=True)
    employment_type = Column(String(50), default="PERMANENT") # PERMANENT, CONTRACT, TRAINEE, DAILY_WAGE
    employment_status = Column(String(50), default="ACTIVE")  # ACTIVE, INACTIVE, ON_LEAVE, TERMINATED
    status = Column(String(50), default="ACTIVE")             # ACTIVE, INACTIVE (Soft delete)
    date_of_joining = Column(Date, nullable=True, default=date.today)
    joining_date = Column(Date, nullable=True)
    date_of_exit = Column(Date, nullable=True)
    exit_date = Column(Date, nullable=True)
    exit_reason = Column(Text, nullable=True)
    supervisor_id = Column(Integer, ForeignKey("employees.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Bank Details
    bank_account_number = Column(String(50), nullable=True)
    bank_ifsc = Column(String(30), nullable=True)
    bank_details = Column(Text, nullable=True)
    payment_method = Column(String(30), default="BANK_TRANSFER")

    # Aadhaar Secure Fields
    aadhaar_encrypted = Column(Text, nullable=True)
    aadhaar_hash = Column(String(128), index=True, nullable=True)
    aadhaar_last4 = Column(String(20), nullable=True)

    @property
    def display_name(self) -> str:
        if self.name and self.name.strip():
            return self.name.strip()
        fn = (self.first_name or "").strip()
        ln = (self.last_name or "").strip()
        combined = f"{fn} {ln}".strip()
        return combined or self.employee_code or self.employee_id or "Worker"

    @property
    def display_code(self) -> str:
        return self.employee_code or self.employee_id or str(self.id)

    # Legacy Financial / Wage Settings (Retained read-only for history, not used in new calculations)
    basic_salary_or_daily_wage = Column(Float, nullable=True, default=650.0)
    wage_type = Column(String(30), default="DAILY") # DAILY, MONTHLY
    hra_allowance = Column(Float, default=100.0)
    conveyance_allowance = Column(Float, default=50.0)
    special_allowance = Column(Float, default=50.0)

    department = relationship("Department", back_populates="employees")
    designation_rel = relationship("Designation", back_populates="employees")
    default_shift = relationship("Shift", foreign_keys=[default_shift_id])
    shift = relationship("Shift", foreign_keys=[shift_id])
    shift_assignments = relationship("ShiftAssignment", back_populates="employee", foreign_keys="ShiftAssignment.employee_id")
    attendance_days = relationship("AttendanceDay", back_populates="employee")
    advance_transactions = relationship("AdvanceTransaction", back_populates="employee")
    deduction_transactions = relationship("DeductionTransaction", back_populates="employee")
    other_earning_transactions = relationship("OtherEarningTransaction", back_populates="employee")

    # Legacy relationships
    work_sessions = relationship("WorkSession", back_populates="employee")
    daily_summaries = relationship("DailyWorkSummary", back_populates="employee")
    attendance_records = relationship("AttendanceRecord", back_populates="employee")

class AttendanceDay(Base):
    __tablename__ = "attendance_days"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    work_date = Column(Date, nullable=False, index=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True, index=True)
    shift_id = Column(Integer, ForeignKey("shifts.id"), nullable=True, index=True)

    status = Column(String(20), nullable=False, default="PRESENT") # P, A, HD, WO, H, L
    source = Column(String(20), nullable=False, default="PUNCH")   # PUNCH, MANUAL, DEFAULT, IMPORT

    # Time tracking in integer minutes
    worked_minutes = Column(Integer, default=0)
    regular_minutes = Column(Integer, default=0)
    ot_minutes = Column(Integer, default=0)
    break_minutes = Column(Integer, default=0)

    # Rate snapshot at approval/save
    rate_id = Column(Integer, ForeignKey("department_shift_rates.id"), nullable=True)
    daily_salary = Column(Numeric(12, 2), default=0.00)
    hourly_rate = Column(Numeric(12, 4), default=0.0000)
    ot_multiplier = Column(Numeric(5, 2), default=1.50)
    calc_version = Column(String(30), default="v2")

    # Pay calculations (Numeric 12,2)
    regular_pay = Column(Numeric(12, 2), default=0.00)
    ot_pay = Column(Numeric(12, 2), default=0.00)
    total_pay = Column(Numeric(12, 2), default=0.00)

    # Approvals & Locks
    ot_status = Column(String(20), default="PENDING")         # PENDING, APPROVED, REJECTED
    approval_status = Column(String(20), default="DRAFT")     # DRAFT, APPROVED, LOCKED
    remarks = Column(String(255), nullable=True)
    correction_reason = Column(Text, nullable=True)
    version = Column(Integer, default=1, nullable=False)      # Optimistic locking
    created_by = Column(String(80), nullable=True)
    updated_by = Column(String(80), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint("employee_id", "work_date", name="uq_attendance_day_emp_date"),
        Index("ix_attendance_days_work_date_employee_id", "work_date", "employee_id"),
        Index("ix_attendance_days_department_work_date", "department_id", "work_date"),
    )

    employee = relationship("Employee", back_populates="attendance_days")
    department = relationship("Department", back_populates="attendance_days")
    shift = relationship("Shift", back_populates="attendance_days")
    rate = relationship("DepartmentShiftRate")
    sessions = relationship("AttendanceSession", back_populates="attendance_day", cascade="all, delete-orphan")

class AttendanceSession(Base):
    __tablename__ = "attendance_sessions"

    id = Column(Integer, primary_key=True, index=True)
    attendance_day_id = Column(Integer, ForeignKey("attendance_days.id", ondelete="CASCADE"), nullable=False, index=True)
    in_at = Column(String(10), nullable=False) # e.g. "08:00"
    out_at = Column(String(10), nullable=False) # e.g. "16:00"
    break_minutes = Column(Integer, default=0)
    duration_minutes = Column(Integer, default=0)
    session_order = Column(Integer, default=1)
    created_at = Column(DateTime, default=datetime.utcnow)

    attendance_day = relationship("AttendanceDay", back_populates="sessions")

class Holiday(Base):
    __tablename__ = "holidays"

    id = Column(Integer, primary_key=True, index=True)
    date = Column(Date, nullable=False, unique=True, index=True)
    name = Column(String(100), nullable=False)
    applies_to_all = Column(Boolean, default=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)

class WeeklyOffRule(Base):
    __tablename__ = "weekly_off_rules"

    id = Column(Integer, primary_key=True, index=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=True)
    day_of_week = Column(Integer, nullable=False, default=6) # 0=Monday, 6=Sunday

class AdvanceTransaction(Base):
    __tablename__ = "advance_transactions"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    transaction_date = Column(Date, nullable=False, index=True)
    transaction_type = Column(String(30), nullable=False) # ISSUE, RECOVERY, ADJUSTMENT, WRITE_OFF
    amount = Column(Numeric(12, 2), nullable=False)
    description = Column(String(255), nullable=True)
    remarks = Column(Text, nullable=True)
    user_id = Column(Integer, nullable=True)
    username = Column(String(80), nullable=True)
    payroll_period_id = Column(Integer, ForeignKey("payroll_periods.id"), nullable=True, index=True)
    is_reversal = Column(Boolean, default=False)
    reversed_transaction_id = Column(Integer, ForeignKey("advance_transactions.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee", back_populates="advance_transactions")
    payroll_period = relationship("PayrollPeriod", back_populates="advance_transactions")

class DeductionTransaction(Base):
    __tablename__ = "deduction_transactions"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    transaction_date = Column(Date, nullable=False, index=True)
    category = Column(String(50), nullable=False) # Canteen, Uniform, Penalty, Other
    amount = Column(Numeric(12, 2), nullable=False)
    reason = Column(Text, nullable=True)
    user_id = Column(Integer, nullable=True)
    username = Column(String(80), nullable=True)
    payroll_period_id = Column(Integer, ForeignKey("payroll_periods.id"), nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee", back_populates="deduction_transactions")
    payroll_period = relationship("PayrollPeriod", back_populates="deduction_transactions")

class OtherEarningTransaction(Base):
    __tablename__ = "other_earning_transactions"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    transaction_date = Column(Date, nullable=False, index=True)
    category = Column(String(50), nullable=False) # Bonus, Allowance, Incentive, Other
    amount = Column(Numeric(12, 2), nullable=False)
    reason = Column(Text, nullable=True)
    user_id = Column(Integer, nullable=True)
    username = Column(String(80), nullable=True)
    payroll_period_id = Column(Integer, ForeignKey("payroll_periods.id"), nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee", back_populates="other_earning_transactions")
    payroll_period = relationship("PayrollPeriod", back_populates="other_earning_transactions")

class PayrollPeriod(Base):
    __tablename__ = "payroll_periods"

    id = Column(Integer, primary_key=True, index=True)
    start_date = Column(Date, nullable=False, index=True)
    end_date = Column(Date, nullable=False, index=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True, index=True)
    status = Column(String(30), default="DRAFT", index=True) # DRAFT, APPROVED, LOCKED, PAID
    revision = Column(Integer, default=1)
    document_no = Column(String(50), unique=True, index=True)
    paid_date = Column(Date, nullable=True)
    payment_mode = Column(String(50), nullable=True) # CASH, BANK_TRANSFER, CHEQUE
    generated_by = Column(String(80), nullable=True)
    approved_by = Column(String(80), nullable=True)
    locked_by = Column(String(80), nullable=True)
    reopened_by = Column(String(80), nullable=True)
    reopen_reason = Column(Text, nullable=True)
    snapshot_metadata = Column(Text, nullable=True) # JSON string
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    department = relationship("Department")
    lines = relationship("PayrollPeriodLine", back_populates="payroll_period", cascade="all, delete-orphan")
    advance_transactions = relationship("AdvanceTransaction", back_populates="payroll_period")
    deduction_transactions = relationship("DeductionTransaction", back_populates="payroll_period")
    other_earning_transactions = relationship("OtherEarningTransaction", back_populates="payroll_period")

class PayrollPeriodLine(Base):
    __tablename__ = "payroll_period_lines"

    id = Column(Integer, primary_key=True, index=True)
    payroll_period_id = Column(Integer, ForeignKey("payroll_periods.id", ondelete="CASCADE"), nullable=False, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    primary_department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)

    employee_code = Column(String(50), nullable=False)
    employee_name = Column(String(150), nullable=False)
    department_name = Column(String(100), nullable=True)
    shift_name = Column(String(100), nullable=True)
    daily_salary_display = Column(String(50), nullable=True)

    present_days = Column(Numeric(6, 2), default=0.00)
    half_days = Column(Numeric(6, 2), default=0.00)
    effective_days = Column(Numeric(6, 2), default=0.00)
    regular_hours = Column(Numeric(8, 2), default=0.00)
    ot_hours = Column(Numeric(8, 2), default=0.00)

    basic_earnings = Column(Numeric(12, 2), default=0.00)
    ot_earnings = Column(Numeric(12, 2), default=0.00)
    other_earnings = Column(Numeric(12, 2), default=0.00)
    gross_total = Column(Numeric(12, 2), default=0.00)

    previous_advance = Column(Numeric(12, 2), default=0.00)
    advance_issued = Column(Numeric(12, 2), default=0.00)
    advance_deduction = Column(Numeric(12, 2), default=0.00)
    other_deductions = Column(Numeric(12, 2), default=0.00)
    net_payable = Column(Numeric(12, 2), default=0.00)

    rate_breakdown = Column(Text, nullable=True) # JSON
    attendance_day_ids = Column(Text, nullable=True) # JSON list [1, 2, 3]
    signature_text = Column(String(100), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    payroll_period = relationship("PayrollPeriod", back_populates="lines")
    employee = relationship("Employee")
    primary_department = relationship("Department")

class CompanySettings(Base):
    __tablename__ = "company_settings"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), default="MillCore Spinning Mills Pvt Ltd")
    address = Column(Text, default="Plot 42-48, Industrial Area, Textile Zone, Palladam Road, Coimbatore, Tamil Nadu")
    logo_path = Column(String(255), nullable=True)
    payroll_policy_weekly_off = Column(String(20), default="UNPAID") # UNPAID, PAID
    payroll_policy_holiday = Column(String(20), default="UNPAID")    # UNPAID, PAID
    payroll_policy_leave = Column(String(20), default="UNPAID")      # UNPAID, PAID
    auto_approve_ot = Column(Boolean, default=False)
    bulk_mark_present_enabled = Column(Boolean, default=True)
    cash_round_off = Column(String(30), default="NONE") # NONE, ROUND_NEAREST_1, ROUND_NEAREST_10
    supervisor_backdating_window_days = Column(Integer, default=3)
    paper_size_default = Column(String(10), default="A4") # A4, A3
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(80), unique=True, index=True, nullable=False)
    email = Column(String(120), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(120), default="System Administrator")
    role = Column(String(40), default="ADMINISTRATOR") # ADMINISTRATOR, ACCOUNTANT, SUPERVISOR, HR_MANAGER, TIMEKEEPER, WORKER
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    department = relationship("Department")

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=True)
    username = Column(String(80), default="system")
    action = Column(String(100), nullable=False)
    target_entity = Column(String(60), nullable=False)
    target_id = Column(String(50), nullable=True)
    details = Column(Text, nullable=True)
    before_value = Column(Text, nullable=True)
    after_value = Column(Text, nullable=True)
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

# Legacy tables preserved for backwards compatibility and data history
class ShiftAssignment(Base):
    __tablename__ = "shift_assignments"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    shift_id = Column(Integer, ForeignKey("shifts.id"), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee", back_populates="shift_assignments", foreign_keys=[employee_id])
    shift = relationship("Shift", back_populates="assignments")

class WorkSession(Base):
    __tablename__ = "work_sessions"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    work_date = Column(Date, nullable=False, index=True)
    session_type = Column(String(40), default="REGULAR_SHIFT")
    assigned_shift_id = Column(Integer, ForeignKey("shifts.id"), nullable=True)
    start_time = Column(String(10), nullable=False)
    end_time = Column(String(10), nullable=False)
    break_duration_minutes = Column(Integer, default=0)
    duration_hours = Column(Float, nullable=False, default=0.0)
    is_overnight = Column(Boolean, default=False)
    approval_status = Column(String(30), default="APPROVED")
    remarks = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee", back_populates="work_sessions")
    assigned_shift = relationship("Shift")

class DailyWorkSummary(Base):
    __tablename__ = "daily_work_summaries"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    work_date = Column(Date, nullable=False, index=True)
    assigned_shift_code = Column(String(20), default="A")
    scheduled_hours = Column(Float, default=8.0)
    regular_hours = Column(Float, default=8.0)
    extra_shift_hours = Column(Float, default=0.0)
    eligible_ot_hours = Column(Float, default=0.0)
    total_recorded_hours = Column(Float, default=8.0)
    break_hours = Column(Float, default=0.0)
    net_payable_hours = Column(Float, default=8.0)
    late_minutes = Column(Integer, default=0)
    early_exit_minutes = Column(Integer, default=0)
    is_overnight = Column(Boolean, default=False)
    attendance_status = Column(String(30), default="PRESENT")
    approval_status = Column(String(30), default="APPROVED")
    notes = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    employee = relationship("Employee", back_populates="daily_summaries")

class AttendanceRecord(Base):
    __tablename__ = "attendance_records"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    status = Column(String(40), default="PRESENT")
    check_in_time = Column(String(10), nullable=True)
    check_out_time = Column(String(10), nullable=True)
    total_hours = Column(Float, default=8.0)
    regular_hours = Column(Float, default=8.0)
    extra_hours = Column(Float, default=0.0)
    ot_hours = Column(Float, default=0.0)
    late_minutes = Column(Integer, default=0)
    early_departure_minutes = Column(Integer, default=0)
    shift_code = Column(String(20), default="A")
    supervisor_approved = Column(Boolean, default=True)
    hr_approved = Column(Boolean, default=True)
    remarks = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee", back_populates="attendance_records")

class LeaveType(Base):
    __tablename__ = "leave_types"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(60), unique=True, nullable=False)
    code = Column(String(20), unique=True, nullable=False)
    days_allowed_per_year = Column(Float, default=12.0)
    is_paid = Column(Boolean, default=False)

class LeaveApplication(Base):
    __tablename__ = "leave_applications"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    leave_type_id = Column(Integer, ForeignKey("leave_types.id"), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    total_days = Column(Float, default=1.0)
    reason = Column(Text, nullable=True)
    status = Column(String(30), default="PENDING")
    approved_by = Column(String(80), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee")
    leave_type = relationship("LeaveType")

class OvertimeRule(Base):
    __tablename__ = "overtime_rules"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), default="Standard Mill Overtime Policy")
    daily_threshold_hours = Column(Float, default=8.0)
    rate_multiplier = Column(Float, default=1.5)
    is_active = Column(Boolean, default=True)

class OvertimeRecord(Base):
    __tablename__ = "overtime_records"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    date = Column(Date, nullable=False)
    hours = Column(Float, default=0.0)
    rate_applied = Column(Float, default=1.5)
    hourly_rate = Column(Float, default=85.0)
    calculated_amount = Column(Float, default=0.0)
    status = Column(String(30), default="APPROVED")
    approved_by = Column(String(80), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee")

class LoanAdvance(Base):
    __tablename__ = "loan_advances"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    amount_issued = Column(Float, nullable=False)
    issued_date = Column(Date, default=date.today)
    monthly_deduction = Column(Float, default=1000.0)
    recovered_amount = Column(Float, default=0.0)
    outstanding_balance = Column(Float, nullable=False)
    purpose = Column(String(200), default="Festival Advance")
    status = Column(String(30), default="ACTIVE")
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee")

class BonusScheme(Base):
    __tablename__ = "bonus_schemes"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    bonus_type = Column(String(50), default="ATTENDANCE")
    flat_amount = Column(Float, default=1500.0)
    min_attendance_days = Column(Integer, default=24)
    is_active = Column(Boolean, default=True)

class BonusRecord(Base):
    __tablename__ = "bonus_records"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    bonus_scheme_id = Column(Integer, ForeignKey("bonus_schemes.id"), nullable=True)
    bonus_name = Column(String(100), default="Attendance Bonus")
    amount = Column(Float, default=1500.0)
    payout_month = Column(String(20), nullable=False)
    status = Column(String(30), default="APPROVED")
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee")

class PayrollRun(Base):
    __tablename__ = "payroll_runs"

    id = Column(Integer, primary_key=True, index=True)
    month_year = Column(String(20), nullable=False, unique=True, index=True)
    status = Column(String(30), default="DRAFT")
    total_gross = Column(Float, default=0.0)
    total_deductions = Column(Float, default=0.0)
    total_net = Column(Float, default=0.0)
    processed_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    approved_at = Column(DateTime, nullable=True)
    approved_by = Column(String(80), nullable=True)

    items = relationship("PayrollItem", back_populates="payroll_run")

class PayrollItem(Base):
    __tablename__ = "payroll_items"

    id = Column(Integer, primary_key=True, index=True)
    payroll_run_id = Column(Integer, ForeignKey("payroll_runs.id"), nullable=False)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)

    payable_days = Column(Float, default=26.0)
    regular_hours = Column(Float, default=208.0)
    extra_shift_hours = Column(Float, default=0.0)
    overtime_hours = Column(Float, default=0.0)

    basic_wage = Column(Float, default=0.0)
    hra = Column(Float, default=0.0)
    allowances = Column(Float, default=0.0)
    extra_shift_pay = Column(Float, default=0.0)
    overtime_pay = Column(Float, default=0.0)
    bonus_pay = Column(Float, default=0.0)
    gross_earnings = Column(Float, default=0.0)

    advance_deduction = Column(Float, default=0.0)
    pf_deduction = Column(Float, default=0.0)
    esi_deduction = Column(Float, default=0.0)
    other_deductions = Column(Float, default=0.0)
    total_deductions = Column(Float, default=0.0)

    net_salary = Column(Float, default=0.0)
    payment_status = Column(String(30), default="UNPAID")
    created_at = Column(DateTime, default=datetime.utcnow)

    payroll_run = relationship("PayrollRun", back_populates="items")
    employee = relationship("Employee")

class ImportBatch(Base):
    __tablename__ = "import_batches"

    id = Column(Integer, primary_key=True, index=True)
    file_name = Column(String(255), nullable=False)
    import_type = Column(String(50), default="WORK_REGISTER")
    status = Column(String(30), default="UPLOADED")
    total_rows = Column(Integer, default=0)
    valid_rows = Column(Integer, default=0)
    error_rows = Column(Integer, default=0)
    error_summary = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    rows = relationship("ImportRow", back_populates="batch")

class ImportRow(Base):
    __tablename__ = "import_rows"

    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(Integer, ForeignKey("import_batches.id"), nullable=False)
    row_number = Column(Integer, nullable=False)
    raw_data = Column(Text, nullable=False)
    is_valid = Column(Boolean, default=True)
    validation_message = Column(String(255), nullable=True)

    batch = relationship("ImportBatch", back_populates="rows")
