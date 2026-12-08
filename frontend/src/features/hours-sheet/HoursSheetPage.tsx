import React, { useState, useEffect } from 'react';
import {
  Calculator, Upload, Download, AlertTriangle, FileSpreadsheet,
  RefreshCw, CheckCircle2, UserPlus, Calendar, TrendingUp, ArrowRight, Check
} from 'lucide-react';
import { api } from '../../services/api';
import { Department, Shift } from '../../types';

const BASE_URL = '/api/v1/hours-sheet';

interface PeriodInfo {
  detected: boolean;
  period_name?: string;
  month?: number;
  month_name?: string;
  start_day?: number;
  end_day?: number;
  year?: number;
  start_date?: string;
  end_date?: string;
  day_count?: number;
}

interface MatchedEmployee {
  emp_id: string;
  name: string;
  db_id: number;
  db_code: string;
  db_name: string;
  matched_by: 'ID' | 'NAME';
  daily_wage: number;
  excel_row: number;
}

interface UnmatchedEmployee {
  emp_id: string;
  name: string;
  excel_row: number;
  wage: number | null;
}

interface ReconciliationInfo {
  matched: MatchedEmployee[];
  unmatched: UnmatchedEmployee[];
  total_matched: number;
  total_unmatched: number;
}

interface PreviewInfo {
  employees: number;
  day_count: number;
  day_labels: string[];
  has_wage_column: boolean;
  warnings: string[];
  period_info?: PeriodInfo;
  reconciliation?: ReconciliationInfo;
}

async function readError(res: Response): Promise<string> {
  try {
    const err = await res.json();
    return err.detail || err.message || JSON.stringify(err);
  } catch {
    return res.statusText || 'Request failed';
  }
}

export const HoursSheetPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [info, setInfo] = useState<PreviewInfo | null>(null);
  const [error, setError] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [syncSuccess, setSyncSuccess] = useState<string | null>(null);

  // Settings
  const [dayFrom, setDayFrom] = useState<number>(1);
  const [dayTo, setDayTo] = useState<number>(1);
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [standardHours, setStandardHours] = useState<number>(12);
  const [otMultiplier, setOtMultiplier] = useState<number>(1);
  const [defaultWage, setDefaultWage] = useState<string>('');
  const [useMasterWages, setUseMasterWages] = useState<boolean>(true);

  // Template generation
  const [templateStartDate, setTemplateStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [templateDays, setTemplateDays] = useState<number>(7);

  // Quick Add Employee Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [addForm, setAddForm] = useState({
    employee_id: '',
    name: '',
    department_id: undefined as number | undefined,
    default_shift_id: undefined as number | undefined,
    basic_salary_or_daily_wage: 750,
    mobile: ''
  });

  useEffect(() => {
    Promise.all([api.getDepartments(), api.getShifts()])
      .then(([depts, shs]) => {
        setDepartments(depts);
        setShifts(shs);
        if (depts.length > 0) setAddForm(prev => ({ ...prev, department_id: depts[0].id }));
        if (shs.length > 0) setAddForm(prev => ({ ...prev, default_shift_id: shs[0].id }));
      })
      .catch(console.error);
  }, []);

  const handleAutoRegisterAll = async () => {
    if (!info?.reconciliation?.unmatched?.length) return;
    try {
      setBusy(true);
      const res = await api.autoRegisterMissingWorkers(
        info.reconciliation.unmatched,
        defaultWage ? Number(defaultWage) : 750
      );
      alert(`Successfully registered ${res.created_count} workers in the employee database!`);
      if (file) {
        await handleFile(file);
      }
    } catch (err: any) {
      alert(`Failed to auto-register workers: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleFile = async (f: File | null) => {
    setFile(f);
    setInfo(null);
    setError('');
    setSyncSuccess(null);
    if (!f) return;
    try {
      setBusy(true);
      const form = new FormData();
      form.append('file', f);
      const res = await fetch(`${BASE_URL}/preview`, { method: 'POST', body: form });
      if (!res.ok) throw new Error(await readError(res));
      const data: PreviewInfo = await res.json();
      setInfo(data);
      setDayFrom(1);
      setDayTo(data.day_count);

      // Auto-set start date if period pattern detected in filename (e.g. SEP_16-31)
      if (data.period_info?.detected && data.period_info.start_date) {
        setStartDate(data.period_info.start_date);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const openQuickAddModal = (u: UnmatchedEmployee) => {
    setAddForm({
      employee_id: u.emp_id || `EMP-${Date.now().toString().slice(-4)}`,
      name: u.name,
      department_id: departments[0]?.id,
      default_shift_id: shifts[0]?.id,
      basic_salary_or_daily_wage: u.wage || (defaultWage ? Number(defaultWage) : 750),
      mobile: ''
    });
    setShowAddModal(true);
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      await api.createEmployee({
        employee_id: addForm.employee_id.trim().toUpperCase(),
        name: addForm.name.trim(),
        department_id: addForm.department_id,
        default_shift_id: addForm.default_shift_id,
        shift_id: addForm.default_shift_id,
        basic_salary_or_daily_wage: addForm.basic_salary_or_daily_wage,
        mobile: addForm.mobile.trim() || undefined,
        employment_type: 'PERMANENT',
        status: 'ACTIVE'
      });
      setShowAddModal(false);
      // Re-trigger preview to update matched status immediately!
      if (file) {
        await handleFile(file);
      }
    } catch (err: any) {
      alert(`Failed to add employee: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async () => {
    if (!file || !info) return;
    try {
      setBusy(true);
      setError('');
      const form = new FormData();
      form.append('file', file);
      form.append('day_from', String(dayFrom));
      form.append('day_to', String(dayTo));
      form.append('standard_hours', String(standardHours));
      form.append('ot_multiplier', String(otMultiplier));
      form.append('use_master_wages', String(useMasterWages));
      if (defaultWage.trim() !== '') form.append('default_daily_wage', defaultWage.trim());

      const res = await fetch(`${BASE_URL}/process`, { method: 'POST', body: form });
      if (!res.ok) throw new Error(await readError(res));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name.replace(/\.[^/.]+$/, "") + '_Salary_Summary.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSyncAttendance = async () => {
    if (!file || !info) return;
    try {
      setBusy(true);
      setError('');
      setSyncSuccess(null);
      const form = new FormData();
      form.append('file', file);
      form.append('day_from', String(dayFrom));
      form.append('day_to', String(dayTo));
      form.append('start_date', startDate);
      form.append('standard_hours', String(standardHours));

      const res = await fetch(`${BASE_URL}/sync-attendance`, { method: 'POST', body: form });
      if (!res.ok) throw new Error(await readError(res));
      const data = await res.json();
      setSyncSuccess(
        `Successfully synced attendance for ${data.synced_employees} workers across ${data.synced_dates} days (${data.total_records} records). Operational Dashboard for ${data.start_date} to ${data.end_date} is now fully updated!`
      );
    } catch (err: any) {
      setError(`Sync failed: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const selectedDays = info ? Math.max(0, dayTo - dayFrom + 1) : 0;
  const inputCls =
    'w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500';
  const labelCls = 'block text-[11px] font-semibold text-slate-600 uppercase mb-1';

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Pre-filled Template Download Card */}
      <div className="bg-gradient-to-r from-blue-900 to-indigo-950 text-white rounded-xl shadow-md p-5 flex flex-wrap items-center justify-between gap-4 border border-blue-800">
        <div>
          <div className="flex items-center gap-2">
            <Download className="w-5 h-5 text-emerald-400" />
            <h3 className="text-sm font-bold tracking-wide">Download Pre-Filled Attendance Template</h3>
          </div>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            Pre-populates all active mill workers (Emp ID & Name) with top date columns formatted as <b>22/10/26</b>, 23/10/26...
            Simply enter hours worked, save, and upload below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div>
            <label className="block text-[10px] text-slate-300 font-semibold mb-0.5">Start Date</label>
            <input
              type="date"
              value={templateStartDate}
              onChange={(e) => setTemplateStartDate(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-800 text-white border border-slate-700 rounded-lg text-xs focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-300 font-semibold mb-0.5">Days</label>
            <input
              type="number"
              min={1}
              max={31}
              value={templateDays}
              onChange={(e) => setTemplateDays(Number(e.target.value))}
              className="w-16 px-2.5 py-1.5 bg-slate-800 text-white border border-slate-700 rounded-lg text-xs focus:outline-none"
            />
          </div>
          <a
            href={api.getAttendanceTemplateUrl(templateStartDate, templateDays)}
            download={`MillCore_Attendance_Template_${templateStartDate}.xlsx`}
            className="mt-4 flex items-center gap-1.5 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download .XLSX</span>
          </a>
        </div>
      </div>

      {/* Step 1: upload */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-800">1. Upload Hours Sheet (e.g. SEP_16-31.xlsx)</h3>
          </div>
          <span className="text-xs bg-blue-50 text-blue-700 font-medium px-2 py-0.5 rounded-full border border-blue-200">
            One-Click Reconciliation
          </span>
        </div>
        <p className="text-xs text-slate-500">
          Upload any worker hours sheet with <b>Emp ID</b>, <b>Name</b>, and day columns (d1, d2 or calendar dates).
          Names and IDs are automatically verified against the single employee master database.
        </p>

        <label className="flex items-center gap-2 px-4 py-3 border-2 border-dashed border-slate-300 rounded-lg cursor-pointer hover:border-blue-400 hover:bg-blue-50/40 text-xs text-slate-600">
          <Upload className="w-4 h-4 text-blue-600" />
          <span>{file ? file.name : 'Choose an .xlsx, .xls or .csv file'}</span>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0] || null)}
          />
        </label>

        {/* Period Detection Banner */}
        {info?.period_info?.detected && (
          <div className="bg-blue-50/80 border border-blue-200 rounded-lg p-3 text-xs text-blue-900 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <div>
                <span className="font-bold">Detected Salary Period:</span>{' '}
                <span>
                  {info.period_info.month_name} {info.period_info.start_day} to {info.period_info.end_day}, {info.period_info.year}
                </span>
                <span className="text-blue-600 ml-2 font-mono text-[11px]">({info.period_info.period_name})</span>
              </div>
            </div>
            <span className="font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[11px]">
              {info.period_info.day_count} Days
            </span>
          </div>
        )}

        {/* Overview Stats */}
        {info && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              Found <b>{info.employees}</b> employee rows and <b>{info.day_count}</b> day columns
              ({info.day_labels[0]} to {info.day_labels[info.day_labels.length - 1]}).
              {info.has_wage_column && ' Daily wage column detected in sheet.'}
            </div>
            {info.reconciliation && (
              <div className="flex items-center gap-2 font-semibold">
                <span className="text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                  ✓ {info.reconciliation.total_matched} Matched
                </span>
                {info.reconciliation.total_unmatched > 0 && (
                  <span className="text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                    ⚠ {info.reconciliation.total_unmatched} Unregistered
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Unmatched Workers Alert & Quick-Add */}
        {info?.reconciliation && info.reconciliation.unmatched.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <span>Unregistered Workers Found in Sheet ({info.reconciliation.unmatched.length})</span>
              </div>
              <button
                type="button"
                onClick={handleAutoRegisterAll}
                disabled={busy}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs shadow-xs transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>✨ Auto-Register All ({info.reconciliation.unmatched.length}) in Master</span>
              </button>
            </div>
            <p className="text-xs text-amber-800">
              The workers below do not exist in the employee directory. Add their details to save them into the master database and link their attendance:
            </p>
            <div className="divide-y divide-amber-200/80 bg-white rounded-lg border border-amber-200 overflow-hidden">
              {info.reconciliation.unmatched.map((u, i) => (
                <div key={i} className="p-3 flex items-center justify-between text-xs hover:bg-amber-50/40">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-800">{u.emp_id || 'NO-ID'}</span>
                    <span className="text-slate-300">|</span>
                    <span className="font-medium text-slate-900">{u.name || 'Unnamed Worker'}</span>
                    <span className="text-slate-400 text-[11px]">(Row {u.excel_row})</span>
                    {u.wage && (
                      <span className="text-emerald-600 text-[11px] font-mono">₹{u.wage}/day</span>
                    )}
                  </div>
                  <button
                    onClick={() => openQuickAddModal(u)}
                    className="flex items-center gap-1.5 px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold text-xs shadow-xs transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ Add Employee Detail</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Matched Workers Summary Dropdown/Preview */}
        {info?.reconciliation && info.reconciliation.matched.length > 0 && (
          <details className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
            <summary className="font-semibold text-slate-700 cursor-pointer flex items-center justify-between">
              <span>View Matched Workers ({info.reconciliation.matched.length})</span>
              <span className="text-[11px] text-emerald-600 font-bold">All synced with single database</span>
            </summary>
            <div className="mt-2 divide-y divide-slate-100 max-h-40 overflow-y-auto">
              {info.reconciliation.matched.map((m, i) => (
                <div key={i} className="py-1.5 flex items-center justify-between text-[11px]">
                  <div>
                    <span className="font-mono font-bold text-blue-700">{m.db_code}</span>
                    <span className="mx-2 text-slate-300">|</span>
                    <span className="font-medium text-slate-800">{m.db_name}</span>
                    <span className="text-slate-400 ml-2">(matched by {m.matched_by})</span>
                  </div>
                  <span className="font-mono text-slate-600">₹{m.daily_wage}/day</span>
                </div>
              ))}
            </div>
          </details>
        )}

        {info && info.warnings.length > 0 && (
          <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-1">
            <div className="flex items-center gap-1 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" /> Warnings & Notices
            </div>
            {info.warnings.map((w, i) => (
              <div key={i}>{w}</div>
            ))}
          </div>
        )}
      </div>

      {/* Step 2: settings */}
      <div className={`bg-white rounded-xl border border-slate-200/80 shadow-sm p-6 space-y-4 ${info ? '' : 'opacity-50 pointer-events-none'}`}>
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-800">2. Choose Days, Dates & Pay Rules</h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div>
            <label className={labelCls}>
              From day {info && info.day_labels[dayFrom - 1] ? `(${info.day_labels[dayFrom - 1]})` : 'no.'}
            </label>
            <input type="number" min={1} max={info?.day_count || 1} value={dayFrom}
              onChange={(e) => setDayFrom(Number(e.target.value))} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>
              To day {info && info.day_labels[dayTo - 1] ? `(${info.day_labels[dayTo - 1]})` : 'no.'}
            </label>
            <input type="number" min={1} max={info?.day_count || 1} value={dayTo}
              onChange={(e) => setDayTo(Number(e.target.value))} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Start Work Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Standard hours</label>
            <input type="number" min={1} step="0.5" value={standardHours}
              onChange={(e) => setStandardHours(Number(e.target.value))} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>OT multiplier</label>
            <input type="number" min={0} step="0.25" value={otMultiplier}
              onChange={(e) => setOtMultiplier(Number(e.target.value))} className={inputCls} />
          </div>
        </div>
        <p className="text-[11px] text-slate-500">
          {info
            ? `Using ${selectedDays} of ${info.day_count} days: ${info.day_labels[dayFrom - 1] || `Day ${dayFrom}`} to ${info.day_labels[dayTo - 1] || `Day ${dayTo}`}. OT calculated above ${standardHours}h.`
            : 'Upload a file first.'}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          <div>
            <label className={labelCls}>Default daily wage (fallback)</label>
            <input type="number" min={0} placeholder="e.g. 750" value={defaultWage}
              onChange={(e) => setDefaultWage(e.target.value)} className={inputCls} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 mt-5">
            <input type="checkbox" checked={useMasterWages}
              onChange={(e) => setUseMasterWages(e.target.checked)} />
            Take wage from single Employee Master (matched by Emp ID or Name)
          </label>
        </div>
      </div>

      {error && (
        <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{error}</div>
      )}

      {syncSuccess && (
        <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{syncSuccess}</span>
          </div>
          <a
            href="/"
            className="flex items-center gap-1 font-bold text-blue-600 hover:text-blue-800 underline text-xs ml-4"
          >
            <span>Open Dashboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* Step 3: action buttons */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={handleDownload}
          disabled={!info || busy || selectedDays < 1}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
        >
          {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          <span>Download Summary Excel (.xlsx)</span>
        </button>

        <button
          onClick={handleSyncAttendance}
          disabled={!info || busy || selectedDays < 1}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
        >
          {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <TrendingUp className="w-4 h-4" />}
          <span>Sync Attendance & Update Live Dashboard</span>
        </button>
      </div>

      {/* Quick Add Employee Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-slate-800 text-sm">Add Employee to Master Database</h3>
              </div>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600 text-base font-bold">&times;</button>
            </div>
            <form onSubmit={handleQuickAddSubmit} className="p-6 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Employee ID / Code *</label>
                  <input
                    type="text"
                    required
                    value={addForm.employee_id}
                    onChange={(e) => setAddForm({ ...addForm, employee_id: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={addForm.name}
                    onChange={(e) => setAddForm({ ...addForm, name: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Department</label>
                  <select
                    value={addForm.department_id || ''}
                    onChange={(e) => setAddForm({ ...addForm, department_id: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Default Shift</label>
                  <select
                    value={addForm.default_shift_id || ''}
                    onChange={(e) => setAddForm({ ...addForm, default_shift_id: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.shift_code})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Daily Wage (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step={10}
                    value={addForm.basic_salary_or_daily_wage}
                    onChange={(e) => setAddForm({ ...addForm, basic_salary_or_daily_wage: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile (Optional)</label>
                  <input
                    type="text"
                    value={addForm.mobile}
                    onChange={(e) => setAddForm({ ...addForm, mobile: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:bg-slate-300"
                >
                  {busy ? 'Saving...' : 'Save & Link Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
