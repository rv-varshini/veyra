import React, { useState, useEffect } from 'react';
import {
  Users, UserCheck, UserX, Clock, AlertTriangle, Layers,
  TrendingUp, CheckCircle2, Calendar, Filter, ArrowUpRight, Moon, Sun,
  Download, Upload, RefreshCw, Building2, Flame, ShieldCheck, Check,
  ArrowRight, DollarSign, FileSpreadsheet, Activity, ChevronRight,
  Sparkles, CheckCircle, Search
} from 'lucide-react';
import { api } from '../../services/api';
import { DashboardStats, Department, Shift, Employee, AttendanceRecord } from '../../types';

export const DashboardPage: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedDept, setSelectedDept] = useState<number | undefined>(undefined);
  const [selectedShift, setSelectedShift] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL'); // ALL, PRESENT, NOT_MARKED, ABSENT

  // Quick Attendance Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [templateDays, setTemplateDays] = useState<number>(7);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [statsRes, deptsRes, shiftsRes, empRes, attRes] = await Promise.all([
        api.getDashboardStats(selectedDate, selectedDept, selectedShift || undefined),
        api.getDepartments(),
        api.getShifts(),
        api.getEmployees(),
        api.getAttendance(selectedDate, selectedDept, undefined)
      ]);
      setStats(statsRes);
      setDepartments(deptsRes);
      setShifts(shiftsRes);
      setEmployees(empRes);
      setAttendanceRecords(attRes);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDate, selectedDept, selectedShift]);

  // Handle preset date buttons
  const setPresetToday = () => setSelectedDate(new Date().toISOString().split('T')[0]);
  const setPresetYesterday = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    setSelectedDate(d.toISOString().split('T')[0]);
  };

  // Quick Mark a worker directly from the Dashboard
  const handleQuickMarkPresent = async (empId: number, shiftCode: string = 'M') => {
    try {
      await api.markAttendance({
        employee_id: empId,
        date: selectedDate,
        status: 'PRESENT',
        total_hours: 12.0,
        shift_code: shiftCode,
        remarks: 'Quick marked Present from Dashboard'
      });
      await loadData();
    } catch (err: any) {
      alert(`Error marking attendance: ${err.message}`);
    }
  };

  // Quick Upload & Sync from Dashboard Modal
  const handleQuickUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;
    try {
      setUploading(true);
      setUploadError(null);
      setUploadMessage(null);

      // 1. Preview file & detect missing workers
      const form = new FormData();
      form.append('file', uploadFile);
      const previewRes = await fetch('/api/v1/hours-sheet/preview', { method: 'POST', body: form });
      if (!previewRes.ok) {
        const err = await previewRes.json();
        throw new Error(err.detail || 'Failed to read spreadsheet');
      }
      const previewData = await previewRes.json();

      // 2. Auto-register any missing workers automatically
      if (previewData.reconciliation?.unmatched?.length > 0) {
        await api.autoRegisterMissingWorkers(previewData.reconciliation.unmatched, 750);
      }

      // 3. Sync to live attendance & dashboard with 12.0 standard hours
      const syncForm = new FormData();
      syncForm.append('file', uploadFile);
      syncForm.append('day_from', '1');
      syncForm.append('day_to', String(previewData.day_count));
      syncForm.append('start_date', selectedDate);
      syncForm.append('standard_hours', '12.0');

      const syncRes = await fetch('/api/v1/hours-sheet/sync-attendance', { method: 'POST', body: syncForm });
      if (!syncRes.ok) {
        const err = await syncRes.json();
        throw new Error(err.detail || 'Failed to sync attendance');
      }
      const syncData = await syncRes.json();

      setUploadMessage(`Successfully imported & synced attendance for ${syncData.synced_employees} workers!`);
      setTimeout(() => {
        setShowImportModal(false);
        setUploadFile(null);
        setUploadMessage(null);
        loadData();
      }, 1200);
    } catch (err: any) {
      setUploadError(err.message || 'Import failed');
    } finally {
      setUploading(false);
    }
  };

  // Map existing punches
  const attMap = new Map<number, AttendanceRecord>();
  attendanceRecords.forEach(r => attMap.set(r.employee_id, r));

  const deptMap = new Map<number, string>();
  departments.forEach(d => deptMap.set(d.id, d.name));

  // Build full workforce roster for selected shift date
  const selectedDeptObj = departments.find(d => d.id === selectedDept);
  const fullRoster = employees
    .filter(emp => !selectedDept || emp.department_id === selectedDept)
    .map(emp => {
      if (attMap.has(emp.id)) {
        return attMap.get(emp.id)!;
      }
      return {
        id: -emp.id,
        employee_id: emp.id,
        employee_code: emp.employee_code || emp.employee_id || String(emp.id),
        employee_name: emp.name || `${emp.first_name || ''} ${emp.last_name || ''}`.trim(),
        department_name: emp.department_name || (emp.department_id ? deptMap.get(emp.department_id) : 'Spinning'),
        date: selectedDate,
        status: 'NOT_MARKED',
        check_in_time: undefined,
        check_out_time: undefined,
        total_hours: 0,
        regular_hours: 0,
        extra_hours: 0,
        ot_hours: 0,
        shift_code: 'M',
        remarks: 'Pending manual entry'
      } as AttendanceRecord;
    });

  // Dynamic wage calculations from active master records
  const avgWage = employees.length > 0
    ? employees.reduce((sum, e) => sum + (e.basic_salary_or_daily_wage || 750), 0) / employees.length
    : 750;

  const presentCount = fullRoster.filter(r => r.status === 'PRESENT').length;
  const absentCount = fullRoster.filter(r => r.status === 'ABSENT').length;
  const leaveCount = fullRoster.filter(r => r.status === 'LEAVE').length;
  const pendingCount = fullRoster.filter(r => r.status === 'NOT_MARKED').length;
  const totalEmployees = employees.length || 1;
  const turnoutPercent = Math.round((presentCount / totalEmployees) * 100);

  // Filtered workers for the roll call table
  const filteredRollCall = fullRoster.filter(rec => {
    const q = searchTerm.toLowerCase();
    const nameMatch = (rec.employee_name || '').toLowerCase().includes(q);
    const codeMatch = (rec.employee_code || '').toLowerCase().includes(q);
    const shiftMatch = !selectedShift || rec.shift_code === selectedShift;
    const statusMatch =
      statusFilter === 'ALL' ||
      (statusFilter === 'PRESENT' && rec.status === 'PRESENT') ||
      (statusFilter === 'NOT_MARKED' && rec.status === 'NOT_MARKED') ||
      (statusFilter === 'ABSENT' && (rec.status === 'ABSENT' || rec.status === 'LEAVE'));

    return (nameMatch || codeMatch) && shiftMatch && statusMatch;
  });

  const estimatedShiftWage = presentCount * avgWage;

  return (
    <div className="space-y-6">
      {/* Executive Command Header */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-xl border border-slate-800 relative overflow-hidden">
        {/* Subtle background ambient lighting */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-72 h-72 bg-emerald-600/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-blue-500/20 text-blue-400 font-mono text-[11px] font-bold uppercase tracking-wider border border-blue-500/30">
                Unit 1 &bull; MILL-SPN-01
              </span>
              <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 font-medium text-[11px] border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Production Shift Active
              </span>
              <span className="text-slate-400 text-xs hidden sm:inline">&bull; 28,800 Spindles Capacity</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-wide text-white mt-1.5">
              Mill Operations Command Center
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              MillCore Spinning Mills Pvt Ltd &bull; Manual Shift Roster, Production Telemetry & Daily Wage Accruals
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Quick Action: Download Template */}
            <a
              href={`/api/v1/hours-sheet/template?days=${templateDays}&date_format=DD/M/YY&start_date=${selectedDate}`}
              download={`MillCore_Attendance_Template_${selectedDate}.xlsx`}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              title="Download clean Excel template with worker IDs, names, and 16/5/26 date columns (blank cells, no wage columns)"
            >
              <Download className="w-3.5 h-3.5 text-blue-400" />
              <span>Download Template (16/5/26)</span>
            </a>

            {/* Quick Action: Quick Import Attendance */}
            <button
              onClick={() => setShowImportModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold shadow-md shadow-blue-600/30 transition-all cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Quick Attendance Import</span>
            </button>

            {/* Refresh */}
            <button
              onClick={loadData}
              title="Refresh Live Telemetry"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Operational Filter Strip */}
        <div className="mt-5 pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-400 font-medium">Shift Date:</span>
            <button
              onClick={setPresetToday}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                selectedDate === new Date().toISOString().split('T')[0]
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Today
            </button>
            <button
              onClick={setPresetYesterday}
              className="px-2.5 py-1 bg-slate-800 text-slate-300 hover:bg-slate-700 rounded-md text-xs font-semibold transition-colors"
            >
              Yesterday
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1 bg-slate-800 border border-slate-700 text-slate-200 rounded-md text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedDept || ''}
              onChange={(e) => setSelectedDept(e.target.value ? Number(e.target.value) : undefined)}
              className="px-2.5 py-1 bg-slate-800 border border-slate-700 text-slate-200 rounded-md text-xs focus:outline-none"
            >
              <option value="">All Departments ({departments.length})</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>

            <select
              value={selectedShift}
              onChange={(e) => setSelectedShift(e.target.value)}
              className="px-2.5 py-1 bg-slate-800 border border-slate-700 text-slate-200 rounded-md text-xs focus:outline-none"
            >
              <option value="">All Shifts</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.shift_code}>{s.name} ({s.shift_code})</option>
              ))}
            </select>

            <span className="text-[11px] text-slate-400 hidden lg:inline pl-2 border-l border-slate-700">
              Active Shift: <b>Morning (08:00 - 20:00 &bull; 12h)</b>
            </span>
          </div>
        </div>
      </div>

      {/* Primary Industrial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Active Floor Workforce */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Floor Workforce</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">{presentCount}</span>
            <span className="text-xs text-slate-500 font-medium">/ {totalEmployees} Active</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2.5 overflow-hidden">
            <div className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500" style={{ width: `${turnoutPercent}%` }} />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>Turnout: <b className="text-slate-800">{turnoutPercent}%</b></span>
            <span>Absent: <b className="text-rose-600">{absentCount}</b></span>
            <span>Pending: <b className="text-amber-600">{pendingCount}</b></span>
          </div>
        </div>

        {/* KPI 2: Shift Operating Hours */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Shift Operating Hours</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">{stats?.total_working_hours_today || (presentCount * 12)}</span>
            <span className="text-xs text-slate-500 font-medium">man-hours</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2.5 overflow-hidden">
            <div className="bg-blue-600 h-1.5 rounded-full" style={{ width: '100%' }} />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>Regular: <b className="text-slate-800">{presentCount * 12}h</b></span>
            <span>OT (above 12h): <b className="text-purple-600">{stats?.overtime_hours_today || 0}h</b></span>
          </div>
        </div>

        {/* KPI 3: Estimated Daily Wage Liability */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Shift Labor Cost</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900 font-mono">
              ₹{estimatedShiftWage.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </span>
            <span className="text-[11px] text-slate-500">est.</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2.5 overflow-hidden">
            <div className="bg-amber-500 h-1.5 rounded-full" style={{ width: `${Math.min(100, Math.max(10, turnoutPercent))}%` }} />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>Avg Daily: <b>₹{Math.round(avgWage)}</b></span>
            <span className="text-emerald-600 font-semibold">Master Synchronized</span>
          </div>
        </div>

        {/* KPI 4: Plant Spindle Allocations */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs hover:border-slate-300 transition-all">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
            <span>Active Spindles</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-900">28,800</span>
            <span className="text-xs text-emerald-600 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded">
              Frames Online
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2.5 overflow-hidden">
            <div className="bg-purple-600 h-1.5 rounded-full" style={{ width: '100%' }} />
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>{departments.length} Mill Sections</span>
            <span className="text-emerald-600 font-medium">Standard 12h Cycle</span>
          </div>
        </div>
      </div>

      {/* Department Staffing Grid */}
      <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Mill Department Staffing & Allocation Matrix</h3>
            <p className="text-[11px] text-slate-500">Operator presence across spinning sections for shift {selectedDate}</p>
          </div>
          <span className="text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full">
            {departments.length} Production Sections
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {departments.map((dept) => {
            const deptWorkers = fullRoster.filter(r => r.department_name?.toLowerCase() === dept.name.toLowerCase());
            const deptPresent = deptWorkers.filter(r => r.status === 'PRESENT').length;
            const pct = deptWorkers.length > 0 ? Math.round((deptPresent / deptWorkers.length) * 100) : 100;

            return (
              <div
                key={dept.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 transition-all space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-slate-400">{dept.code}</span>
                  <span className={`w-2 h-2 rounded-full ${deptPresent > 0 ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800 leading-tight truncate">{dept.name}</div>
                  <div className="text-lg font-black text-slate-900 mt-1">
                    {deptPresent} <span className="text-xs font-normal text-slate-500">/ {deptWorkers.length}</span>
                  </div>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-1 overflow-hidden">
                  <div className="bg-blue-600 h-1 rounded-full" style={{ width: `${pct}%` }} />
                </div>
                <div className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded w-max">
                  {deptPresent === deptWorkers.length && deptWorkers.length > 0 ? 'Fully Staffed' : `${pct}% Turnout`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Shift Roll Call & Attendance Register */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Shift Attendance Roll Call & Hours</h3>
            <p className="text-[11px] text-slate-500">Live roster for {selectedDate} &bull; Track present, pending, and unrecorded workers</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Quick Status Filter Pills */}
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
              <button
                onClick={() => setStatusFilter('ALL')}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all ${
                  statusFilter === 'ALL' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({fullRoster.length})
              </button>
              <button
                onClick={() => setStatusFilter('PRESENT')}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all ${
                  statusFilter === 'PRESENT' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Present ({presentCount})
              </button>
              <button
                onClick={() => setStatusFilter('NOT_MARKED')}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all ${
                  statusFilter === 'NOT_MARKED' ? 'bg-white text-amber-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pending ({pendingCount})
              </button>
              <button
                onClick={() => setStatusFilter('ABSENT')}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all ${
                  statusFilter === 'ABSENT' ? 'bg-white text-rose-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Absent ({absentCount + leaveCount})
              </button>
            </div>

            <div className="relative">
              <input
                type="text"
                placeholder="Search worker by name or ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-7 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500 w-52"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5 pointer-events-none" />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/70 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="px-6 py-3">Worker ID & Name</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Shift</th>
                <th className="px-4 py-3">Logged Hours</th>
                <th className="px-4 py-3">Overtime (OT)</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-6 py-3 text-right">Quick Roll Call Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRollCall.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                    No workers found matching the filters for {selectedDate}.
                  </td>
                </tr>
              ) : (
                filteredRollCall.map((rec) => (
                  <tr key={`${rec.employee_id}-${rec.id}`} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-3 font-medium text-slate-900">
                      <div className="font-bold text-slate-900">{rec.employee_name || 'Worker'}</div>
                      <div className="text-[10px] text-blue-600 font-mono font-semibold">{rec.employee_code || rec.employee_id}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {rec.department_name || 'Spinning'}
                    </td>
                    <td className="px-4 py-3 font-mono font-medium text-slate-700">
                      {rec.shift_code === 'N' ? '🌙 Night (12h)' : rec.shift_code === '24H' ? '⚡ 24h Shift' : '☀️ Morning (12h)'}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-800">
                      {rec.status === 'NOT_MARKED' ? (
                        <span className="text-slate-400 font-normal italic">—</span>
                      ) : (
                        `${rec.total_hours || 0} hrs`
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-purple-700">
                      {rec.extra_hours > 0 ? `+${rec.extra_hours} hrs` : '0 hrs'}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        rec.status === 'PRESENT'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : rec.status === 'NOT_MARKED'
                          ? 'bg-amber-50 text-amber-800 border border-amber-300 font-bold'
                          : rec.status === 'LEAVE'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {rec.status === 'NOT_MARKED' ? 'PENDING ENTRY' : rec.status}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-right">
                      {rec.status === 'NOT_MARKED' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleQuickMarkPresent(rec.employee_id, 'M')}
                            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                            title="Mark 12h Morning Shift"
                          >
                            + 12h (M)
                          </button>
                          <button
                            onClick={() => handleQuickMarkPresent(rec.employee_id, 'N')}
                            className="px-2.5 py-1 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                            title="Mark 12h Night Shift"
                          >
                            + 12h (N)
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 italic">Logged</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Attendance Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">Quick Attendance Import & Sync</h3>
              </div>
              <button
                onClick={() => setShowImportModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleQuickUpload} className="p-6 space-y-5">
              {/* Step 1: Download Template */}
              <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-blue-900 font-bold text-xs">
                    <Download className="w-4 h-4 text-blue-600" />
                    <span>Step 1: Download Template (Pre-filled Workers)</span>
                  </div>
                  <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-mono font-bold">
                    16/5/26 Format
                  </span>
                </div>
                <p className="text-[11px] text-blue-800/80">
                  Exports all active mill worker IDs and names with date column headers formatted as <b>16/5/26</b>, 17/5/26... (blank hours cells, no wage columns).
                </p>
                <div className="flex items-center gap-3">
                  <a
                    href={`/api/v1/hours-sheet/template?days=${templateDays}&date_format=DD/M/YY&start_date=${selectedDate}`}
                    download={`MillCore_Attendance_Template_${selectedDate}.xlsx`}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Blank .XLSX Template</span>
                  </a>
                </div>
              </div>

              {/* Step 2: Upload Filled File */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-slate-800 font-bold text-xs">
                  <Upload className="w-4 h-4 text-emerald-600" />
                  <span>Step 2: Upload Filled Attendance Spreadsheet</span>
                </div>
                <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-xl cursor-pointer bg-slate-50/50 hover:bg-blue-50/30 transition-all">
                  <FileSpreadsheet className="w-6 h-6 text-slate-400 mb-1" />
                  <span className="text-xs font-semibold text-slate-700">
                    {uploadFile ? uploadFile.name : 'Choose or drop .xlsx / .csv file'}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5">Supports Book2.xlsx, SEP_16-31, or downloaded template</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              {uploadError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs">
                  {uploadError}
                </div>
              )}

              {uploadMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-xs font-semibold flex items-center gap-2">
                  <Check className="w-4 h-4" />
                  <span>{uploadMessage}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!uploadFile || uploading}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-xs"
                >
                  {uploading ? (
                    <span>Syncing Attendance...</span>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Import & Update Live System</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
