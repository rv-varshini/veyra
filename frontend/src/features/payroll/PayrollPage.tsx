import React, { useState, useEffect } from 'react';
import {
  CreditCard, DollarSign, Download, CheckCircle, RefreshCw,
  FileText, ShieldCheck, AlertCircle, ArrowUpRight, Lock
} from 'lucide-react';
import { api } from '../../services/api';
import { PayrollRun, PayrollItem } from '../../types';

export const PayrollPage: React.FC = () => {
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [selectedRun, setSelectedRun] = useState<PayrollRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [monthInput, setMonthInput] = useState('2026-11');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApproving, setIsApproving] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await api.getPayrollRuns();
      setRuns(res);
      if (res.length > 0 && !selectedRun) {
        setSelectedRun(res[0]);
      } else if (res.length > 0 && selectedRun) {
        const found = res.find(r => r.id === selectedRun.id);
        if (found) setSelectedRun(found);
      }
    } catch (err) {
      console.error('Failed to load payroll:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleGeneratePayroll = async () => {
    try {
      setIsGenerating(true);
      const run = await api.generatePayrollRun(monthInput);
      await loadData();
      setSelectedRun(run);
    } catch (err: any) {
      alert(`Payroll generation failed: ${err.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleApprovePayroll = async () => {
    if (!selectedRun) return;
    if (!window.confirm(`Approve and lock payroll for ${selectedRun.month_year}? This will deduct advance balances.`)) {
      return;
    }
    try {
      setIsApproving(true);
      await api.approvePayrollRun(selectedRun.id);
      await loadData();
    } catch (err: any) {
      alert(`Approval error: ${err.message}`);
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Controls Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Payroll Month:</span>
            <input
              type="month"
              value={monthInput}
              onChange={(e) => setMonthInput(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
            />
          </div>

          <button
            onClick={handleGeneratePayroll}
            disabled={isGenerating}
            className="flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Computing Hours & Wages...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Calculate Monthly Payroll</span>
              </>
            )}
          </button>
        </div>

        {selectedRun && selectedRun.status !== 'APPROVED' && (
          <button
            onClick={handleApprovePayroll}
            disabled={isApproving}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Approve & Lock Payroll ({selectedRun.month_year})</span>
          </button>
        )}
      </div>

      {/* Summary KPI Cards for Selected Run */}
      {selectedRun ? (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Payroll Cycle</span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-bold text-slate-800">{selectedRun.month_year}</span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                selectedRun.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
              }`}>
                {selectedRun.status}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">{selectedRun.processed_count} Employees Calculated</p>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Gross Wages</span>
            <div className="mt-1">
              <span className="text-xl font-bold text-slate-800">INR {selectedRun.total_gross.toLocaleString()}</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Basic + Allowances + Extra Shifts + OT</p>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Total Deductions</span>
            <div className="mt-1">
              <span className="text-xl font-bold text-rose-600">INR {selectedRun.total_deductions.toLocaleString()}</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Advance Recovery + Statutory PF / ESI</p>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm border-l-4 border-l-emerald-500">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Net Payout</span>
            <div className="mt-1">
              <span className="text-xl font-bold text-emerald-700">INR {selectedRun.total_net.toLocaleString()}</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Approved bank transfer disbursements</p>
          </div>
        </div>
      ) : (
        <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-500">
          No payroll runs generated yet. Click "Calculate Monthly Payroll" to compute wages for {monthInput}.
        </div>
      )}

      {/* Detailed Employee Payroll Table */}
      {selectedRun && (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800">Employee-Wise Wage Register ({selectedRun.month_year})</h3>
              <p className="text-xs text-slate-500">Calculated based on approved working hours and advances</p>
            </div>
            <div className="flex items-center gap-2">
              {runs.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setSelectedRun(r)}
                  className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors ${
                    selectedRun.id === r.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {r.month_year}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
                <tr>
                  <th className="px-4 py-3">Emp ID</th>
                  <th className="px-4 py-3">Employee Name</th>
                  <th className="px-4 py-3 text-right">Payable Days</th>
                  <th className="px-4 py-3 text-right">Regular Hrs</th>
                  <th className="px-4 py-3 text-right">Extra Shifts</th>
                  <th className="px-4 py-3 text-right">OT Hrs</th>
                  <th className="px-4 py-3 text-right">Basic Wages</th>
                  <th className="px-4 py-3 text-right">Gross Earnings</th>
                  <th className="px-4 py-3 text-right">Advance Ded.</th>
                  <th className="px-4 py-3 text-right">Net Payable</th>
                  <th className="px-6 py-3 text-center">Payslip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {selectedRun.items?.map((it) => (
                  <tr key={it.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-bold text-blue-700">{it.employee_code}</td>
                    <td className="px-4 py-3 font-sans font-medium text-slate-900">
                      {it.employee_name}
                      <span className="block text-[10px] text-slate-400 font-mono">{it.department_name}</span>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-700">{it.payable_days} d</td>
                    <td className="px-4 py-3 text-right text-slate-700">{it.regular_hours} h</td>
                    <td className="px-4 py-3 text-right text-blue-600">
                      {it.extra_shift_hours > 0 ? `+${it.extra_shift_hours} h` : '-'}
                    </td>
                    <td className="px-4 py-3 text-right text-purple-600">
                      {it.overtime_hours > 0 ? `${it.overtime_hours} h` : '-'}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-800">INR {it.basic_wage.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">INR {it.gross_earnings.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-rose-600">
                      {it.advance_deduction > 0 ? `-INR ${it.advance_deduction}` : '-'}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">INR {it.net_salary.toLocaleString()}</td>
                    <td className="px-6 py-3 text-center font-sans">
                      <a
                        href={api.getPayslipPdfUrl(it.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded text-[11px] font-semibold transition-colors"
                        title="Download official PDF Payslip"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

