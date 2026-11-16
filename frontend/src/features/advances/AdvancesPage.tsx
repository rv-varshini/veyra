import React, { useState, useEffect } from 'react';
import { Wallet, Plus, CheckCircle, AlertCircle, DollarSign, Calendar } from 'lucide-react';
import { api } from '../../services/api';
import { LoanAdvance, Employee } from '../../types';

export const AdvancesPage: React.FC = () => {
  const [advances, setAdvances] = useState<LoanAdvance[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  // Issue Modal
  const [showModal, setShowModal] = useState(false);
  const [empId, setEmpId] = useState<number>(0);
  const [amount, setAmount] = useState<number>(5000);
  const [monthlyDed, setMonthlyDed] = useState<number>(1000);
  const [purpose, setPurpose] = useState('Festival Advance (Deepavali)');

  const loadData = async () => {
    try {
      setLoading(true);
      const [advRes, empRes] = await Promise.all([
        api.getAdvances(),
        api.getEmployees()
      ]);
      setAdvances(advRes);
      setEmployees(empRes);
      if (empRes.length > 0 && empId === 0) setEmpId(empRes[0].id);
    } catch (err) {
      console.error('Failed to load advances:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.issueAdvance({
        employee_id: empId,
        amount_issued: amount,
        monthly_deduction: monthlyDed,
        purpose: purpose
      });
      setShowModal(false);
      loadData();
    } catch (err: any) {
      alert(`Advance issuance failed: ${err.message}`);
    }
  };

  const totalDisbursed = advances.reduce((sum, a) => sum + a.amount_issued, 0);
  const totalRecovered = advances.reduce((sum, a) => sum + a.recovered_amount, 0);
  const totalOutstanding = advances.reduce((sum, a) => sum + a.outstanding_balance, 0);

  return (
    <div className="space-y-6">
      {/* Header Info Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-blue-600" />
            Worker Loan & Festival Advance Management
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Monthly deductions are automatically calculated and deducted during payroll generation
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Disburse Advance</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Disbursed</span>
          <div className="mt-2 text-xl font-bold text-slate-800">INR {totalDisbursed.toLocaleString()}</div>
          <p className="text-[11px] text-slate-400 mt-1">Cumulative loans and advances</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Recovered via Payroll</span>
          <div className="mt-2 text-xl font-bold text-emerald-700">INR {totalRecovered.toLocaleString()}</div>
          <p className="text-[11px] text-slate-400 mt-1">Deducted from approved payrolls</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm border-l-4 border-l-amber-500">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Outstanding Balance</span>
          <div className="mt-2 text-xl font-bold text-amber-700">INR {totalOutstanding.toLocaleString()}</div>
          <p className="text-[11px] text-slate-400 mt-1">Pending recovery from future wages</p>
        </div>
      </div>

      {/* Advances Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800">Active Worker Advances</h3>
          <span className="text-xs text-slate-400">{advances.length} Active Records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="px-6 py-3">Emp ID</th>
                <th className="px-4 py-3">Worker Name</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Issue Date</th>
                <th className="px-4 py-3 text-right">Issued Amount</th>
                <th className="px-4 py-3 text-right">Monthly Recovery</th>
                <th className="px-4 py-3 text-right">Recovered</th>
                <th className="px-4 py-3 text-right">Balance Due</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono font-medium">
              {advances.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-8 text-center text-slate-400 font-sans">
                    No active loan advances recorded.
                  </td>
                </tr>
              ) : (
                advances.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-3 font-bold text-blue-700">{a.employee_code}</td>
                    <td className="px-4 py-3 font-sans text-slate-900">{a.employee_name}</td>
                    <td className="px-4 py-3 font-sans text-slate-600">{a.purpose}</td>
                    <td className="px-4 py-3 text-slate-600">{a.issued_date}</td>
                    <td className="px-4 py-3 text-right text-slate-800">INR {a.amount_issued.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-slate-600">INR {a.monthly_deduction.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">INR {a.recovered_amount.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right font-bold text-amber-700">INR {a.outstanding_balance.toLocaleString()}</td>
                    <td className="px-6 py-3 font-sans">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        a.status === 'ACTIVE' ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-emerald-50 text-emerald-800'
                      }`}>
                        {a.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Issue Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-sm">Disburse Worker Advance</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">&times;</button>
            </div>
            <form onSubmit={handleIssueSubmit} className="p-6 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Worker</label>
                <select
                  value={empId}
                  onChange={(e) => setEmpId(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>{emp.employee_id} - {emp.first_name} {emp.last_name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Advance Amount (INR)</label>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Monthly Deduction</label>
                  <input
                    type="number"
                    value={monthlyDed}
                    onChange={(e) => setMonthlyDed(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Purpose / Reason</label>
                <input
                  type="text"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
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
                  Confirm Disbursement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

