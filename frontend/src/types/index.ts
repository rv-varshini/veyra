export interface Employee {
  id: number;
  employee_id: string;
  first_name: string;
  last_name: string;
  gender: string;
  date_of_birth?: string;
  mobile_number?: string;
  email?: string;
  address?: string;
  emergency_contact?: string;
  department_id: number;
  department_name?: string;
  designation_id: number;
  designation_title?: string;
  default_shift_id?: number;
  shift_name?: string;
  employment_type: string;
  employment_status: string;
  date_of_joining: string;
  basic_salary_or_daily_wage: number;
  wage_type: string;
  hra_allowance: number;
  conveyance_allowance: number;
  special_allowance: number;
  bank_account_number?: string;
  bank_ifsc?: string;
  payment_method: string;
  created_at: string;
}

export interface Department {
  id: number;
  name: string;
  code: string;
  description?: string;
  is_active: boolean;
}

export interface Designation {
  id: number;
  title: string;
  code: string;
  grade: string;
  department_id?: number;
  is_active: boolean;
}

export interface Shift {
  id: number;
  name: string;
  shift_code: string;
  start_time: string;
  end_time: string;
  break_duration_minutes: number;
  duration_hours: number;
  is_overnight: boolean;
  category: string;
  color_code: string;
  is_active: boolean;
}

export interface ShiftAssignment {
  id: number;
  employee_id: number;
  employee_code: string;
  employee_name: string;
  department: string;
  shift_id: number;
  shift_name: string;
  shift_code: string;
  start_date: string;
  end_date: string;
}

export interface WorkSession {
  id: number;
  employee_id: number;
  employee_code?: string;
  employee_name?: string;
  department_name?: string;
  work_date: string;
  session_type: string;
  assigned_shift_id?: number;
  start_time: string;
  end_time: string;
  break_duration_minutes: number;
  duration_hours: number;
  is_overnight: boolean;
  approval_status: string;
  remarks?: string;
}

export interface DailyWorkSummary {
  id: number;
  employee_id: number;
  employee_code: string;
  employee_name: string;
  department_name: string;
  work_date: string;
  assigned_shift_code: string;
  scheduled_hours: number;
  regular_hours: number;
  extra_shift_hours: number;
  eligible_ot_hours: number;
  total_recorded_hours: number;
  break_hours: number;
  net_payable_hours: number;
  late_minutes: number;
  early_exit_minutes: number;
  is_overnight: boolean;
  attendance_status: string;
  approval_status: string;
  notes?: string;
  sessions: WorkSession[];
}

export interface AttendanceRecord {
  id: number;
  employee_id: number;
  employee_code?: string;
  employee_name?: string;
  department_name?: string;
  date: string;
  status: string;
  check_in_time?: string;
  check_out_time?: string;
  total_hours: number;
  regular_hours: number;
  extra_hours: number;
  ot_hours: number;
  shift_code: string;
  remarks?: string;
}

export interface LeaveType {
  id: number;
  name: string;
  code: string;
  days_allowed_per_year: number;
  is_paid: boolean;
}

export interface LeaveApplication {
  id: number;
  employee_id: number;
  employee_code?: string;
  employee_name?: string;
  leave_type_name?: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason?: string;
  status: string;
  created_at: string;
}

export interface LoanAdvance {
  id: number;
  employee_id: number;
  employee_code?: string;
  employee_name?: string;
  amount_issued: number;
  issued_date: string;
  monthly_deduction: number;
  recovered_amount: number;
  outstanding_balance: number;
  purpose: string;
  status: string;
}

export interface BonusScheme {
  id: number;
  name: string;
  bonus_type: string;
  flat_amount: number;
  min_attendance_days: number;
  is_active: boolean;
}

export interface BonusRecord {
  id: number;
  employee_id: number;
  employee_code?: string;
  employee_name?: string;
  bonus_name: string;
  amount: number;
  payout_month: string;
  status: string;
}

export interface PayrollItem {
  id: number;
  employee_id: number;
  employee_code: string;
  employee_name: string;
  department_name: string;
  payable_days: number;
  regular_hours: number;
  extra_shift_hours: number;
  overtime_hours: number;
  basic_wage: number;
  hra: number;
  allowances: number;
  extra_shift_pay: number;
  overtime_pay: number;
  bonus_pay: number;
  gross_earnings: number;
  advance_deduction: number;
  pf_deduction: number;
  esi_deduction: number;
  other_deductions: number;
  total_deductions: number;
  net_salary: number;
  payment_status: string;
}

export interface PayrollRun {
  id: number;
  month_year: string;
  status: string;
  total_gross: number;
  total_deductions: number;
  total_net: number;
  processed_count: number;
  created_at: string;
  approved_at?: string;
  items: PayrollItem[];
}

export interface ImportPreviewRow {
  row_number: number;
  data: Record<string, any>;
  is_valid: boolean;
  validation_message?: string;
}

export interface ImportBatch {
  id: number;
  file_name: string;
  import_type: string;
  status: string;
  total_rows: number;
  valid_rows: number;
  error_rows: number;
  created_at: string;
  preview_rows: ImportPreviewRow[];
}

export interface DashboardStats {
  total_employees: number;
  active_employees: number;
  present_today: number;
  absent_today: number;
  late_today: number;
  on_leave_today: number;
  total_working_hours_today: number;
  extra_shift_hours_today: number;
  overtime_hours_today: number;
  pending_approvals: number;
  pending_payroll: number;
  department_headcounts: { department: string; count: number; code: string }[];
  shift_attendance: { shift_name: string; shift_code: string; count: number; is_overnight: boolean }[];
  recent_work_sessions: {
    id: number;
    employee_id: string;
    employee_name: string;
    department: string;
    work_date: string;
    session_type: string;
    start_time: string;
    end_time: string;
    duration_hours: number;
    is_overnight: boolean;
    approval_status: string;
  }[];
}

