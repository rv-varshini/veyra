import React, { useState, useEffect } from 'react';
import {
  Users, UserCheck, UserX, Clock, AlertTriangle, Layers,
  TrendingUp, CheckCircle2, Calendar, Filter, ArrowUpRight, Moon
} from 'lucide-react';
import { api } from '../../services/api';
import { DashboardStats, Department, Shift } from '../../types';

export const DashboardPage: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [selectedDept, setSelectedDept] = useState<number | undefined>(undefined);
  const [selectedShift, setSelectedShift] = useState<string>('');

  const loadData = async () => {
    try {
      setLoading(true);
      const [statsRes, deptsRes, shiftsRes] = await Promise.all([
        api.getDashboardStats(selectedDate, selectedDept, selectedShift || undefined),
        api.getDepartments(),
        api.getShifts()
      ]);
      setStats(statsRes);
      setDepartments(deptsRes);
      setShifts(shiftsRes);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDate, selectedDept, selectedShift]);

  if (loading && !stats) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-400">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <span className="ml-3 text-sm font-medium">Loading Mill Dashboard...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-blue-600" />
          <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Dashboard Filters</span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Date Selector */}
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 font-medium">Date:</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* Department Filter */}
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 font-medium">Department:</label>
            <select
              value={selectedDept || ''}
              onChange={(e) => setSelectedDept(e.target.value ? Number(e.target.value) : undefined)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Departments ({departments.length})</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>

          {/* Shift Filter */}
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500 font-medium">Shift:</label>
            <select
              value={selectedShift}
              onChange={(e) => setSelectedShift(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">All Shifts</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.shift_code}>{s.name} ({s.shift_code})</option>
              ))}
            </select>
          </div>

          <button
            onClick={() => { setSelectedDept(undefined); setSelectedShift(''); setSelectedDate(new Date().toISOString().split('T')[0]); }}
            className="text-xs text-blue-600 hover:text-blue-700 font-medium px-2 py-1"
          >
            Reset
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Workforce */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm hover:border-blue-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Workforce</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-800">{stats?.total_employees || 0}</span>
            <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
              {stats?.active_employees} Active
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Spinning mill operator roster</p>
        </div>

        {/* Present Today */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm hover:border-emerald-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Present On Duty</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700">{stats?.present_today || 0}</span>
            <span className="text-xs font-medium text-slate-500">
              {stats?.total_employees ? Math.round(((stats.present_today || 0) / stats.total_employees) * 100) : 0}% turnout
            </span>
          </div>
          <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400">
            <span>Absent: <b className="text-rose-500">{stats?.absent_today || 0}</b></span>
            <span>Late: <b className="text-amber-500">{stats?.late_today || 0}</b></span>
          </div>
        </div>

        {/* Total Working Hours */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm hover:border-indigo-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Recorded Hours</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-indigo-950">{stats?.total_working_hours_today || 0}</span>
            <span className="text-xs text-slate-500">hours</span>
          </div>
          <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400">
            <span>Extra Shifts: <b className="text-blue-600">{stats?.extra_shift_hours_today || 0}h</b></span>
            <span>OT: <b className="text-purple-600">{stats?.overtime_hours_today || 0}h</b></span>
          </div>
        </div>

        {/* Pending Actions */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm hover:border-amber-200 transition-all">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending Approvals</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-600">{stats?.pending_approvals || 0}</span>
            <span className="text-xs font-medium text-slate-500">Leaves / Claims</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Payroll Status: <b className="text-slate-700">{stats?.pending_payroll ? 'Action Required' : 'Up to Date'}</b>
          </p>
        </div>
      </div>

      {/* Two Column Layout: Department Breakdown + Shift Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Department Workforce List */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Department Workforce Distribution</h3>
              <p className="text-xs text-slate-500">Active headcounts across spinning mill sections</p>
            </div>
            <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
              {departments.length} Mill Departments
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {stats?.department_headcounts?.map((dept) => (
              <div key={dept.code} className="p-3 rounded-lg border border-slate-100 bg-slate-50/70 flex items-center justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-800 block">{dept.department}</span>
                  <span className="text-[10px] text-slate-500 font-mono">Code: {dept.code}</span>
                </div>
                <div className="flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-md border border-slate-200 shadow-2xs">
                  <span className="text-xs font-bold text-slate-800">{dept.count}</span>
                  <span className="text-[10px] text-slate-400">workers</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Shift Attendance Breakdown */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Shift Turnout</h3>
                <p className="text-xs text-slate-500">Active shift deployment</p>
              </div>
              <Layers className="w-4 h-4 text-blue-600" />
            </div>

            <div className="space-y-3">
              {stats?.shift_attendance?.map((s) => (
                <div key={s.shift_code} className="p-3 rounded-lg border border-slate-100 bg-slate-50 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-slate-800">{s.shift_name}</span>
                      {s.is_overnight && (
                        <span className="text-[9px] bg-indigo-100 text-indigo-700 px-1 py-0.5 rounded font-semibold flex items-center gap-0.5">
                          <Moon className="w-2.5 h-2.5" /> Night
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">Code: {s.shift_code}</span>
                  </div>
                  <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded">
                    {s.count} on duty
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-400">Overnight shifts are mapped to start date per mill rules</p>
          </div>
        </div>
      </div>

      {/* Recent Work Sessions Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Recent Recorded Work Sessions</h3>
            <p className="text-xs text-slate-500">Latest working hours and session classifications</p>
          </div>
          <span className="text-xs font-semibold text-slate-500">Live Engine Calculation</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="px-6 py-3">Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Work Date</th>
                <th className="px-4 py-3">Session Type</th>
                <th className="px-4 py-3">Start / End</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Shift Flags</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stats?.recent_work_sessions?.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-slate-400">
                    No work sessions recorded yet today.
                  </td>
                </tr>
              ) : (
                stats?.recent_work_sessions?.map((ws) => (
                  <tr key={ws.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-3 font-medium text-slate-800">
                      <div>{ws.employee_name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{ws.employee_id}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{ws.department}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{ws.work_date}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        ws.session_type === 'REGULAR_SHIFT'
                          ? 'bg-blue-50 text-blue-700 border border-blue-200/60'
                          : ws.session_type === 'EXTRA_SHIFT'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200/60'
                          : 'bg-purple-50 text-purple-700 border border-purple-200/60'
                      }`}>
                        {ws.session_type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono font-medium text-slate-700">
                      {ws.start_time} - {ws.end_time}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-800">
                      {ws.duration_hours} hrs
                    </td>
                    <td className="px-4 py-3">
                      {ws.is_overnight ? (
                        <span className="px-1.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded text-[9px] font-semibold flex items-center gap-1 w-max">
                          <Moon className="w-2.5 h-2.5" /> Overnight
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400">Regular</span>
                      )}
                    </td>
                    <td className="px-6 py-3">
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-semibold text-[10px] rounded-full border border-emerald-200">
                        {ws.approval_status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

