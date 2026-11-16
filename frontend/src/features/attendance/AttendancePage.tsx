import React, { useState, useEffect } from 'react';
import {
  CalendarCheck, Filter, CheckCircle2, Clock, Calendar,
  AlertTriangle, UserCheck, XCircle, Plus
} from 'lucide-react';
import { api } from '../../services/api';
import { AttendanceRecord, Employee, Department } from '../../types';

export const AttendancePage: React.FC = () => {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedDept, setSelectedDept] = useState<number | undefined>(undefined);
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [use24HourFormat, setUse24HourFormat] = useState(false);

  // Mark Modal
  const [showModal, setShowModal] = useState(false);
  const [formEmpId, setFormEmpId] = useState<number>(0);
  const [formStatus, setFormStatus] = useState('PRESENT');
  const [formHours, setFormHours] = useState(12.0);
  const [formShift, setFormShift] = useState('M');
  const [formRemarks, setFormRemarks] = useState('');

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

  const loadData = async () => {
    try {
      setLoading(true);
      const [attRes, empRes, deptRes] = await Promise.all([
        api.getAttendance(selectedDate, selectedDept, selectedStatus || undefined),
        api.getEmployees(),
        api.getDepartments()
      ]);
      setRecords(attRes);
      setEmployees(empRes);
      setDepartments(deptRes);
      if (empRes.length > 0 && formEmpId === 0) setFormEmpId(empRes[0].id);
    } catch (err) {
      console.error('Failed to load attendance:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDate, selectedDept, selectedStatus]);

  const handleMarkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.markAttendance({
        employee_id: formEmpId,
        date: selectedDate,
        status: formStatus,
        total_hours: formHours,
        shift_code: formShift,
        remarks: formRemarks
      });
      setShowModal(false);
      loadData();
    } catch (err: any) {
      alert(`Error marking attendance: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Filter Bar */}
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

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">All Statuses</option>
            <option value="PRESENT">Present</option>
            <option value="ABSENT">Absent</option>
            <option value="LATE">Late Arrival</option>
            <option value="HALF_DAY">Half Day</option>
            <option value="LEAVE">On Leave</option>
          </select>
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

          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Mark Attendance</span>
          </button>
        </div>
      </div>

      {/* Attendance Register Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-800">Daily Attendance Register</h3>
            <span className="text-xs bg-slate-100 text-slate-600 font-semibold px-2 py-0.5 rounded-full ml-2">
              {records.length} Employees Logged
            </span>
          </div>
          <span className="text-xs text-slate-400">Date: {selectedDate}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="px-6 py-3">Emp ID</th>
                <th className="px-4 py-3">Employee Name</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Shift</th>
                <th className="px-4 py-3">Punch Times</th>
                <th className="px-4 py-3 text-right">Regular Hrs</th>
                <th className="px-4 py-3 text-right">Extra Hrs</th>
                <th className="px-4 py-3 text-right">Total Hrs</th>
                <th className="px-4 py-3">Attendance Status</th>
                <th className="px-6 py-3">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-6 py-8 text-center text-slate-400">Loading attendance register...</td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-8 text-center text-slate-400">
                    No attendance records for {selectedDate}.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-3 font-mono font-bold text-blue-700">{r.employee_code}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{r.employee_name}</td>
                    <td className="px-4 py-3 text-slate-600">{r.department_name}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                      {r.shift_code === 'M' ? 'Morning (M)' : r.shift_code === 'N' ? 'Night (N)' : r.shift_code === '24H' ? '24-Hour (24H)' : `${r.shift_code} Shift`}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700 font-semibold">
                      {use24HourFormat
                        ? `${r.check_in_time || '08:00'} - ${r.check_out_time || '20:00'}`
                        : `${formatTimeTo12Hour(r.check_in_time || '08:00')} - ${formatTimeTo12Hour(r.check_out_time || '20:00')}`}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-slate-800">{r.regular_hours} h</td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-blue-600">
                      {r.extra_hours > 0 ? `+${r.extra_hours} h` : '-'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">{r.total_hours} h</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        r.status === 'PRESENT'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : r.status === 'LATE'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : r.status === 'HALF_DAY'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-slate-500">{r.remarks || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Mark Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-sm">Mark / Override Attendance</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">&times;</button>
            </div>
            <form onSubmit={handleMarkSubmit} className="p-6 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Employee</label>
                <select
                  value={formEmpId}
                  onChange={(e) => setFormEmpId(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>{emp.employee_id} - {emp.first_name} {emp.last_name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="PRESENT">PRESENT</option>
                    <option value="ABSENT">ABSENT</option>
                    <option value="HALF_DAY">HALF_DAY</option>
                    <option value="LATE">LATE</option>
                    <option value="LEAVE">LEAVE</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Hours</label>
                  <input
                    type="number"
                    step="0.5"
                    value={formHours}
                    onChange={(e) => setFormHours(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Shift</label>
                <select
                  value={formShift}
                  onChange={(e) => {
                    const s = e.target.value;
                    setFormShift(s);
                    if (s === '24H') setFormHours(24.0);
                    else setFormHours(12.0);
                  }}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="M">☀️ Morning Shift (08:00 - 20:00 | 12h)</option>
                  <option value="N">🌙 Night Shift (20:00 - 08:00 | 12h overnight)</option>
                  <option value="24H">⚡ 24-Hour Continuous Shift (08:00 - 08:00 | 24h)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Remarks</label>
                <input
                  type="text"
                  placeholder="Reason / Notes..."
                  value={formRemarks}
                  onChange={(e) => setFormRemarks(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700"
                >
                  Save Attendance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

