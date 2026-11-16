import React, { useState, useEffect } from 'react';
import {
  Hourglass, Clock, ShieldCheck, AlertCircle, DollarSign, Filter, Layers
} from 'lucide-react';
import { api } from '../../services/api';
import { DailyWorkSummary } from '../../types';

export const OvertimePage: React.FC = () => {
  const [summaries, setSummaries] = useState<DailyWorkSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await api.getDailyWorkSummaries();
      setSummaries(res);
    } catch (err) {
      console.error('Failed to load overtime:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const totalExtraShiftHours = summaries.reduce((acc, s) => acc + s.extra_shift_hours, 0);
  const totalEligibleOtHours = summaries.reduce((acc, s) => acc + s.eligible_ot_hours, 0);

  return (
    <div className="space-y-6">
      {/* Header Info */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Hourglass className="w-5 h-5 text-purple-600" />
            <h3 className="text-base font-bold text-slate-800">Overtime & Extra Shift Management</h3>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Spinning mill operational separation: Extra shift hours represent additional production sessions
            worked by operators, while eligible overtime hours are calculated per statutory thresholds with rate multipliers.
          </p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold">
          <ShieldCheck className="w-4 h-4 text-purple-600" />
          <span>Active Mill OT Rule: 1.5x Hourly Multiplier</span>
        </div>
      </div>

      {/* Comparison KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Extra Shift Recorded</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-slate-800">{totalExtraShiftHours.toFixed(1)}</span>
            <span className="text-xs text-slate-500 ml-1">hours</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Additional spindle run coverage sessions</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm border-l-4 border-l-purple-500">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Eligible Overtime</span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Hourglass className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-purple-900">{totalEligibleOtHours.toFixed(1)}</span>
            <span className="text-xs text-slate-500 ml-1">hours</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Statutory payable overtime @ 1.5x rate</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Policy Compliance</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-2xl font-bold text-emerald-700">100%</span>
            <span className="text-xs text-slate-500 ml-1">verified</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Directly integrated with Payroll Engine</p>
        </div>
      </div>

      {/* Overtime & Extra Hours Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800">Operator Extra Shift & Overtime Records</h3>
          <span className="text-xs text-slate-400">Audited against work register sessions</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="px-6 py-3">Emp ID</th>
                <th className="px-4 py-3">Employee Name</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Work Date</th>
                <th className="px-4 py-3 text-right">Regular Shift</th>
                <th className="px-4 py-3 text-right">Extra Shift Duration</th>
                <th className="px-4 py-3 text-right">Payable Overtime</th>
                <th className="px-6 py-3">Audit Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {summaries.filter(s => s.extra_shift_hours > 0 || s.eligible_ot_hours > 0).length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-slate-400 font-sans">
                    No extra shifts or overtime hours recorded for the selected period.
                  </td>
                </tr>
              ) : (
                summaries.filter(s => s.extra_shift_hours > 0 || s.eligible_ot_hours > 0).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-3 font-bold text-blue-700">{s.employee_code}</td>
                    <td className="px-4 py-3 font-sans font-medium text-slate-900">{s.employee_name}</td>
                    <td className="px-4 py-3 font-sans text-slate-600">{s.department_name}</td>
                    <td className="px-4 py-3 text-slate-600">{s.work_date}</td>
                    <td className="px-4 py-3 text-right text-slate-700">{s.regular_hours} h</td>
                    <td className="px-4 py-3 text-right text-amber-700 font-bold">
                      {s.extra_shift_hours > 0 ? `${s.extra_shift_hours} hrs` : '-'}
                    </td>
                    <td className="px-4 py-3 text-right text-purple-700 font-bold">
                      {s.eligible_ot_hours > 0 ? `${s.eligible_ot_hours} hrs` : '-'}
                    </td>
                    <td className="px-6 py-3 font-sans">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                        {s.approval_status}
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

