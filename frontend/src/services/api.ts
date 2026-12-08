import {
  Employee, Department, Designation, Shift, ShiftAssignment,
  WorkSession, DailyWorkSummary, AttendanceRecord,
  LeaveType, LeaveApplication, LoanAdvance, BonusScheme, BonusRecord,
  PayrollRun, ImportBatch, DashboardStats, RosterResponse
} from '../types';

const BASE_URL = '/api/v1';

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let errMessage = 'An error occurred';
    try {
      const err = await res.json();
      errMessage = err.detail || err.message || JSON.stringify(err);
    } catch {
      errMessage = res.statusText;
    }
    throw new Error(errMessage);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Dashboard
  getDashboardStats: (dateStr?: string, deptId?: number, shiftCode?: string): Promise<DashboardStats> => {
    const params = new URLSearchParams();
    if (dateStr) params.append('target_date', dateStr);
    if (deptId) params.append('department_id', deptId.toString());
    if (shiftCode) params.append('shift_code', shiftCode);
    return fetch(`${BASE_URL}/dashboard/stats?${params.toString()}`).then(r => handleResponse<DashboardStats>(r));
  },

  // Employees
  getEmployees: (search?: string, departmentId?: number, status?: string, includeInactive?: boolean): Promise<Employee[]> => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (departmentId) params.append('department_id', departmentId.toString());
    if (status) params.append('status', status);
    if (includeInactive) params.append('include_inactive', 'true');
    return fetch(`${BASE_URL}/employees?${params.toString()}`).then(r => handleResponse<Employee[]>(r));
  },

  getEmployee: (id: number): Promise<Employee> => {
    return fetch(`${BASE_URL}/employees/${id}`).then(r => handleResponse<Employee>(r));
  },

  createEmployee: (emp: Partial<Employee>): Promise<Employee> => {
    return fetch(`${BASE_URL}/employees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(emp),
    }).then(r => handleResponse<Employee>(r));
  },

  updateEmployee: (id: number, emp: Partial<Employee>): Promise<Employee> => {
    return fetch(`${BASE_URL}/employees/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(emp),
    }).then(r => handleResponse<Employee>(r));
  },

  deleteEmployee: (id: number): Promise<{ message: string }> => {
    return fetch(`${BASE_URL}/employees/${id}`, { method: 'DELETE' }).then(r => handleResponse<{ message: string }>(r));
  },

  revealAadhaar: (id: number, reason: string): Promise<{ employee_id: number; full_aadhaar: string; revealed_by: string; reason?: string }> => {
    return fetch(`${BASE_URL}/employees/${id}/reveal-aadhaar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason })
    }).then(r => handleResponse<{ employee_id: number; full_aadhaar: string; revealed_by: string; reason?: string }>(r));
  },

  getDepartments: (): Promise<Department[]> => {
    return fetch(`${BASE_URL}/employees/meta/departments`).then(r => handleResponse<Department[]>(r));
  },

  getDesignations: (departmentId?: number): Promise<Designation[]> => {
    const params = departmentId ? `?department_id=${departmentId}` : '';
    return fetch(`${BASE_URL}/employees/meta/designations${params}`).then(r => handleResponse<Designation[]>(r));
  },

  // Department Shift Rates
  getRates: (departmentId?: number, shiftId?: number, activeOnly: boolean = false): Promise<any[]> => {
    const params = new URLSearchParams();
    if (departmentId) params.append('department_id', departmentId.toString());
    if (shiftId) params.append('shift_id', shiftId.toString());
    if (activeOnly) params.append('active_only', 'true');
    return fetch(`${BASE_URL}/rates?${params.toString()}`).then(r => handleResponse<any[]>(r));
  },

  createRate: (rate: any): Promise<any> => {
    return fetch(`${BASE_URL}/rates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rate),
    }).then(r => handleResponse<any>(r));
  },

  updateRate: (id: number, rate: any): Promise<any> => {
    return fetch(`${BASE_URL}/rates/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rate),
    }).then(r => handleResponse<any>(r));
  },

  deleteRate: (id: number): Promise<{ message: string }> => {
    return fetch(`${BASE_URL}/rates/${id}`, { method: 'DELETE' }).then(r => handleResponse<{ message: string }>(r));
  },

  previewRateImpact: (departmentId: number, shiftId: number, effectiveFrom: string): Promise<{ unlocked_records_impacted: number; warning_message: string }> => {
    return fetch(`${BASE_URL}/rates/impact-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ department_id: departmentId, shift_id: shiftId, effective_from: effectiveFrom }),
    }).then(r => handleResponse<{ unlocked_records_impacted: number; warning_message: string }>(r));
  },

  // Roster: one endpoint decides who is on which shift and who is present/absent
  getRoster: (targetDate: string, shiftCode: string = 'ALL'): Promise<RosterResponse> => {
    const params = new URLSearchParams({ target_date: targetDate, shift_code: shiftCode });
    return fetch(`${BASE_URL}/roster?${params.toString()}`).then(r => handleResponse<RosterResponse>(r));
  },

  // Shifts
  getShifts: (): Promise<Shift[]> => {
    return fetch(`${BASE_URL}/shifts`).then(r => handleResponse<Shift[]>(r));
  },

  createShift: (shift: Partial<Shift>): Promise<Shift> => {
    return fetch(`${BASE_URL}/shifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(shift),
    }).then(r => handleResponse<Shift>(r));
  },

  getShiftAssignments: (targetDate?: string): Promise<ShiftAssignment[]> => {
    const params = targetDate ? `?target_date=${targetDate}` : '';
    return fetch(`${BASE_URL}/shifts/assignments${params}`).then(r => handleResponse<ShiftAssignment[]>(r));
  },

  assignShift: (employeeId: number, shiftId: number, startDate: string, endDate?: string): Promise<{ message: string; assignment_id: number }> => {
    const params = new URLSearchParams({
      employee_id: employeeId.toString(),
      shift_id: shiftId.toString(),
      start_date: startDate
    });
    if (endDate) params.append('end_date', endDate);
    return fetch(`${BASE_URL}/shifts/assignments?${params.toString()}`, { method: 'POST' }).then(r => handleResponse<{ message: string; assignment_id: number }>(r));
  },

  // Daily Work Register
  getDailyWorkSummaries: (targetDate?: string, deptId?: number, status?: string): Promise<DailyWorkSummary[]> => {
    const params = new URLSearchParams();
    if (targetDate) params.append('target_date', targetDate);
    if (deptId) params.append('department_id', deptId.toString());
    if (status) params.append('approval_status', status);
    return fetch(`${BASE_URL}/work/summaries?${params.toString()}`).then(r => handleResponse<DailyWorkSummary[]>(r));
  },

  getWorkSessions: (targetDate?: string, employeeId?: number): Promise<WorkSession[]> => {
    const params = new URLSearchParams();
    if (targetDate) params.append('target_date', targetDate);
    if (employeeId) params.append('employee_id', employeeId.toString());
    return fetch(`${BASE_URL}/work/sessions?${params.toString()}`).then(r => handleResponse<WorkSession[]>(r));
  },

  createMultiSession: (data: {
    employee_id: number;
    work_date: string;
    assigned_shift_code?: string;
    sessions: Array<{
      session_type: string;
      start_time: string;
      end_time: string;
      break_duration_minutes: number;
      remarks?: string;
    }>;
  }): Promise<any> => {
    return fetch(`${BASE_URL}/work/multi-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then(r => handleResponse<any>(r));
  },

  updateWorkSession: (id: number, data: Partial<WorkSession>): Promise<any> => {
    const params = new URLSearchParams();
    if (data.session_type) params.append('session_type', data.session_type);
    if (data.start_time) params.append('start_time', data.start_time);
    if (data.end_time) params.append('end_time', data.end_time);
    if (data.break_duration_minutes !== undefined) params.append('break_duration_minutes', data.break_duration_minutes.toString());
    if (data.remarks) params.append('remarks', data.remarks);
    return fetch(`${BASE_URL}/work/sessions/${id}?${params.toString()}`, { method: 'PUT' }).then(r => handleResponse<any>(r));
  },

  // Attendance
  getAttendance: (targetDate?: string, deptId?: number, status?: string): Promise<AttendanceRecord[]> => {
    const params = new URLSearchParams();
    if (targetDate) params.append('target_date', targetDate);
    if (deptId) params.append('department_id', deptId.toString());
    if (status) params.append('status', status);
    return fetch(`${BASE_URL}/attendance?${params.toString()}`).then(r => handleResponse<AttendanceRecord[]>(r));
  },

  markAttendance: (payload: {
    employee_id: number;
    date: string;
    status: string;
    check_in_time?: string;
    check_out_time?: string;
    total_hours: number;
    shift_code: string;
    remarks?: string;
  }): Promise<any> => {
    return fetch(`${BASE_URL}/attendance/mark`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(r => handleResponse<any>(r));
  },

  // Leave Management
  getLeaveTypes: (): Promise<LeaveType[]> => {
    return fetch(`${BASE_URL}/leave/types`).then(r => handleResponse<LeaveType[]>(r));
  },

  getLeaveApplications: (status?: string): Promise<LeaveApplication[]> => {
    const params = status ? `?status=${status}` : '';
    return fetch(`${BASE_URL}/leave/applications${params}`).then(r => handleResponse<LeaveApplication[]>(r));
  },

  applyLeave: (payload: {
    employee_id: number;
    leave_type_id: number;
    start_date: string;
    end_date: string;
    total_days: number;
    reason?: string;
  }): Promise<LeaveApplication> => {
    return fetch(`${BASE_URL}/leave/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(r => handleResponse<LeaveApplication>(r));
  },

  actionLeave: (id: number, action: 'APPROVE' | 'REJECT'): Promise<any> => {
    return fetch(`${BASE_URL}/leave/applications/${id}/action?action=${action}`, { method: 'POST' }).then(r => handleResponse<any>(r));
  },

  // Payroll
  getPayrollRuns: (): Promise<PayrollRun[]> => {
    return fetch(`${BASE_URL}/payroll/runs`).then(r => handleResponse<PayrollRun[]>(r));
  },

  generatePayrollRun: (monthYear: string): Promise<PayrollRun> => {
    return fetch(`${BASE_URL}/payroll/runs/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ month_year: monthYear })
    }).then(r => handleResponse<PayrollRun>(r));
  },

  approvePayrollRun: (id: number): Promise<any> => {
    return fetch(`${BASE_URL}/payroll/runs/${id}/approve`, { method: 'POST' }).then(r => handleResponse<any>(r));
  },

  getPayslipPdfUrl: (itemId: number) => `${BASE_URL}/payroll/payslip/${itemId}/pdf`,

  // Loans & Advances
  getAdvances: (): Promise<LoanAdvance[]> => {
    return fetch(`${BASE_URL}/advances`).then(r => handleResponse<LoanAdvance[]>(r));
  },

  issueAdvance: (payload: {
    employee_id: number;
    amount_issued: number;
    issued_date?: string;
    monthly_deduction: number;
    purpose: string;
  }): Promise<LoanAdvance> => {
    return fetch(`${BASE_URL}/advances`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(r => handleResponse<LoanAdvance>(r));
  },

  // Bonuses
  getBonusSchemes: (): Promise<BonusScheme[]> => {
    return fetch(`${BASE_URL}/bonuses/schemes`).then(r => handleResponse<BonusScheme[]>(r));
  },

  getBonusRecords: (month?: string): Promise<BonusRecord[]> => {
    const params = month ? `?payout_month=${month}` : '';
    return fetch(`${BASE_URL}/bonuses${params}`).then(r => handleResponse<BonusRecord[]>(r));
  },

  grantBonus: (payload: {
    employee_id: number;
    bonus_name: string;
    amount: number;
    payout_month: string;
  }): Promise<BonusRecord> => {
    return fetch(`${BASE_URL}/bonuses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(r => handleResponse<BonusRecord>(r));
  },

  // Excel Integration
  getExcelTemplateUrl: () => `${BASE_URL}/excel/template/work-register`,
  getAttendanceTemplateUrl: (startDate?: string, numDays: number = 7) => {
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    params.append('days', numDays.toString());
    params.append('date_format', 'DD/MM/YY');
    return `${BASE_URL}/hours-sheet/template?${params.toString()}`;
  },
  getWorkRegisterExportUrl: (dateStr?: string) => `${BASE_URL}/excel/export/work-register${dateStr ? `?target_date=${dateStr}` : ''}`,

  autoRegisterMissingWorkers: async (workers: any[], defaultWage: number = 750): Promise<any> => {
    const res = await fetch(`${BASE_URL}/hours-sheet/auto-register-missing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workers, default_wage: defaultWage }),
    });
    return handleResponse<any>(res);
  },

  uploadExcelFile: async (file: File): Promise<ImportBatch> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${BASE_URL}/excel/upload`, {
      method: 'POST',
      body: formData,
    });
    return handleResponse<ImportBatch>(res);
  },

  getImportBatch: (batchId: number): Promise<ImportBatch> => {
    return fetch(`${BASE_URL}/excel/batches/${batchId}`).then(r => handleResponse<ImportBatch>(r));
  },

  commitImportBatch: (batchId: number): Promise<{ message: string; inserted_sessions: number; recalculated_days: number }> => {
    return fetch(`${BASE_URL}/excel/batches/${batchId}/commit`, { method: 'POST' }).then(r => handleResponse<{ message: string; inserted_sessions: number; recalculated_days: number }>(r));
  },

  // Reports
  getHeadcountReport: (): Promise<any> => fetch(`${BASE_URL}/reports/headcount`).then(r => handleResponse<any>(r)),
  getAttendanceReport: (startDate?: string, endDate?: string): Promise<any> => {
    const params = new URLSearchParams();
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    return fetch(`${BASE_URL}/reports/attendance-summary?${params.toString()}`).then(r => handleResponse<any>(r));
  },
  getWorkHoursReport: (): Promise<any> => fetch(`${BASE_URL}/reports/work-hours-summary`).then(r => handleResponse<any>(r))
};
