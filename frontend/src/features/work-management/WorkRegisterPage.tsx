import React, { useState, useEffect } from 'react';
import {
  Clock, Plus, Download, Filter, Calendar, CheckCircle2,
  AlertCircle, ChevronDown, ChevronRight, Moon, Trash2, ArrowRight
} from 'lucide-react';
import { api } from '../../services/api';
import { DailyWorkSummary, Employee, Department, Shift } from '../../types';

export const WorkRegisterPage: React.FC = () => {
  const [summaries, setSummaries] = useState<DailyWorkSummary[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedDept, setSelectedDept] = useState<number | undefined>(undefined);
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // Modal State
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState<number>(0);
  const [modalDate, setModalDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [use24HourFormat, setUse24HourFormat] = useState(false);
  const [sessionsInput, setSessionsInput] = useState<Array<{
    session_type: string;
    start_time: string;
    end_time: string;
    break_duration_minutes: number;
    remarks: string;
  }>>([
    { session_type: 'REGULAR_SHIFT', start_time: '08:00', end_time: '20:00', break_duration_minutes: 0, remarks: 'Morning Shift (12h)' }
  ]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [sumRes, empRes, deptRes, shiftRes] = await Promise.all([
        api.getDailyWorkSummaries(selectedDate, selectedDept, selectedStatus || undefined),
        api.getEmployees(),
        api.getDepartments(),
        api.getShifts()
      ]);
      setSummaries(sumRes);
      setEmployees(empRes);
      setDepartments(deptRes);
      setShifts(shiftRes);
      if (empRes.length > 0 && selectedEmpId === 0) {
        setSelectedEmpId(empRes[0].id);
      }
    } catch (err) {
      console.error('Failed to load work summaries:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDate, selectedDept, selectedStatus]);

  const formatTimeTo12Hour = (time24: string) => {
    if (!time24) return '';
    const parts = time24.split(':');
    let h = parseInt(parts[0], 10);
    const m = parts[1] || '00';
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    h = h ? h : 12;
    const hStr = h < 10 ? `0${h}` : `${h}`;
    return `${hStr}:${m} ${ampm}`;
  };

  const addSessionRow = (type: string = 'EXTRA_SHIFT') => {
    setSessionsInput([
      ...sessionsInput,
      {
        session_type: type,
        start_time: type === 'EXTRA_SHIFT' ? '20:00' : '08:00',
        end_time: type === 'EXTRA_SHIFT' ? '23:00' : '20:00',
        break_duration_minutes: 0,
        remarks: type === 'EXTRA_SHIFT' ? 'Extra spinning coverage' : 'Shift'
      }
    ]);
  };

  const removeSessionRow = (index: number) => {
    if (sessionsInput.length <= 1) return;
    setSessionsInput(sessionsInput.filter((_, idx) => idx !== index));
  };

  const handleMultiSessionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmpId) {
      alert('Please select an employee');
      return;
    }

    try {
      await api.createMultiSession({
        employee_id: selectedEmpId,
        work_date: modalDate,
        assigned_shift_code: 'M',
        sessions: sessionsInput
      });
      setShowEntryModal(false);
      // Reset sessions input
      setSessionsInput([
        { session_type: 'REGULAR_SHIFT', start_time: '08:00', end_time: '20:00', break_duration_minutes: 0, remarks: 'Morning Shift (12h)' }
      ]);
      loadData();
    } catch (err: any) {
      alert(`Error recording work sessions: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Controls */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-blue-600" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <select
            value={selectedDept || ''}
            onChange={(e) => setSelectedDept(e.target.value ? Number(e.target.value) : undefined)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <button
            onClick={() => { setSelectedDept(undefined); setSelectedDate(new Date().toISOString().split('T')[0]); }}
            className="text-xs text-blue-600 hover:text-blue-700 font-medium px-2 py-1"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-3">
          {/* 12h / 24h Toggle */}
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setUse24HourFormat(false)}
              className={`px-2 py-1 text-xs font-semibold rounded-md transition-all ${
                !use24HourFormat ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              12-Hour (AM/PM)
            </button>
            <button
              type="button"
              onClick={() => setUse24HourFormat(true)}
              className={`px-2 py-1 text-xs font-semibold rounded-md transition-all ${
                use24HourFormat ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              24-Hour
            </button>
          </div>

          {/* Export Work Register */}
          <a
            href={api.getWorkRegisterExportUrl(selectedDate)}
            download={`MillCore_Work_Register_${selectedDate}.xlsx`}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold border border-slate-200/80 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            <span>Export to Excel</span>
          </a>

          {/* Record Work Sessions */}
          <button
            onClick={() => setShowEntryModal(true)}
            className="flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Record Sessions</span>
          </button>
        </div>
      </div>

      {/* Main Register Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              <h3 className="text-sm font-bold text-slate-800">Daily Work & Session Hours Register</h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Engine calculates regular, extra, overtime hours, and late minutes automatically
            </p>
          </div>
          <span className="text-xs font-semibold bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full">
            {summaries.length} Records for {selectedDate}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="w-8 px-4 py-3"></th>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Shift</th>
                <th className="px-4 py-3 text-right">Regular Hrs</th>
                <th className="px-4 py-3 text-right">Extra Shift</th>
                <th className="px-4 py-3 text-right">Eligible OT</th>
                <th className="px-4 py-3 text-right">Total Recorded</th>
                <th className="px-4 py-3 text-right">Net Payable</th>
                <th className="px-4 py-3">Turnout Status</th>
                <th className="px-6 py-3">Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="px-6 py-8 text-center text-slate-400">Loading daily summaries...</td>
                </tr>
              ) : summaries.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-6 py-8 text-center text-slate-400">
                    No work session records found for {selectedDate}. Use "Record Sessions" or import Excel to populate.
                  </td>
                </tr>
              ) : (
                summaries.map((s) => {
                  const isExpanded = expandedId === s.id;
                  return (
                    <React.Fragment key={s.id}>
                      <tr
                        className={`hover:bg-slate-50/70 cursor-pointer transition-colors ${isExpanded ? 'bg-blue-50/30' : ''}`}
                        onClick={() => setExpandedId(isExpanded ? null : s.id)}
                      >
                        <td className="px-4 py-3 text-slate-400">
                          {isExpanded ? <ChevronDown className="w-4 h-4 text-blue-600" /> : <ChevronRight className="w-4 h-4" />}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          <div>{s.employee_name}</div>
                          <span className="font-mono text-[10px] text-blue-600">{s.employee_code}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-600 font-medium">{s.department_name}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                            {s.assigned_shift_code} Shift
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium text-slate-800">
                          {s.regular_hours.toFixed(1)} h
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium text-blue-600">
                          {s.extra_shift_hours > 0 ? `+${s.extra_shift_hours.toFixed(1)} h` : '-'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium text-purple-600">
                          {s.eligible_ot_hours > 0 ? `${s.eligible_ot_hours.toFixed(1)} h` : '-'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                          {s.total_recorded_hours.toFixed(1)} h
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                          {s.net_payable_hours.toFixed(1)} h
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            s.attendance_status === 'PRESENT'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : s.attendance_status === 'LATE'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : s.attendance_status === 'HALF_DAY'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}>
                            {s.attendance_status}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                            {s.approval_status}
                          </span>
                        </td>
                      </tr>

                      {/* Expandable Session Breakdown */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={11} className="bg-slate-50/80 px-12 py-3 border-y border-slate-200/60">
                            <div className="text-[11px] font-semibold text-slate-600 mb-2 uppercase tracking-wide">
                              Recorded Work Sessions ({s.sessions?.length || 0})
                            </div>
                            <div className="space-y-1.5">
                              {s.sessions?.map((sess, idx) => (
                                <div key={sess.id || idx} className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-200 text-xs">
                                  <div className="flex items-center gap-3">
                                    <span className="font-semibold text-slate-700">Session {idx + 1}:</span>
                                    <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                      sess.session_type === 'REGULAR_SHIFT' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'
                                    }`}>
                                      {sess.session_type.replace('_', ' ')}
                                    </span>
                                    <span className="font-mono text-slate-700 font-semibold">
                                      {use24HourFormat
                                        ? `${sess.start_time} - ${sess.end_time}`
                                        : `${formatTimeTo12Hour(sess.start_time)} - ${formatTimeTo12Hour(sess.end_time)}`}
                                    </span>
                                    {sess.is_overnight && (
                                      <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 rounded text-[9px] font-semibold flex items-center gap-0.5">
                                        <Moon className="w-2.5 h-2.5" /> Overnight
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-4">
                                    <span className="text-slate-500">{sess.remarks || 'No remarks'}</span>
                                    <span className="font-bold text-slate-800">{sess.duration_hours} hrs</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Multiple Sessions Modal */}
      {showEntryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  Record Daily Work Sessions
                </h3>
                <p className="text-xs text-slate-500">Supports regular shift + extra shift on same date</p>
              </div>
              <button onClick={() => setShowEntryModal(false)} className="text-slate-400 hover:text-slate-600">
                &times;
              </button>
            </div>

            <form onSubmit={handleMultiSessionSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Employee *</label>
                  <select
                    value={selectedEmpId}
                    onChange={(e) => setSelectedEmpId(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.employee_id} - {emp.first_name} {emp.last_name} ({emp.department_name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Work Date *</label>
                  <input
                    type="date"
                    required
                    value={modalDate}
                    onChange={(e) => setModalDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Sessions List */}
              <div className="space-y-3 pt-2">
                {/* Quick Presets */}
                <div className="bg-blue-50/60 p-2.5 rounded-lg border border-blue-200/60 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-blue-900">⚡ Quick Mill Presets:</span>
                  <button
                    type="button"
                    onClick={() => setSessionsInput([
                      { session_type: 'REGULAR_SHIFT', start_time: '08:00', end_time: '20:00', break_duration_minutes: 0, remarks: 'Morning Shift 12h' }
                    ])}
                    className="px-2 py-1 bg-white hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[10px] font-semibold transition-all"
                  >
                    ☀️ Morning 12h (08:00 - 20:00)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSessionsInput([
                      { session_type: 'REGULAR_SHIFT', start_time: '20:00', end_time: '08:00', break_duration_minutes: 0, remarks: 'Night Shift 12h (Overnight)' }
                    ])}
                    className="px-2 py-1 bg-white hover:bg-purple-100 text-purple-700 border border-purple-200 rounded text-[10px] font-semibold transition-all"
                  >
                    🌙 Night 12h (20:00 - 08:00)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSessionsInput([
                      { session_type: 'REGULAR_SHIFT', start_time: '08:00', end_time: '08:00', break_duration_minutes: 0, remarks: '24-Hour Continuous Shift' }
                    ])}
                    className="px-2 py-1 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded text-[10px] font-semibold transition-all"
                  >
                    ⚡ 24-Hour Continuous Duty
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Work Sessions</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => addSessionRow('REGULAR_SHIFT')}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 px-2 py-0.5 rounded bg-blue-50"
                    >
                      + Regular Shift
                    </button>
                    <button
                      type="button"
                      onClick={() => addSessionRow('EXTRA_SHIFT')}
                      className="text-xs font-semibold text-amber-600 hover:text-amber-700 px-2 py-0.5 rounded bg-amber-50"
                    >
                      + Extra Shift
                    </button>
                  </div>
                </div>

                {sessionsInput.map((row, idx) => (
                  <div key={idx} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">Session {idx + 1}</span>
                      {sessionsInput.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSessionRow(idx)}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-500">Type</label>
                        <select
                          value={row.session_type}
                          onChange={(e) => {
                            const updated = [...sessionsInput];
                            updated[idx].session_type = e.target.value;
                            setSessionsInput(updated);
                          }}
                          className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded"
                        >
                          <option value="REGULAR_SHIFT">Regular Shift</option>
                          <option value="EXTRA_SHIFT">Extra Shift</option>
                          <option value="OVERTIME_CALLOUT">OT Callout</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-500">Start (HH:MM)</label>
                        <input
                          type="text"
                          required
                          value={row.start_time}
                          onChange={(e) => {
                            const updated = [...sessionsInput];
                            updated[idx].start_time = e.target.value;
                            setSessionsInput(updated);
                          }}
                          className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-500">End (HH:MM)</label>
                        <input
                          type="text"
                          required
                          value={row.end_time}
                          onChange={(e) => {
                            const updated = [...sessionsInput];
                            updated[idx].end_time = e.target.value;
                            setSessionsInput(updated);
                          }}
                          className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-500">Break (mins)</label>
                        <input
                          type="number"
                          value={row.break_duration_minutes}
                          onChange={(e) => {
                            const updated = [...sessionsInput];
                            updated[idx].break_duration_minutes = Number(e.target.value);
                            setSessionsInput(updated);
                          }}
                          className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded"
                        />
                      </div>
                    </div>

                    <div>
                      <input
                        type="text"
                        placeholder="Remarks / Spindle machine notes..."
                        value={row.remarks}
                        onChange={(e) => {
                          const updated = [...sessionsInput];
                          updated[idx].remarks = e.target.value;
                          setSessionsInput(updated);
                        }}
                        className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEntryModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 rounded-lg shadow-sm"
                >
                  Calculate & Commit Sessions
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

