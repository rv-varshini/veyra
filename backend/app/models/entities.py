from datetime import datetime, date, time
from typing import Optional
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, Date, Time, DateTime,
    ForeignKey, Text, Numeric, Enum as SQLEnum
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

class Designation(Base):
    __tablename__ = "designations"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(100), nullable=False, unique=True)
    code = Column(String(30), unique=True, index=True)
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True)
    grade = Column(String(20), default="OPERATOR")
    is_active = Column(Boolean, default=True)

    employees = relationship("Employee", back_populates="designation")

class Shift(Base):
    __tablename__ = "shifts"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(80), nullable=False) # "A Shift", "B Shift", "C Shift (Night)", "General Shift"
    shift_code = Column(String(20), unique=True, index=True, nullable=False)
    start_time = Column(String(10), nullable=False) # e.g. "06:00"
    end_time = Column(String(10), nullable=False)   # e.g. "14:00" or "06:00" for C Shift
    break_duration_minutes = Column(Integer, default=30)
    duration_hours = Column(Float, default=8.0)
    is_overnight = Column(Boolean, default=False)   # e.g. 22:00 to 06:00
    category = Column(String(50), default="PRODUCTION") # PRODUCTION, MAINTENANCE, ADMIN
    color_code = Column(String(20), default="#3B82F6")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    assignments = relationship("ShiftAssignment", back_populates="shift")

class Employee(Base):
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(String(50), unique=True, index=True, nullable=False) # e.g. "SPN0101"
    first_name = Column(String(80), nullable=False)
    last_name = Column(String(80), nullable=False)
    gender = Column(String(20), default="MALE")
    date_of_birth = Column(Date, nullable=True)
    mobile_number = Column(String(25), nullable=True)
    email = Column(String(120), nullable=True)
    address = Column(Text, nullable=True)
    emergency_contact = Column(String(100), nullable=True)
    nominee_name = Column(String(100), nullable=True)
    nominee_relation = Column(String(50), nullable=True)

    # Employment Details
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    designation_id = Column(Integer, ForeignKey("designations.id"), nullable=False)
    default_shift_id = Column(Integer, ForeignKey("shifts.id"), nullable=True)
    employment_type = Column(String(50), default="PERMANENT") # PERMANENT, CONTRACT, TRAINEE, DAILY_WAGE
    employment_status = Column(String(50), default="ACTIVE")  # ACTIVE, INACTIVE, ON_LEAVE, TERMINATED
    date_of_joining = Column(Date, default=date.today)
    date_of_exit = Column(Date, nullable=True)
    exit_reason = Column(Text, nullable=True)
    supervisor_id = Column(Integer, ForeignKey("employees.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Financial / Wage Settings
    basic_salary_or_daily_wage = Column(Float, default=650.0)
    wage_type = Column(String(30), default="DAILY") # DAILY, MONTHLY
    hra_allowance = Column(Float, default=100.0)
    conveyance_allowance = Column(Float, default=50.0)
    special_allowance = Column(Float, default=50.0)
    bank_account_number = Column(String(50), nullable=True)
    bank_ifsc = Column(String(30), nullable=True)
    payment_method = Column(String(30), default="BANK_TRANSFER") # BANK_TRANSFER, CASH, CHEQUE

    department = relationship("Department", back_populates="employees")
    designation = relationship("Designation", back_populates="employees")
    default_shift = relationship("Shift")
    work_sessions = relationship("WorkSession", back_populates="employee")
    daily_summaries = relationship("DailyWorkSummary", back_populates="employee")
    attendance_records = relationship("AttendanceRecord", back_populates="employee")
    shift_assignments = relationship("ShiftAssignment", back_populates="employee", foreign_keys="ShiftAssignment.employee_id")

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
    session_type = Column(String(40), default="REGULAR_SHIFT") # REGULAR_SHIFT, EXTRA_SHIFT, OVERTIME_CALLOUT
    assigned_shift_id = Column(Integer, ForeignKey("shifts.id"), nullable=True)
    start_time = Column(String(10), nullable=False) # "06:00" or "22:00"
    end_time = Column(String(10), nullable=False)   # "14:00" or "06:00"
    break_duration_minutes = Column(Integer, default=0)
    duration_hours = Column(Float, nullable=False, default=0.0)
    is_overnight = Column(Boolean, default=False)
    approval_status = Column(String(30), default="APPROVED") # PENDING, APPROVED, REJECTED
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
    break_hours = Column(Float, default=0.5)
    net_payable_hours = Column(Float, default=8.0)
    late_minutes = Column(Integer, default=0)
    early_exit_minutes = Column(Integer, default=0)
    is_overnight = Column(Boolean, default=False)
    attendance_status = Column(String(30), default="PRESENT") # PRESENT, ABSENT, HALF_DAY, LATE, etc.
    approval_status = Column(String(30), default="APPROVED")   # PENDING, APPROVED, REJECTED
    notes = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    employee = relationship("Employee", back_populates="daily_summaries")

class AttendanceRecord(Base):
    __tablename__ = "attendance_records"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)
    status = Column(String(40), default="PRESENT") # PRESENT, ABSENT, HALF_DAY, LATE, LEAVE, WEEKLY_OFF, HOLIDAY, COMP_OFF, INCOMPLETE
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
    name = Column(String(60), unique=True, nullable=False) # Casual Leave, Sick Leave, Earned Leave
    code = Column(String(20), unique=True, nullable=False) # CL, SL, EL, CO
    days_allowed_per_year = Column(Float, default=12.0)
    is_paid = Column(Boolean, default=True)

class LeaveApplication(Base):
    __tablename__ = "leave_applications"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    leave_type_id = Column(Integer, ForeignKey("leave_types.id"), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    total_days = Column(Float, default=1.0)
    reason = Column(Text, nullable=True)
    status = Column(String(30), default="PENDING") # PENDING, APPROVED, REJECTED
    approved_by = Column(String(80), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee")
    leave_type = relationship("LeaveType")

class OvertimeRule(Base):
    __tablename__ = "overtime_rules"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), default="Standard Mill Overtime Policy")
    daily_threshold_hours = Column(Float, default=8.0)
    rate_multiplier = Column(Float, default=1.5) # e.g. 1.5x base hourly rate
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
    status = Column(String(30), default="APPROVED") # PENDING, APPROVED, REJECTED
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
    status = Column(String(30), default="ACTIVE") # ACTIVE, FULLY_RECOVERED, CANCELLED
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee")

class BonusScheme(Base):
    __tablename__ = "bonus_schemes"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False) # "Monthly Attendance Bonus", "Diwali Festival Bonus"
    bonus_type = Column(String(50), default="ATTENDANCE") # ATTENDANCE, PRODUCTION, FESTIVAL, SPECIAL
    flat_amount = Column(Float, default=1500.0)
    min_attendance_days = Column(Integer, default=24) # e.g. must attend 24 days to get full bonus
    is_active = Column(Boolean, default=True)

class BonusRecord(Base):
    __tablename__ = "bonus_records"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    bonus_scheme_id = Column(Integer, ForeignKey("bonus_schemes.id"), nullable=True)
    bonus_name = Column(String(100), default="Attendance Bonus")
    amount = Column(Float, default=1500.0)
    payout_month = Column(String(20), nullable=False) # e.g. "2026-11"
    status = Column(String(30), default="APPROVED")
    created_at = Column(DateTime, default=datetime.utcnow)

    employee = relationship("Employee")

class PayrollRun(Base):
    __tablename__ = "payroll_runs"

    id = Column(Integer, primary_key=True, index=True)
    month_year = Column(String(20), nullable=False, unique=True, index=True) # "2026-11"
    status = Column(String(30), default="DRAFT") # DRAFT, CALCULATED, REVIEWED, APPROVED, PAID, LOCKED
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

    # Days & Hours
    payable_days = Column(Float, default=26.0)
    regular_hours = Column(Float, default=208.0)
    extra_shift_hours = Column(Float, default=0.0)
    overtime_hours = Column(Float, default=0.0)

    # Earnings
    basic_wage = Column(Float, default=0.0)
    hra = Column(Float, default=0.0)
    allowances = Column(Float, default=0.0)
    extra_shift_pay = Column(Float, default=0.0)
    overtime_pay = Column(Float, default=0.0)
    bonus_pay = Column(Float, default=0.0)
    gross_earnings = Column(Float, default=0.0)

    # Deductions
    advance_deduction = Column(Float, default=0.0)
    pf_deduction = Column(Float, default=0.0)
    esi_deduction = Column(Float, default=0.0)
    other_deductions = Column(Float, default=0.0)
    total_deductions = Column(Float, default=0.0)

    # Net
    net_salary = Column(Float, default=0.0)
    payment_status = Column(String(30), default="UNPAID") # UNPAID, PAID
    created_at = Column(DateTime, default=datetime.utcnow)

    payroll_run = relationship("PayrollRun", back_populates="items")
    employee = relationship("Employee")

class ImportBatch(Base):
    __tablename__ = "import_batches"

    id = Column(Integer, primary_key=True, index=True)
    file_name = Column(String(255), nullable=False)
    import_type = Column(String(50), default="WORK_REGISTER") # WORK_REGISTER, ATTENDANCE, EMPLOYEES
    status = Column(String(30), default="UPLOADED") # UPLOADED, VALIDATED, COMMITTED, FAILED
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
    raw_data = Column(Text, nullable=False) # JSON string of Excel row
    is_valid = Column(Boolean, default=True)
    validation_message = Column(String(255), nullable=True)

    batch = relationship("ImportBatch", back_populates="rows")

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(80), unique=True, index=True, nullable=False)
    email = Column(String(120), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(120), default="System Administrator")
    role = Column(String(40), default="ADMINISTRATOR") # ADMINISTRATOR, HR_MANAGER, SUPERVISOR, TIMEKEEPER, PAYROLL_OFFICER, WORKER
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=True)
    username = Column(String(80), default="system")
    action = Column(String(100), nullable=False) # CREATE_WORK_SESSION, APPROVE_PAYROLL, IMPORT_EXCEL, etc.
    target_entity = Column(String(60), nullable=False)
    target_id = Column(String(50), nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

