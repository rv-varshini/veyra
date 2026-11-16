import React, { useState, useEffect } from 'react';
import {
  Layers, Plus, Clock, Moon, Sun, Calendar, Users, CheckCircle2, UserCheck, Zap, Repeat
} from 'lucide-react';
import { api } from '../../services/api';
import { Shift, ShiftAssignment, Employee } from '../../types';

export const ShiftsPage: React.FC = () => {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [use24HourFormat, setUse24HourFormat] = useState(false);

  // Modals
  const [showAddShiftModal, setShowAddShiftModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);

  // New Shift Form
  const [newShift, setNewShift] = useState({
    name: 'Morning Shift (08:00 - 20:00)',
    shift_code: 'M',
    start_time: '08:00',
    end_time: '20:00',
    break_duration_minutes: 0,
    category: 'PRODUCTION',
    color_code: '#3B82F6',
    is_overnight: false,
    is_24_hour: false
  });

  // Assign Form
  const [assignEmpId, setAssignEmpId] = useState<number>(0);
  const [assignShiftId, setAssignShiftId] = useState<number>(0);
  const [assignStartDate, setAssignStartDate] = useState(new Date().toISOString().split('T')[0]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [shiftsRes, assignRes, empRes] = await Promise.all([
        api.getShifts(),
        api.getShiftAssignments(),
        api.getEmployees()
      ]);
      setShifts(shiftsRes);
      setAssignments(assignRes);
      setEmployees(empRes);
      if (empRes.length > 0 && assignEmpId === 0) setAssignEmpId(empRes[0].id);
      if (shiftsRes.length > 0 && assignShiftId === 0) setAssignShiftId(shiftsRes[0].id);
    } catch (err) {
      console.error('Failed to load shifts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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

  const formatShiftTiming = (startTime: string, endTime: string, isOvernight: boolean, use24H: boolean) => {
    if (use24H) {
      return `${startTime} → ${endTime}${isOvernight ? ' (+1 day)' : ''}`;
    }
    return `${formatTimeTo12Hour(startTime)} → ${formatTimeTo12Hour(endTime)}${isOvernight ? ' (+1 day)' : ''}`;
  };

  const handleCreateShift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createShift({
        name: newShift.name,
        shift_code: newShift.shift_code,
        start_time: newShift.start_time,
        end_time: newShift.end_time,
        break_duration_minutes: newShift.break_duration_minutes,
        category: newShift.category,
        color_code: newShift.color_code,
        is_overnight: newShift.is_overnight || newShift.is_24_hour || (newShift.start_time === newShift.end_time)
      });
      setShowAddShiftModal(false);
      loadData();
    } catch (err: any) {
      alert(`Shift creation error: ${err.message}`);
    }
  };

  const handleAssignShift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.assignShift(assignEmpId, assignShiftId, assignStartDate);
      setShowAssignModal(false);
      loadData();
    } catch (err: any) {
      alert(`Shift assignment error: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600" />
            Spinning Mill 2-Shift Operations & Rostering
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            12-Hour Shift System: Morning (08:00 AM – 08:00 PM) &amp; Night (08:00 PM – 08:00 AM) with 24-Hour Continuous Run Option
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* 12h / 24h Toggle */}
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setUse24HourFormat(false)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                !use24HourFormat ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              12-Hour (AM/PM)
            </button>
            <button
              type="button"
              onClick={() => setUse24HourFormat(true)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all ${
                use24HourFormat ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              24-Hour Format
            </button>
          </div>

          <button
            onClick={() => setShowAssignModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold border border-slate-200 transition-colors"
          >
            <UserCheck className="w-4 h-4 text-slate-600" />
            <span>Assign Worker to Shift</span>
          </button>

          <button
            onClick={() => setShowAddShiftModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Shift</span>
          </button>
        </div>
      </div>

      {/* Shifts Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {shifts.map((s) => {
          const is24h = s.duration_hours >= 23.5 || s.shift_code === '24H' || (s.start_time === s.end_time && s.is_overnight);
          const isMorning = s.shift_code === 'M' || (!s.is_overnight && !is24h);

          return (
            <div
              key={s.id}
              className={`bg-white p-5 rounded-xl border shadow-sm transition-all flex flex-col justify-between ${
                is24h
                  ? 'border-emerald-200 hover:border-emerald-300 ring-1 ring-emerald-100'
                  : isMorning
                  ? 'border-blue-200 hover:border-blue-300'
                  : 'border-purple-200 hover:border-purple-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded font-mono ${
                      is24h
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : isMorning
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-purple-50 text-purple-700 border border-purple-200'
                    }`}
                  >
                    CODE: {s.shift_code}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {is24h ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                        <Zap className="w-3 h-3 text-emerald-600" /> 24 Hours Continuous
                      </span>
                    ) : s.is_overnight ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
                        <Moon className="w-3 h-3 text-purple-600" /> Night (Overnight)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                        <Sun className="w-3 h-3 text-blue-600" /> Morning (Day)
                      </span>
                    )}
                  </div>
                </div>

                <h4 className="font-bold text-slate-800 text-sm mt-3">{s.name}</h4>

                {/* Primary Timing Display */}
                <div className="mt-3 p-3 bg-slate-50/80 rounded-lg border border-slate-100 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 font-mono">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    <span>{formatShiftTiming(s.start_time, s.end_time, s.is_overnight, use24HourFormat)}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-sans flex items-center justify-between">
                    <span>Alternate format:</span>
                    <span className="font-mono text-slate-600">
                      {formatShiftTiming(s.start_time, s.end_time, s.is_overnight, !use24HourFormat)}
                    </span>
                  </div>
                </div>

                <div className="mt-2 text-[11px] text-slate-500 flex items-center justify-between">
                  <span>Scheduled Duration:</span>
                  <span className="font-bold text-slate-800">{s.duration_hours} hrs</span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>Coverage:</span>
                <span className="font-semibold text-slate-700 uppercase">{s.category}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Shift Assignments Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-800">Active Shift Assignments &amp; Rostering</h3>
          </div>
          <span className="text-xs text-slate-400">{assignments.length} Worker Roster Assignments</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="px-6 py-3">Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Assigned Shift</th>
                <th className="px-4 py-3">Effective Start Date</th>
                <th className="px-4 py-3">End Date</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    No custom shift assignments. Workers follow their department default shift.
                  </td>
                </tr>
              ) : (
                assignments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-3">
                      <div className="text-slate-900 font-semibold">{a.employee_name}</div>
                      <span className="text-[10px] text-blue-600 font-mono">{a.employee_code}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{a.department}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                        {a.shift_name} ({a.shift_code})
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">{a.start_date}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{a.end_date}</td>
                    <td className="px-6 py-3">
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold text-[10px] rounded-full border border-emerald-200">
                        ACTIVE
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Shift Modal */}
      {showAddShiftModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-sm">Configure Mill Shift</h3>
              <button onClick={() => setShowAddShiftModal(false)} className="text-slate-400 hover:text-slate-600">&times;</button>
            </div>
            <form onSubmit={handleCreateShift} className="p-6 space-y-3.5">
              {/* Quick Preset Buttons */}
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200/80 space-y-2">
                <span className="text-[11px] font-bold text-slate-700 block">⚡ 1-Click Operational Presets:</span>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewShift({
                      name: 'Morning Shift (08:00 - 20:00)',
                      shift_code: 'M',
                      start_time: '08:00',
                      end_time: '20:00',
                      break_duration_minutes: 0,
                      category: 'PRODUCTION',
                      color_code: '#3B82F6',
                      is_overnight: false,
                      is_24_hour: false
                    })}
                    className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-center transition-all"
                  >
                    <span className="block text-[11px] font-bold">☀️ Morning 12h</span>
                    <span className="text-[10px] font-mono text-blue-600">08:00 - 20:00</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewShift({
                      name: 'Night Shift (20:00 - 08:00)',
                      shift_code: 'N',
                      start_time: '20:00',
                      end_time: '08:00',
                      break_duration_minutes: 0,
                      category: 'PRODUCTION',
                      color_code: '#8B5CF6',
                      is_overnight: true,
                      is_24_hour: false
                    })}
                    className="p-2 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded text-center transition-all"
                  >
                    <span className="block text-[11px] font-bold">🌙 Night 12h</span>
                    <span className="text-[10px] font-mono text-purple-600">20:00 - 08:00</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewShift({
                      name: '24-Hour Continuous Shift',
                      shift_code: '24H',
                      start_time: '08:00',
                      end_time: '08:00',
                      break_duration_minutes: 0,
                      category: 'PRODUCTION',
                      color_code: '#10B981',
                      is_overnight: true,
                      is_24_hour: true
                    })}
                    className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded text-center transition-all"
                  >
                    <span className="block text-[11px] font-bold">⚡ 24-Hour Duty</span>
                    <span className="text-[10px] font-mono text-emerald-700">08:00 - 08:00</span>
                  </button>
                </div>
              </div>

              {/* 24-Hour Toggle Option */}
              <div className="p-3 bg-amber-50/70 rounded-lg border border-amber-200/80">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="is24HourOption"
                    checked={newShift.is_24_hour || (newShift.start_time === newShift.end_time && newShift.is_overnight)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setNewShift({
                          ...newShift,
                          name: newShift.name || '24-Hour Continuous Shift',
                          shift_code: newShift.shift_code || '24H',
                          start_time: '08:00',
                          end_time: '08:00',
                          is_overnight: true,
                          is_24_hour: true
                        });
                      } else {
                        setNewShift({
                          ...newShift,
                          start_time: '08:00',
                          end_time: '20:00',
                          is_overnight: false,
                          is_24_hour: false
                        });
                      }
                    }}
                    className="rounded text-amber-600 focus:ring-amber-500"
                  />
                  <label htmlFor="is24HourOption" className="text-xs font-bold text-amber-900 cursor-pointer">
                    24-Hour Continuous Shift (08:00 AM to 08:00 AM next day)
                  </label>
                </div>
                <p className="text-[11px] text-amber-700 pl-5 mt-0.5">
                  Check this option for full 24-hour continuous worker duty crossing midnight.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Shift Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Morning Shift (08:00 - 20:00)"
                  value={newShift.name}
                  onChange={(e) => setNewShift({ ...newShift, name: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Shift Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. M, N, 24H"
                    value={newShift.shift_code}
                    onChange={(e) => setNewShift({ ...newShift, shift_code: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Break Duration (Minutes)</label>
                  <input
                    type="number"
                    value={newShift.break_duration_minutes}
                    onChange={(e) => setNewShift({ ...newShift, break_duration_minutes: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Start Time (HH:MM)</label>
                  <input
                    type="text"
                    required
                    value={newShift.start_time}
                    onChange={(e) => setNewShift({ ...newShift, start_time: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">End Time (HH:MM)</label>
                  <input
                    type="text"
                    required
                    value={newShift.end_time}
                    onChange={(e) => setNewShift({ ...newShift, end_time: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              {/* Time Preview */}
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs flex items-center justify-between font-mono">
                <span className="text-slate-500 font-sans">Live Timing Preview:</span>
                <span className="font-bold text-blue-700">
                  {formatShiftTiming(newShift.start_time, newShift.end_time, newShift.is_overnight || newShift.is_24_hour, false)}
                </span>
                <span className="text-slate-400 text-[11px]">
                  ({formatShiftTiming(newShift.start_time, newShift.end_time, newShift.is_overnight || newShift.is_24_hour, true)})
                </span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="overnight"
                  checked={newShift.is_overnight || newShift.is_24_hour}
                  onChange={(e) => setNewShift({ ...newShift, is_overnight: e.target.checked })}
                  className="rounded text-blue-600"
                />
                <label htmlFor="overnight" className="text-xs text-slate-700 font-medium">
                  Overnight Shift (schedule crosses midnight)
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddShiftModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700"
                >
                  Create Shift
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Shift Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-sm">Assign Worker to Shift</h3>
              <button onClick={() => setShowAssignModal(false)} className="text-slate-400 hover:text-slate-600">&times;</button>
            </div>
            <form onSubmit={handleAssignShift} className="p-6 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Worker</label>
                <select
                  value={assignEmpId}
                  onChange={(e) => setAssignEmpId(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>{emp.employee_id} - {emp.first_name} {emp.last_name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Target Shift</label>
                <select
                  value={assignShiftId}
                  onChange={(e) => setAssignShiftId(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.shift_code})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Effective Date</label>
                <input
                  type="date"
                  value={assignStartDate}
                  onChange={(e) => setAssignStartDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700"
                >
                  Assign Shift
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
