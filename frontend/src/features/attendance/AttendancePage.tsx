import React, { useState, useEffect } from 'react';
import {
  CalendarCheck, Filter, CheckCircle2, Clock, Calendar,
  AlertTriangle, UserCheck, XCircle, Plus, Calculator, FileSpreadsheet,
  Check, ArrowRight, Download, Upload, RefreshCw, Users, Moon, Sun, Edit3
} from 'lucide-react';
import { api } from '../../services/api';
import { AttendanceRecord, Employee, Department } from '../../types';
import { HoursSheetPage } from '../hours-sheet/HoursSheetPage';
import { ExcelImportPage } from '../excel-import/ExcelImportPage';

export const AttendancePage: React.FC = () => {
  // Tabs: 'register' | 'hours-sheet' | 'excel-import'
  const [activeTab, setActiveTab] = useState<'register' | 'hours-sheet' | 'excel-import'>('register');

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [batchOperating, setBatchOperating] = useState(false);

  // Filters
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedDept, setSelectedDept] = useState<number | undefined>(undefined);
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Manual Mark / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [formEmpId, setFormEmpId] = useState<number>(0);
  const [formStatus, setFormStatus] = useState('PRESENT');
  const [formHours, setFormHours] = useState(12.0);
  const [formShift, setFormShift] = useState('M');
  const [formRemarks, setFormRemarks] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      const [attRes, empRes, deptRes] = await Promise.all([
        api.getAttendance(selectedDate, selectedDept, selectedStatus || undefined),
        api.getEmployees(),
        api.getDepartments()
      ]);
      setEmployees(empRes);
      setDepartments(deptRes);
      if (empRes.length > 0 && formEmpId === 0) setFormEmpId(empRes[0].id);

      // Indexed map of existing attendance entries for the date
      const attMap = new Map<number, AttendanceRecord>();
      attRes.forEach(r => attMap.set(r.employee_id, r));
      const deptMap = new Map<number, string>();
      deptRes.forEach(d => deptMap.set(d.id, d.name));

      // Build complete roster for selected date so supervisors always see all workers
      let combined: AttendanceRecord[] = [];
      if (!selectedStatus) {
        combined = empRes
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
      } else if (selectedStatus === 'NOT_MARKED') {
        combined = empRes
          .filter(emp => !selectedDept || emp.department_id === selectedDept)
          .filter(emp => !attMap.has(emp.id))
          .map(emp => ({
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
          } as AttendanceRecord));
      } else {
        combined = attRes;
      }
      setRecords(combined);
    } catch (err) {
      console.error('Failed to load attendance:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'register') {
      loadData();
    }
  }, [selectedDate, selectedDept, selectedStatus, activeTab]);

  const handleMarkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.markAttendance({
        employee_id: formEmpId,
        date: selectedDate,
        status: formStatus,
        total_hours: formHours,
        shift_code: formShift,
        remarks: formRemarks || 'Manual shift entry'
      });
      setShowModal(false);
      loadData();
    } catch (err: any) {
      alert(`Error recording attendance: ${err.message}`);
    }
  };

  // Quick mark individual worker
  const handleQuickMark = async (empId: number, status: string = 'PRESENT', hours: number = 12.0, shiftCode: string = 'M') => {
    try {
      await api.markAttendance({
        employee_id: empId,
        date: selectedDate,
        status: status,
        total_hours: hours,
        shift_code: shiftCode,
        remarks: `Manual ${status} log (${hours}h)`
      });
      loadData();
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  // Batch mark all unrecorded workers as Present for 12h
  const handleBatchMarkPendingPresent = async () => {
    const pendingList = records.filter(r => r.status === 'NOT_MARKED');
    if (pendingList.length === 0) {
      alert('All employees for this date already have attendance logged.');
      return;
    }
    if (!window.confirm(`Mark ${pendingList.length} pending workers as Present (12.0h Morning Shift) for ${selectedDate}?`)) {
      return;
    }

    try {
      setBatchOperating(true);
      for (const p of pendingList) {
        await api.markAttendance({
          employee_id: p.employee_id,
          date: selectedDate,
          status: 'PRESENT',
          total_hours: 12.0,
          shift_code: 'M',
          remarks: 'Batch logged 12h Morning'
        });
      }
      await loadData();
    } catch (err: any) {
      alert(`Batch update error: ${err.message}`);
    } finally {
      setBatchOperating(false);
    }
  };

  const openEditModal = (rec: AttendanceRecord) => {
    setFormEmpId(rec.employee_id);
    setFormStatus(rec.status === 'NOT_MARKED' ? 'PRESENT' : rec.status);
    setFormHours(rec.total_hours || 12.0);
    setFormShift(rec.shift_code || 'M');
    setFormRemarks(rec.remarks || '');
    setShowModal(true);
  };

  // Filtered workers by search
  const filteredRecords = records.filter(rec => {
    const q = searchTerm.toLowerCase();
    const nameMatch = (rec.employee_name || '').toLowerCase().includes(q);
    const codeMatch = (rec.employee_code || '').toLowerCase().includes(q);
    return nameMatch || codeMatch;
  });

  // Calculate live summary stats
  const totalCount = records.length;
  const presentCount = records.filter(r => r.status === 'PRESENT').length;
  const absentCount = records.filter(r => r.status === 'ABSENT').length;
  const leaveCount = records.filter(r => r.status === 'LEAVE').length;
  const pendingCount = records.filter(r => r.status === 'NOT_MARKED').length;

  return (
    <div className="space-y-6">
      {/* Top Unified Cockpit Navigation Tabs */}
      <div className="bg-white p-2 rounded-xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setActiveTab('register')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'register'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <CalendarCheck className="w-4 h-4" />
            <span>Daily Attendance Register</span>
          </button>

          <button
            onClick={() => setActiveTab('hours-sheet')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'hours-sheet'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Calculator className="w-4 h-4" />
            <span>Hours to Salary Sheet & Sync</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded font-bold bg-amber-400 text-slate-900">
              Excel Engine
            </span>
          </button>

          <button
            onClick={() => setActiveTab('excel-import')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'excel-import'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel Import & Staging Engine</span>
          </button>
        </div>

        <div className="text-[11px] text-slate-400 font-medium px-2">
          Manual Shift Attendance & Excel Integration &bull; MillCore HRMS
        </div>
      </div>

      {/* Tab 2: Hours to Salary Sheet */}
      {activeTab === 'hours-sheet' && (
        <HoursSheetPage />
      )}

      {/* Tab 3: Excel Import Hub */}
      {activeTab === 'excel-import' && (
        <ExcelImportPage />
      )}

      {/* Tab 1: Daily Attendance Register */}
      {activeTab === 'register' && (
        <div className="space-y-5">
          {/* Top Operational Status Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Active Staff</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-black text-slate-900">{totalCount}</span>
                <span className="text-xs text-slate-400">workers</span>
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
              <span className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">Present Today</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-black text-emerald-700">{presentCount}</span>
                <span className="text-xs text-slate-400">({totalCount > 0 ? Math.round((presentCount / totalCount) * 100) : 0}%)</span>
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
              <span className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider">Absent</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-black text-rose-700">{absentCount}</span>
                <span className="text-xs text-slate-400">workers</span>
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
              <span className="text-[11px] font-semibold text-blue-600 uppercase tracking-wider">On Leave / LWP</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-black text-blue-700">{leaveCount}</span>
                <span className="text-xs text-slate-400">approved</span>
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200/80 shadow-2xs">
              <span className="text-[11px] font-semibold text-amber-600 uppercase tracking-wider">Pending Log</span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-black text-amber-700">{pendingCount}</span>
                <span className="text-xs text-slate-400">to record</span>
              </div>
            </div>
          </div>

          {/* Operational Filter & Action Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                />
              </div>

              <select
                value={selectedDept || ''}
                onChange={(e) => setSelectedDept(e.target.value ? Number(e.target.value) : undefined)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="">All Departments ({departments.length})</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="">All Attendance Statuses</option>
                <option value="NOT_MARKED">Pending Entry ({pendingCount})</option>
                <option value="PRESENT">Present ({presentCount})</option>
                <option value="ABSENT">Absent ({absentCount})</option>
                <option value="LEAVE">On Leave ({leaveCount})</option>
              </select>

              <input
                type="text"
                placeholder="Search name or ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 w-44"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Batch Action: Mark All Pending Present */}
              {pendingCount > 0 && (
                <button
                  onClick={handleBatchMarkPendingPresent}
                  disabled={batchOperating}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                  title="Record 12h Morning shift for all pending workers in one click"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{batchOperating ? 'Logging...' : `Batch Mark Pending Present (${pendingCount})`}</span>
                </button>
              )}

              {/* Download Excel Template (16/5/26) */}
              <a
                href={`/api/v1/hours-sheet/template?days=7&date_format=DD/M/YY&start_date=${selectedDate}`}
                download={`MillCore_Attendance_Template_${selectedDate}.xlsx`}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                title="Download pre-filled worker IDs & names with 16/5/26 date columns (blank hours, no wage columns)"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>Template (16/5/26)</span>
              </a>

              {/* Switch to Excel Upload */}
              <button
                type="button"
                onClick={() => setActiveTab('hours-sheet')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-blue-600" />
                <span>Upload Excel</span>
              </button>

              {/* Manual Entry Modal */}
              <button
                onClick={() => {
                  setFormEmpId(employees[0]?.id || 0);
                  setFormStatus('PRESENT');
                  setFormHours(12.0);
                  setFormShift('M');
                  setFormRemarks('');
                  setShowModal(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Entry</span>
              </button>

              <button
                onClick={loadData}
                title="Refresh"
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Attendance Register Table */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-800">Manual Shift Attendance Register</h3>
                <span className="text-xs bg-blue-50 text-blue-700 border border-blue-200 font-semibold px-2 py-0.5 rounded-full ml-2">
                  {filteredRecords.length} Active Workers
                </span>
              </div>
              <span className="text-xs text-slate-500 font-mono">Shift Date: <b>{selectedDate}</b></span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/90 text-slate-500 font-semibold border-b border-slate-200/80">
                  <tr>
                    <th className="px-6 py-3">Emp ID</th>
                    <th className="px-4 py-3">Worker Name</th>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Shift</th>
                    <th className="px-4 py-3 text-right">Logged Hours</th>
                    <th className="px-4 py-3 text-right">Overtime (OT)</th>
                    <th className="px-4 py-3 text-center">Attendance Status</th>
                    <th className="px-6 py-3 text-right">Manual Action / Floor Entry</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-8 text-center text-slate-400">Loading attendance register...</td>
                    </tr>
                  ) : filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-8 text-center text-slate-400">
                        No employees found matching the filters.
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((r) => (
                      <tr key={`${r.employee_id}-${r.id}`} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-6 py-3 font-mono font-bold text-blue-700">{r.employee_code}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{r.employee_name}</td>
                        <td className="px-4 py-3 text-slate-600">{r.department_name || 'Spinning'}</td>
                        <td className="px-4 py-3 font-mono font-semibold text-slate-700">
                          {r.shift_code === 'N' ? '🌙 Night (12h)' : r.shift_code === '24H' ? '⚡ 24h Shift' : '☀️ Morning (12h)'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-800">
                          {r.status === 'NOT_MARKED' ? (
                            <span className="text-slate-400 font-normal italic">—</span>
                          ) : (
                            `${r.total_hours || 0} hrs`
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium text-purple-700">
                          {r.extra_hours > 0 ? `+${r.extra_hours} hrs` : '0 hrs'}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            r.status === 'PRESENT'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : r.status === 'NOT_MARKED'
                              ? 'bg-amber-50 text-amber-800 border border-amber-300 font-bold'
                              : r.status === 'LEAVE'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}>
                            {r.status === 'NOT_MARKED' ? 'PENDING ENTRY' : r.status}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right">
                          {r.status === 'NOT_MARKED' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleQuickMark(r.employee_id, 'PRESENT', 12.0, 'M')}
                                className="px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                                title="Mark Present Morning Shift 12 Hours"
                              >
                                + 12h (M)
                              </button>
                              <button
                                onClick={() => handleQuickMark(r.employee_id, 'PRESENT', 12.0, 'N')}
                                className="px-2 py-0.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                                title="Mark Present Night Shift 12 Hours"
                              >
                                + 12h (N)
                              </button>
                              <button
                                onClick={() => handleQuickMark(r.employee_id, 'ABSENT', 0.0, 'M')}
                                className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                                title="Mark Absent"
                              >
                                Absent
                              </button>
                              <button
                                onClick={() => handleQuickMark(r.employee_id, 'LEAVE', 0.0, 'M')}
                                className="px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold transition-colors cursor-pointer"
                                title="Mark Leave / LWP"
                              >
                                Leave
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-2">
                              <span className="text-[11px] text-slate-500 italic truncate max-w-36">{r.remarks || 'Logged'}</span>
                              <button
                                onClick={() => openEditModal(r)}
                                className="p-1 hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded transition-colors"
                                title="Edit or Override Attendance"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Manual Mark / Override Modal */}
          {showModal && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                  <h3 className="font-bold text-slate-800 text-sm">Manual Floor Attendance Entry</h3>
                  <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">&times;</button>
                </div>
                <form onSubmit={handleMarkSubmit} className="p-6 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Employee</label>
                    <select
                      value={formEmpId}
                      onChange={(e) => setFormEmpId(Number(e.target.value))}
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                    >
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.employee_code || emp.employee_id} - {emp.name || `${emp.first_name || ''} ${emp.last_name || ''}`.trim()}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Attendance Status</label>
                      <select
                        value={formStatus}
                        onChange={(e) => {
                          const st = e.target.value;
                          setFormStatus(st);
                          if (st === 'ABSENT' || st === 'LEAVE') setFormHours(0.0);
                          else if (st === 'HALF_DAY') setFormHours(6.0);
                          else if (st === 'PRESENT' && formHours === 0) setFormHours(12.0);
                        }}
                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                      >
                        <option value="PRESENT">PRESENT</option>
                        <option value="ABSENT">ABSENT</option>
                        <option value="HALF_DAY">HALF DAY (6h)</option>
                        <option value="LEAVE">LEAVE / LWP</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Total Hours Worked</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="24"
                        value={formHours}
                        onChange={(e) => setFormHours(Number(e.target.value))}
                        className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Assigned Shift</label>
                    <select
                      value={formShift}
                      onChange={(e) => {
                        const s = e.target.value;
                        setFormShift(s);
                        if (s === '24H') setFormHours(24.0);
                        else if (formStatus === 'PRESENT') setFormHours(12.0);
                      }}
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                    >
                      <option value="M">☀️ Morning Shift (08:00 - 20:00 &bull; 12 Hours)</option>
                      <option value="N">🌙 Night Shift (20:00 - 08:00 &bull; 12 Hours Overnight)</option>
                      <option value="24H">⚡ 24-Hour Continuous Shift (24 Hours)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Floor Notes / Remarks</label>
                    <input
                      type="text"
                      placeholder="e.g. Regular ring frame duty, medical leave..."
                      value={formRemarks}
                      onChange={(e) => setFormRemarks(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                    >
                    </input>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowModal(false)}
                      className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold shadow-xs cursor-pointer"
                    >
                      Save to Live Register
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
