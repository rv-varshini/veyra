from datetime import date, datetime
from typing import Optional, List, Any
from pydantic import BaseModel, Field

# Token Schemas
class Token(BaseModel):
    access_token: str
    token_type: str
    role: str
    username: str

class LoginRequest(BaseModel):
    username: str
    password: str

# Department & Designation
class DepartmentBase(BaseModel):
    name: str
    code: str
    description: Optional[str] = None
    is_active: bool = True

class DepartmentCreate(DepartmentBase):
    pass

class DepartmentOut(DepartmentBase):
    id: int
    class Config:
        from_attributes = True

class DesignationBase(BaseModel):
    title: str
    code: str
    grade: str = "OPERATOR"
    is_active: bool = True

class DesignationCreate(DesignationBase):
    department_id: Optional[int] = None

class DesignationOut(DesignationBase):
    id: int
    department_id: Optional[int] = None
    class Config:
        from_attributes = True

# Shift Schemas
class ShiftBase(BaseModel):
    name: str
    shift_code: str
    start_time: str
    end_time: str
    break_duration_minutes: int = 0
    duration_hours: float = 12.0
    is_overnight: bool = False
    category: str = "PRODUCTION"
    color_code: str = "#3B82F6"
    is_active: bool = True

class ShiftCreate(ShiftBase):
    pass

class ShiftOut(ShiftBase):
    id: int
    class Config:
        from_attributes = True

# Employee Schemas
class EmployeeBase(BaseModel):
    employee_id: str
    name: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    gender: str = "MALE"
    date_of_birth: Optional[date] = None
    mobile_number: Optional[str] = None
    mobile: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    emergency_contact: Optional[str] = None
    nominee_name: Optional[str] = None
    nominee_relation: Optional[str] = None
    department_id: Optional[int] = None
    designation_id: Optional[int] = None
    designation: Optional[str] = None
    default_shift_id: Optional[int] = None
    shift_id: Optional[int] = None
    employment_type: str = "PERMANENT"
    employment_status: str = "ACTIVE"
    status: str = "ACTIVE"
    date_of_joining: Optional[date] = Field(default_factory=date.today)
    joining_date: Optional[date] = None
    date_of_exit: Optional[date] = None
    exit_date: Optional[date] = None
    exit_reason: Optional[str] = None
    basic_salary_or_daily_wage: Optional[float] = 650.0
    wage_type: str = "DAILY"
    hra_allowance: Optional[float] = 0.0
    conveyance_allowance: Optional[float] = 0.0
    special_allowance: Optional[float] = 0.0
    bank_account_number: Optional[str] = None
    bank_ifsc: Optional[str] = None
    bank_details: Optional[str] = None
    payment_method: str = "BANK_TRANSFER"
    aadhaar: Optional[str] = None

class EmployeeCreate(BaseModel):
    employee_id: str
    name: str
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    gender: Optional[str] = "MALE"
    date_of_birth: Optional[date] = None
    mobile_number: Optional[str] = None
    mobile: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    department_id: Optional[int] = None
    designation_id: Optional[int] = None
    designation: Optional[str] = None
    default_shift_id: Optional[int] = None
    shift_id: Optional[int] = None
    employment_type: Optional[str] = "PERMANENT"
    employment_status: Optional[str] = "ACTIVE"
    status: Optional[str] = "ACTIVE"
    date_of_joining: Optional[date] = Field(default_factory=date.today)
    joining_date: Optional[date] = None
    bank_account_number: Optional[str] = None
    bank_ifsc: Optional[str] = None
    bank_details: Optional[str] = None
    payment_method: Optional[str] = "BANK_TRANSFER"
    aadhaar: Optional[str] = None

class EmployeeUpdate(BaseModel):
    name: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    gender: Optional[str] = None
    mobile_number: Optional[str] = None
    mobile: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    department_id: Optional[int] = None
    designation_id: Optional[int] = None
    designation: Optional[str] = None
    default_shift_id: Optional[int] = None
    shift_id: Optional[int] = None
    employment_type: Optional[str] = None
    employment_status: Optional[str] = None
    status: Optional[str] = None
    joining_date: Optional[date] = None
    date_of_joining: Optional[date] = None
    exit_date: Optional[date] = None
    date_of_exit: Optional[date] = None
    exit_reason: Optional[str] = None
    bank_account_number: Optional[str] = None
    bank_ifsc: Optional[str] = None
    bank_details: Optional[str] = None
    payment_method: Optional[str] = None
    aadhaar: Optional[str] = None

class EmployeeOut(BaseModel):
    id: int
    employee_id: str
    employee_code: Optional[str] = None
    name: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    gender: Optional[str] = "MALE"
    date_of_birth: Optional[date] = None
    mobile_number: Optional[str] = None
    mobile: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    designation_id: Optional[int] = None
    designation_title: Optional[str] = None
    default_shift_id: Optional[int] = None
    shift_id: Optional[int] = None
    shift_name: Optional[str] = None
    employment_type: Optional[str] = "PERMANENT"
    employment_status: Optional[str] = "ACTIVE"
    status: Optional[str] = "ACTIVE"
    joining_date: Optional[date] = None
    date_of_joining: Optional[date] = None
    exit_date: Optional[date] = None
    date_of_exit: Optional[date] = None
    bank_account_number: Optional[str] = None
    bank_ifsc: Optional[str] = None
    payment_method: Optional[str] = "BANK_TRANSFER"
    aadhaar_last4: Optional[str] = None
    is_assigned: bool = True
    missing_assignment_warning: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class AadhaarRevealResponse(BaseModel):
    employee_id: int
    employee_code: str
    name: str
    full_aadhaar: str
    revealed_by: str
    revealed_at: datetime
    reason: Optional[str] = None

# Work Session Schemas
class WorkSessionBase(BaseModel):
    employee_id: int
    work_date: date
    session_type: str = "REGULAR_SHIFT" # REGULAR_SHIFT, EXTRA_SHIFT, OVERTIME_CALLOUT
    assigned_shift_id: Optional[int] = None
    start_time: str
    end_time: str
    break_duration_minutes: int = 0
    duration_hours: Optional[float] = None
    is_overnight: bool = False
    approval_status: str = "APPROVED"
    remarks: Optional[str] = None

class WorkSessionCreate(WorkSessionBase):
    pass

class WorkSessionOut(WorkSessionBase):
    id: int
    employee_code: Optional[str] = None
    employee_name: Optional[str] = None
    department_name: Optional[str] = None
    duration_hours: float
    class Config:
        from_attributes = True

# Daily Work Summary Schemas
class DailyWorkSummaryOut(BaseModel):
    id: int
    employee_id: int
    employee_code: str
    employee_name: str
    department_name: str
    work_date: date
    assigned_shift_code: str
    scheduled_hours: float
    regular_hours: float
    extra_shift_hours: float
    eligible_ot_hours: float
    total_recorded_hours: float
    break_hours: float
    net_payable_hours: float
    late_minutes: int
    early_exit_minutes: int
    is_overnight: bool
    attendance_status: str
    approval_status: str
    notes: Optional[str] = None
    sessions: List[WorkSessionOut] = []
    class Config:
        from_attributes = True

# Attendance Schemas
class AttendanceRecordBase(BaseModel):
    employee_id: int
    date: date
    status: str = "PRESENT"
    check_in_time: Optional[str] = None
    check_out_time: Optional[str] = None
    total_hours: float = 8.0
    regular_hours: float = 8.0
    extra_hours: float = 0.0
    ot_hours: float = 0.0
    shift_code: str = "A"
    remarks: Optional[str] = None

class AttendanceRecordCreate(AttendanceRecordBase):
    pass

class AttendanceRecordOut(AttendanceRecordBase):
    id: int
    employee_code: Optional[str] = None
    employee_name: Optional[str] = None
    department_name: Optional[str] = None
    class Config:
        from_attributes = True

# Leave Schemas
class LeaveTypeOut(BaseModel):
    id: int
    name: str
    code: str
    days_allowed_per_year: float
    is_paid: bool
    class Config:
        from_attributes = True

class LeaveApplicationCreate(BaseModel):
    employee_id: int
    leave_type_id: int
    start_date: date
    end_date: date
    total_days: float = 1.0
    reason: Optional[str] = None

class LeaveApplicationOut(BaseModel):
    id: int
    employee_id: int
    employee_code: Optional[str] = None
    employee_name: Optional[str] = None
    leave_type_name: Optional[str] = None
    start_date: date
    end_date: date
    total_days: float
    reason: Optional[str] = None
    status: str
    created_at: datetime
    class Config:
        from_attributes = True

# Loan / Advance Schemas
class LoanAdvanceCreate(BaseModel):
    employee_id: int
    amount_issued: float
    issued_date: date = Field(default_factory=date.today)
    monthly_deduction: float = 1000.0
    purpose: str = "Festival Advance"

class LoanAdvanceOut(BaseModel):
    id: int
    employee_id: int
    employee_code: Optional[str] = None
    employee_name: Optional[str] = None
    amount_issued: float
    issued_date: date
    monthly_deduction: float
    recovered_amount: float
    outstanding_balance: float
    purpose: str
    status: str
    class Config:
        from_attributes = True

# Bonus Schemas
class BonusRecordCreate(BaseModel):
    employee_id: int
    bonus_name: str
    amount: float
    payout_month: str # e.g. "2026-11"

class BonusRecordOut(BaseModel):
    id: int
    employee_id: int
    employee_code: Optional[str] = None
    employee_name: Optional[str] = None
    bonus_name: str
    amount: float
    payout_month: str
    status: str
    class Config:
        from_attributes = True

# Payroll Schemas
class PayrollRunGenerateRequest(BaseModel):
    month_year: str # "2026-11"

class PayrollItemOut(BaseModel):
    id: int
    employee_id: int
    employee_code: str
    employee_name: str
    department_name: str
    payable_days: float
    regular_hours: float
    extra_shift_hours: float
    overtime_hours: float
    basic_wage: float
    hra: float
    allowances: float
    extra_shift_pay: float
    overtime_pay: float
    bonus_pay: float
    gross_earnings: float
    advance_deduction: float
    pf_deduction: float
    esi_deduction: float
    other_deductions: float
    total_deductions: float
    net_salary: float
    payment_status: str
    class Config:
        from_attributes = True

class PayrollRunOut(BaseModel):
    id: int
    month_year: str
    status: str
    total_gross: float
    total_deductions: float
    total_net: float
    processed_count: int
    created_at: datetime
    approved_at: Optional[datetime] = None
    items: List[PayrollItemOut] = []
    class Config:
        from_attributes = True

# Excel Import Schemas
class ImportPreviewRow(BaseModel):
    row_number: int
    data: dict
    is_valid: bool
    validation_message: Optional[str] = None

class ImportBatchOut(BaseModel):
    id: int
    file_name: str
    import_type: str
    status: str
    total_rows: int
    valid_rows: int
    error_rows: int
    created_at: datetime
    preview_rows: List[ImportPreviewRow] = []
    class Config:
        from_attributes = True

# Dashboard Stats Schema
class DashboardStats(BaseModel):
    total_employees: int
    active_employees: int
    present_today: int
    absent_today: int
    late_today: int
    on_leave_today: int
    total_working_hours_today: float
    extra_shift_hours_today: float
    overtime_hours_today: float
    pending_approvals: int
    pending_payroll: int
    department_headcounts: List[dict]
    shift_attendance: List[dict]
    recent_work_sessions: List[dict]

