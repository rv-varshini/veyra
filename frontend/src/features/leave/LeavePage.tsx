import React, { useState, useEffect } from 'react';
import {
  CalendarOff, Plus, CheckCircle, XCircle, Clock, Calendar, AlertTriangle, ShieldAlert, FileText
} from 'lucide-react';
import { api } from '../../services/api';
import { LeaveApplication, LeaveType, Employee } from '../../types';

export const LeavePage: React.FC = () => {
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  // Apply Modal
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [empId, setEmpId] = useState<number>(0);
  const [typeId, setTypeId] = useState<number>(1);
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [days, setDays] = useState(1);
  const [reason, setReason] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      const [appRes, typeRes, empRes] = await Promise.all([
        api.getLeaveApplications(),
        api.getLeaveTypes(),
        api.getEmployees()
      ]);
      setApplications(appRes);
      setLeaveTypes(typeRes);
      setEmployees(empRes);
      if (empRes.length > 0 && empId === 0) setEmpId(empRes[0].id);
      if (typeRes.length > 0 && typeId === 1) setTypeId(typeRes[0].id);
    } catch (err) {
      console.error('Failed to load leaves:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.applyLeave({
        employee_id: empId,
        leave_type_id: typeId,
        start_date: startDate,
        end_date: endDate,
        total_days: days,
        reason: reason
      });
      setShowApplyModal(false);
      setReason('');
      loadData();
    } catch (err: any) {
      alert(`Leave application failed: ${err.message}`);
    }
  };

  const handleAction = async (id: number, action: 'APPROVE' | 'REJECT') => {
    try {
      await api.actionLeave(id, action);
      loadData();
    } catch (err: any) {
      alert(`Action failed: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Mill Policy Notice Banner */}
      <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border-l-4 border-l-amber-500 p-4 rounded-xl border border-amber-200/80 shadow-xs flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-amber-100 text-amber-800 rounded-lg flex-shrink-0 mt-0.5">
            <ShieldAlert className="w-5 h-5 text-amber-700" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider">
              🏭 Spinning Mill Operational Policy: Zero Paid Leave
            </h4>
            <p className="text-xs text-amber-800 mt-1 max-w-3xl leading-relaxed">
              In accordance with spinning mill workforce standards, <b>all worker leaves are classified as Leave Without Pay (LWP)</b>.
              Approved leave applications excuse the absence and preserve attendance audit compliance, but <b>zero wages are disbursed</b> for leave days (automatically deducted from monthly payable days in payroll).
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowApplyModal(true)}
          className="flex-shrink-0 flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Record Unpaid Leave</span>
        </button>
      </div>

      {/* Leave Types Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {leaveTypes.map((lt) => (
          <div key={lt.id} className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm hover:border-amber-200 transition-all">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded font-mono">
                {lt.code}
              </span>
              <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded uppercase">
                Unpaid (LWP)
              </span>
            </div>
            <h4 className="font-bold text-slate-800 text-xs mt-2">{lt.name}</h4>
            <p className="text-[11px] text-rose-500 mt-1 font-medium">0 Paid Days &bull; Loss of Pay (LOP)</p>
          </div>
        ))}
      </div>

      {/* Applications Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Unpaid Leave Records &amp; Absence Requests</h3>
            <p className="text-[11px] text-slate-400 mt-0.5">Approved leaves update attendance register with status LEAVE (Unpaid)</p>
          </div>
          <span className="text-xs text-slate-400 font-mono">{applications.length} Requests</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="px-6 py-3">Employee</th>
                <th className="px-4 py-3">Absence Classification</th>
                <th className="px-4 py-3">Dates</th>
                <th className="px-4 py-3">Duration (Unpaid)</th>
                <th className="px-4 py-3">Reason / Justification</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {applications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-400">
                    No leave or absence records recorded.
                  </td>
                </tr>
              ) : (
                applications.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-3">
                      <div className="text-slate-900 font-semibold">{app.employee_name}</div>
                      <span className="text-[10px] text-blue-600 font-mono">{app.employee_code}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-700">{app.leave_type_name}</div>
                      <span className="text-[10px] font-bold text-amber-700">Unpaid / LWP</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600">{app.start_date} &rarr; {app.end_date}</td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-800">
                      {app.total_days} days <span className="text-[10px] text-rose-500 font-normal">(-{app.total_days} paid days)</span>
                    </td>
                    <td className="px-4 py-3 text-slate-500 max-w-xs truncate">{app.reason || '-'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        app.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        app.status === 'REJECTED' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                        'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {app.status === 'APPROVED' ? 'APPROVED (UNPAID)' : app.status}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-right space-x-2">
                      {app.status === 'PENDING' && (
                        <>
                          <button
                            onClick={() => handleAction(app.id, 'APPROVE')}
                            className="px-2 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[11px] font-semibold hover:bg-emerald-100"
                          >
                            Approve LWP
                          </button>
                          <button
                            onClick={() => handleAction(app.id, 'REJECT')}
                            className="px-2 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold hover:bg-rose-100"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {app.status === 'APPROVED' && (
                        <span className="text-[10px] text-emerald-600 font-semibold flex items-center justify-end gap-1">
                          <CheckCircle className="w-3.5 h-3.5" /> Logged as Unpaid
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Apply Leave Modal */}
      {showApplyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-800 text-sm">Record Worker Leave (Unpaid / LWP)</h3>
                <p className="text-[11px] text-amber-600 font-medium">Mill Policy: Strictly Unpaid Leave</p>
              </div>
              <button onClick={() => setShowApplyModal(false)} className="text-slate-400 hover:text-slate-600">&times;</button>
            </div>

            <form onSubmit={handleApply} className="p-6 space-y-3.5">
              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <span>
                  <b>Notice:</b> This leave will be recorded as <b>Leave Without Pay (LWP)</b>. Approved days will be deducted from the worker's payable days in monthly payroll calculation.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Worker *</label>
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
                <label className="block text-xs font-semibold text-slate-600 mb-1">Absence Classification *</label>
                <select
                  value={typeId}
                  onChange={(e) => setTypeId(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {leaveTypes.map((lt) => (
                    <option key={lt.id} value={lt.id}>{lt.name} (Unpaid / LWP)</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">End Date</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Total Unpaid Days</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Absence Reason</label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Village temple festival, Personal emergency"
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowApplyModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 shadow-xs"
                >
                  Submit Unpaid Leave
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
