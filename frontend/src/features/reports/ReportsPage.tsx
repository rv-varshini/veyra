import React, { useState, useEffect } from 'react';
import {
  BarChart3, Users, CalendarCheck, Clock, Download, TrendingUp, PieChart
} from 'lucide-react';
import { api } from '../../services/api';

export const ReportsPage: React.FC = () => {
  const [headcountData, setHeadcountData] = useState<any>(null);
  const [attData, setAttData] = useState<any>(null);
  const [hoursData, setHoursData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchReports = async () => {
      try {
        setLoading(true);
        const [hc, att, hrs] = await Promise.all([
          api.getHeadcountReport(),
          api.getAttendanceReport(),
          api.getWorkHoursReport()
        ]);
        setHeadcountData(hc);
        setAttData(att);
        setHoursData(hrs);
      } catch (err) {
        console.error('Failed to load reports:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchReports();
  }, []);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-600" />
            <h3 className="text-base font-bold text-slate-800">Mill Operations & Workforce Analytics</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Aggregated operational indicators, department workforce distribution, and working hour totals
          </p>
        </div>

        <a
          href={api.getWorkRegisterExportUrl()}
          download="MillCore_Master_Report.xlsx"
          className="flex items-center gap-2 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
        >
          <Download className="w-4 h-4" />
          <span>Export Full Register (Excel)</span>
        </a>
      </div>

      {/* Analytics KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Attendance Rate</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CalendarCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">
            {attData?.attendance_percentage || 0}%
          </div>
          <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400">
            <span>Present: <b className="text-slate-700">{attData?.present || 0}</b></span>
            <span>Absent: <b className="text-rose-500">{attData?.absent || 0}</b></span>
            <span>Leaves: <b className="text-blue-500">{attData?.leave || 0}</b></span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Recorded Hours</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-indigo-900">
            {hoursData?.total_recorded_hours || 0} hrs
          </div>
          <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400">
            <span>Regular: <b className="text-slate-700">{hoursData?.regular_hours || 0}h</b></span>
            <span>Extra: <b className="text-blue-600">{hoursData?.extra_shift_hours || 0}h</b></span>
            <span>OT: <b className="text-purple-600">{hoursData?.eligible_ot_hours || 0}h</b></span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Workforce</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-800">
            {headcountData?.total_employees || 0} workers
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Across 10 spinning mill departments</p>
        </div>
      </div>

      {/* Department Breakdown Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800">Department Workforce & Headcount Distribution</h3>
          <span className="text-xs text-slate-400">Audit report</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="px-6 py-3">Department Name</th>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3 text-right">Active Operators</th>
                <th className="px-4 py-3 text-right">Inactive / Exited</th>
                <th className="px-4 py-3 text-right">Total Headcount</th>
                <th className="px-6 py-3">Deployment Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {headcountData?.by_department?.map((d: any) => {
                const total = headcountData.total_employees || 1;
                const pct = Math.round((d.total_count / total) * 100);
                return (
                  <tr key={d.code} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-3 font-semibold text-slate-800">{d.department}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{d.code}</td>
                    <td className="px-4 py-3 text-right font-mono text-emerald-700 font-bold">{d.active_count}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-400">{d.inactive_count}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">{d.total_count}</td>
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-24 bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div className="bg-blue-600 h-full rounded-full" style={{ width: `${pct}%` }}></div>
                        </div>
                        <span className="text-[11px] font-mono text-slate-600">{pct}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

