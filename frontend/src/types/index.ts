export interface Employee {
  id: number;
  employee_id: string;
  employee_code?: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  gender: string;
  date_of_birth?: string;
  mobile_number?: string;
  mobile?: string;
  email?: string;
  address?: string;
  emergency_contact?: string;
  department_id?: number;
  department_name?: string;
  designation_id?: number;
  designation_title?: string;
  default_shift_id?: number;
  shift_id?: number;
  shift_name?: string;
  employment_type: string;
  employment_status: string;
  status?: string;
  date_of_joining?: string;
  joining_date?: string;
  date_of_exit?: string;
  exit_date?: string;
  basic_salary_or_daily_wage?: number;
  wage_type?: string;
  hra_allowance?: number;
  conveyance_allowance?: number;
  special_allowance?: number;
  bank_account_number?: string;
  bank_ifsc?: string;
  bank_details?: string;
  payment_method: string;
  aadhaar?: string;
  aadhaar_last4?: string;
  is_assigned?: boolean;
  missing_assignment_warning?: string;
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
  standard_hours?: number;
  is_overnight: boolean;
  allows_midnight_crossing?: boolean;
  category: string;
  color_code: string;
  is_active: boolean;
}

export interface DepartmentShiftRate {
  id: number;
  department_id: number;
  department_name?: string;
  shift_id: number;
  shift_name?: string;
  daily_salary: number;
  standard_hours: number;
  ot_multiplier: number;
  effective_from: string;
  is_active: boolean;
  created_at?: string;
  created_by?: string;
  impacted_unlocked_records?: number;
}

export interface ShiftAssignment {
  id: number;
  employee_id: number;
  employee_name?: string;
  employee_code?: string;
  department?: string;
  shift_id: number;
  shift_name?: string;
  shift_code?: string;
  start_date: string;
  end_date?: string;
  created_at: string;
}

export interface AttendanceSession {
  id?: number;
  attendance_day_id?: number;
  in_at: string;
  out_at: string;
  break_minutes: number;
  duration_minutes?: number;
  session_order?: number;
}

export interface AttendanceDay {
  id: number;
  employee_id: number;
  employee_code?: string;
  employee_name?: string;
  work_date: string;
  department_id?: number;
  department_name?: string;
  shift_id?: number;
  shift_name?: string;
  status: string; // P, A, HD, WO, H, L, NM
  source: string; // PUNCH, MANUAL, DEFAULT, IMPORT
  worked_minutes: number;
  regular_minutes: number;
  ot_minutes: number;
  break_minutes: number;
  worked_hours?: number;
  regular_hours?: number;
  ot_hours?: number;
  rate_id?: number;
  daily_salary?: number;
  hourly_rate?: number;
  ot_multiplier?: number;
  regular_pay: number;
  ot_pay: number;
  total_pay: number;
  ot_status: string; // PENDING, APPROVED, REJECTED
  approval_status: string; // DRAFT, APPROVED, LOCKED
  remarks?: string;
  correction_reason?: string;
  version: number;
  is_rate_missing?: boolean;
  sessions?: AttendanceSession[];
  settled_in_period_doc?: string;
  created_at?: string;
  updated_at?: string;
}

export interface AdvanceTransaction {
  id: number;
  employee_id: number;
  employee_code?: string;
  employee_name?: string;
  transaction_date: string;
  transaction_type: string; // ISSUE, RECOVERY, ADJUSTMENT, WRITE_OFF
  amount: number;
  description?: string;
  remarks?: string;
  user_id?: number;
  username?: string;
  payroll_period_id?: number;
  is_reversal: boolean;
  reversed_transaction_id?: number;
  created_at: string;
}

export interface DeductionTransaction {
  id: number;
  employee_id: number;
  employee_code?: string;
  employee_name?: string;
  transaction_date: string;
  category: string;
  amount: number;
  reason?: string;
  user_id?: number;
  username?: string;
  payroll_period_id?: number;
  created_at: string;
}

export interface OtherEarningTransaction {
  id: number;
  employee_id: number;
  employee_code?: string;
  employee_name?: string;
  transaction_date: string;
  category: string;
  amount: number;
  reason?: string;
  user_id?: number;
  username?: string;
  payroll_period_id?: number;
  created_at: string;
}

export interface PayrollPeriodLine {
  id: number;
  payroll_period_id: number;
  employee_id: number;
  primary_department_id?: number;
  employee_code: string;
  employee_name: string;
  department_name?: string;
  shift_name?: string;
  daily_salary_display?: string;
  present_days: number;
  half_days: number;
  effective_days: number;
  regular_hours: number;
  ot_hours: number;
  basic_earnings: number;
  ot_earnings: number;
  other_earnings: number;
  gross_total: number;
  previous_advance: number;
  advance_issued: number;
  advance_deduction: number;
  other_deductions: number;
  net_payable: number;
  rate_breakdown?: string;
  attendance_day_ids?: string;
  signature_text?: string;
  created_at: string;
}

export interface PayrollPeriod {
  id: number;
  start_date: string;
  end_date: string;
  department_id?: number;
  department_name?: string;
  status: string; // DRAFT, APPROVED, LOCKED, PAID
  revision: number;
  document_no: string;
  paid_date?: string;
  payment_mode?: string;
  generated_by?: string;
  approved_by?: string;
  locked_by?: string;
  reopened_by?: string;
  reopen_reason?: string;
  snapshot_metadata?: string;
  created_at: string;
  updated_at: string;
  lines: PayrollPeriodLine[];
  warnings?: string[];
  total_gross?: number;
  total_net?: number;
}

export interface CompanySettings {
  id: number;
  name: string;
  address: string;
  logo_path?: string;
  payroll_policy_weekly_off: string;
  payroll_policy_holiday: string;
  payroll_policy_leave: string;
  auto_approve_ot: boolean;
  bulk_mark_present_enabled: boolean;
  cash_round_off: string;
  supervisor_backdating_window_days: number;
  paper_size_default: string;
}

export interface WorkSession {
  id: number;
  employee_id: number;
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
  created_at: string;
}

export interface DailyWorkSummary {
  id: number;
  employee_id: number;
  employee_code?: string;
  employee_name?: string;
  department_name?: string;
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
  created_at: string;
  sessions?: WorkSession[];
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
  late_minutes?: number;
  early_departure_minutes?: number;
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
  employee_name?: string;
  employee_code?: string;
  leave_type_id: number;
  leave_type_name?: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason?: string;
  status: string;
  approved_by?: string;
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
  created_at: string;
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
  employee_name?: string;
  employee_code?: string;
  bonus_name: string;
  amount: number;
  payout_month: string;
  status: string;
  created_at: string;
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
  classification?: string; // New, Will Update, Duplicate, Locked/Approved, Invalid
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

export type RosterStatus =
  | 'PRESENT' | 'ABSENT' | 'ON_LEAVE' | 'LEAVE_PENDING'
  | 'NOT_STARTED' | 'SCHEDULED' | 'OFF' | 'UNASSIGNED';

export interface RosterRow {
  employee_pk: number;
  employee_code: string;
  name: string;
  department: string | null;
  shift_code: string | null;
  shift_name: string | null;
  shift_source: 'ASSIGNMENT' | 'EMPLOYEE_DEFAULT' | 'ATTENDANCE' | 'NONE';
  status: RosterStatus;
  absence_source: 'MARKED' | 'AUTO' | null;
  in_time: string | null;
  out_time: string | null;
  hours: number | null;
  leave_type: string | null;
  leave_period: string | null;
  leave_reason: string | null;
  remarks: string | null;
}

export interface RosterShift {
  id: number;
  code: string;
  name: string;
  start_time: string;
  end_time: string;
  duration_hours: number;
  is_overnight: boolean;
  headcount: number;
}

export interface RosterResponse {
  date: string;
  is_future: boolean;
  shift_code: string;
  shifts: RosterShift[];
  counts: Record<string, number>;
  summary: Record<RosterStatus, number> & {
    rostered: number;
    auto_absent: number;
    attendance_rate: number | null;
  };
  rows: RosterRow[];
}
