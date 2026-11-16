import React, { useState, useEffect } from 'react';
import { Award, Plus, CheckCircle, Gift, DollarSign } from 'lucide-react';
import { api } from '../../services/api';
import { BonusScheme, BonusRecord, Employee } from '../../types';

export const BonusPage: React.FC = () => {
  const [schemes, setSchemes] = useState<BonusScheme[]>([]);
  const [records, setRecords] = useState<BonusRecord[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  // Grant Modal
  const [showGrantModal, setShowGrantModal] = useState(false);
  const [empId, setEmpId] = useState<number>(0);
  const [bonusName, setBonusName] = useState('Monthly Full Attendance Bonus');
  const [amount, setAmount] = useState<number>(1500);
  const [month, setMonth] = useState('2026-11');

  const loadData = async () => {
    try {
      setLoading(true);
      const [schemesRes, recordsRes, empRes] = await Promise.all([
        api.getBonusSchemes(),
        api.getBonusRecords(),
        api.getEmployees()
      ]);
      setSchemes(schemesRes);
      setRecords(recordsRes);
      setEmployees(empRes);
      if (empRes.length > 0 && empId === 0) setEmpId(empRes[0].id);
    } catch (err) {
      console.error('Failed to load bonuses:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.grantBonus({
        employee_id: empId,
        bonus_name: bonusName,
        amount: amount,
        payout_month: month
      });
      setShowGrantModal(false);
      loadData();
    } catch (err: any) {
      alert(`Failed to grant bonus: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Award className="w-4 h-4 text-blue-600" />
            Bonus Schemes & Operator Incentives
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">Approved bonus disbursements are automatically included in payroll gross calculations</p>
        </div>

        <button
          onClick={() => setShowGrantModal(true)}
          className="flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Grant Bonus / Incentive</span>
        </button>
      </div>

      {/* Schemes Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {schemes.map((s) => (
          <div key={s.id} className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded font-mono">
                {s.bonus_type}
              </span>
              <span className="text-sm font-bold text-slate-800">INR {s.flat_amount}</span>
            </div>
            <h4 className="font-bold text-slate-800 text-sm mt-3">{s.name}</h4>
            <p className="text-xs text-slate-500 mt-1">Requires at least {s.min_attendance_days} days attendance in billing month</p>
          </div>
        ))}
      </div>

      {/* Records Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800">Bonus & Incentive Disbursement Register</h3>
          <span className="text-xs text-slate-400">{records.length} Grants</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="px-6 py-3">Emp ID</th>
                <th className="px-4 py-3">Employee Name</th>
                <th className="px-4 py-3">Incentive Scheme</th>
                <th className="px-4 py-3 font-mono">Payout Month</th>
                <th className="px-4 py-3 text-right">Amount (INR)</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                    No bonus grants recorded. Use "Grant Bonus / Incentive" to issue attendance bonuses.
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-3 font-bold font-mono text-blue-700">{r.employee_code}</td>
                    <td className="px-4 py-3 text-slate-900">{r.employee_name}</td>
                    <td className="px-4 py-3 text-slate-700">{r.bonus_name}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{r.payout_month}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">INR {r.amount}</td>
                    <td className="px-6 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Grant Modal */}
      {showGrantModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 text-sm">Grant Operator Bonus</h3>
              <button onClick={() => setShowGrantModal(false)} className="text-slate-400 hover:text-slate-600">&times;</button>
            </div>
            <form onSubmit={handleGrant} className="p-6 space-y-3">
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

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Bonus Scheme Name</label>
                <input
                  type="text"
                  value={bonusName}
                  onChange={(e) => setBonusName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Amount (INR)</label>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Payout Month</label>
                  <input
                    type="month"
                    value={month}
                    onChange={(e) => setMonth(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowGrantModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700"
                >
                  Grant Bonus
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

