import React, { useEffect, useMemo, useState } from 'react';
import { Download, Info, Plus, X } from 'lucide-react';
import { api } from '../../services/api';
import { Employee, LeaveApplication, LeaveType, RosterStatus } from '../../types';
import {
  useRoster, toISODate, addDays, longDate, STATUS_META, StatusMark, DateNav, StatStrip,
  SearchBox, selectCls, SkeletonRows, downloadCsv, PageBoundary,
} from '../roster/rosterShared';

const OUT: RosterStatus[] = ['ABSENT', 'ON_LEAVE', 'LEAVE_PENDING'];
const REQUEST_STYLE: Record<string, string> = { APPROVED: 'text-emerald-700', REJECTED: 'text-red-700', PENDING: 'text-blue-700' };
const inputCls = 'w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500';

const daysBetween = (a: string, b: string) =>
  Math.max(1, Math.round((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 86400000) + 1);

const LeavePageInner: React.FC = () => {
  const today = toISODate(new Date());
  const [tab, setTab] = useState<'DAILY' | 'REQUESTS'>('DAILY');
  const [date, setDate] = useState(today);
  const [shiftSel, setShiftSel] = useState('CURRENT');
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | RosterStatus>('ALL');
  const [requestFilter, setRequestFilter] = useState('ALL');

  const { data, loading, error, reload } = useRoster(date, shiftSel);

  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [reqLoading, setReqLoading] = useState(true);

  const loadRequests = async () => {
    try {
      setReqLoading(true);
      const [a, t, e] = await Promise.all([api.getLeaveApplications(), api.getLeaveTypes(), api.getEmployees()]);
      setApplications(a); setLeaveTypes(t); setEmployees(e);
    } catch (err) { console.error('Failed to load leave data:', err); }
    finally { setReqLoading(false); }
  };
  useEffect(() => { loadRequests(); }, []);

  /* roster-derived */
  const activeCode = data?.shift_code ?? shiftSel;
  const sum = data?.summary;
  const outRows = useMemo(() => (data?.rows ?? []).filter((r) => OUT.includes(r.status)), [data]);
  const departments = useMemo(
    () => ['ALL', ...Array.from(new Set(outRows.map((r) => r.department).filter(Boolean) as string[])).sort()],
    [outRows]
  );
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return outRows.filter(
      (r) =>
        (dept === 'ALL' || r.department === dept) &&
        (statusFilter === 'ALL' || r.status === statusFilter) &&
        (!q || r.name.toLowerCase().includes(q) || r.employee_code.toLowerCase().includes(q))
    );
  }, [outRows, search, dept, statusFilter]);

  const visibleRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter(
      (a) =>
        (requestFilter === 'ALL' || a.status === requestFilter) &&
        (!q || (a.employee_name ?? '').toLowerCase().includes(q) || (a.employee_code ?? '').toLowerCase().includes(q))
    );
  }, [applications, search, requestFilter]);
  const pendingCount = applications.filter((a) => a.status === 'PENDING').length;

  /* actions */
  const handleAction = async (id: number, action: 'APPROVE' | 'REJECT') => {
    try { await api.actionLeave(id, action); await loadRequests(); reload(); }
    catch (err: any) { alert(`Action failed: ${err.message}`); }
  };

  const [showApply, setShowApply] = useState(false);
  const [empId, setEmpId] = useState(0);
  const [typeId, setTypeId] = useState(0);
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [days, setDays] = useState(1);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (endDate < startDate) setEndDate(startDate); else setDays(daysBetween(startDate, endDate));
  }, [startDate, endDate]);

  const openApply = () => {
    setStartDate(date); setEndDate(date);
    if (!empId && employees[0]) setEmpId(employees[0].id);
    if (!typeId && leaveTypes[0]) setTypeId(leaveTypes[0].id);
    setShowApply(true);
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.applyLeave({ employee_id: empId, leave_type_id: typeId, start_date: startDate, end_date: endDate, total_days: days, reason });
      setShowApply(false); setReason('');
      await loadRequests(); reload();
    } catch (err: any) { alert(`Leave application failed: ${err.message}`); }
    finally { setSaving(false); }
  };

  const exportCsv = () =>
    downloadCsv(`absentees-${activeCode}-${date}.csv`,
      ['Employee ID', 'Name', 'Department', 'Shift', 'Status', 'Leave type', 'Period', 'Reason'],
      visible.map((r) => [r.employee_code, r.name, r.department, r.shift_code,
        STATUS_META[r.status].label + (r.absence_source === 'AUTO' ? ' (no record)' : ''),
        r.leave_type, r.leave_period ?? date, r.leave_reason ?? r.remarks]));

  return (
    <div className="space-y-5 text-slate-800">
      <section className="bg-white border border-slate-200 rounded-lg">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">Leave and absence</h2>
            <p className="text-xs text-slate-500 mt-1">{longDate(date)}{date === today && ' (today)'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tab === 'DAILY' && (
              <>
                <select value={activeCode} onChange={(e) => { setShiftSel(e.target.value); setDept('ALL'); }}
                  className={`${selectCls} font-medium`} aria-label="Shift">
                  <option value="ALL">All shifts</option>
                  {(data?.shifts ?? []).map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                  {(data?.counts.UNASSIGNED ?? 0) > 0 && <option value="UNASSIGNED">No shift</option>}
                </select>
                <DateNav date={date} today={today} onChange={setDate} />
                <button type="button" onClick={exportCsv} disabled={visible.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </>
            )}
            <button type="button" onClick={openApply}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800">
              <Plus className="w-3.5 h-3.5" /> Record leave
            </button>
          </div>
        </div>
        <div className="px-3 border-t border-slate-200 flex items-center gap-1" role="tablist">
          {([['DAILY', 'Daily absentees', outRows.length], ['REQUESTS', 'Leave requests', pendingCount]] as const).map(([id, label, badge]) => (
            <button key={id} role="tab" aria-selected={tab === id} type="button" onClick={() => { setTab(id); setSearch(''); }}
              className={`relative px-3 py-3 text-xs font-medium ${tab === id ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'}`}>
              {label}
              {badge > 0 && <span className={`ml-1.5 tabular-nums ${id === 'REQUESTS' ? 'text-blue-600 font-semibold' : 'text-slate-400'}`}>{badge}</span>}
              {tab === id && <span className="absolute left-3 right-3 -bottom-px h-0.5 bg-blue-600" />}
            </button>
          ))}
        </div>
      </section>

      <div className="flex items-start gap-2 text-xs text-slate-500 px-1">
        <Info className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
        <p>Mill policy: all leave is unpaid (LWP). Approved leave excuses the absence and the days are deducted from payable days in payroll.</p>
      </div>

      {tab === 'DAILY' ? (
        <>
          <StatStrip items={[
            { label: 'Total out', value: sum ? sum.ABSENT + sum.ON_LEAVE + sum.LEAVE_PENDING : '—' },
            { label: 'On approved leave', value: sum?.ON_LEAVE ?? '—', tone: 'text-amber-700' },
            { label: 'Leave pending', value: sum?.LEAVE_PENDING ?? '—', tone: 'text-blue-700' },
            { label: 'Absent, no leave', value: sum?.ABSENT ?? '—', tone: 'text-red-700' },
            { label: `Of ${sum?.rostered ?? 0} rostered`, value: sum && sum.rostered ? `${(((sum.ABSENT + sum.ON_LEAVE + sum.LEAVE_PENDING) / sum.rostered) * 100).toFixed(1)}%` : '—' },
          ]} />

          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">Workers out on {longDate(date)}</h3>
              <div className="flex flex-wrap items-center gap-2">
                <SearchBox value={search} onChange={setSearch} />
                <select value={dept} onChange={(e) => setDept(e.target.value)} className={selectCls} aria-label="Department">
                  {departments.map((d) => <option key={d} value={d}>{d === 'ALL' ? 'All departments' : d}</option>)}
                </select>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} className={selectCls} aria-label="Type">
                  <option value="ALL">All types</option>
                  {OUT.map((k) => <option key={k} value={k}>{STATUS_META[k].label}</option>)}
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    {['Employee', 'Department', 'Shift', 'Status', 'Leave type', 'Period', 'Reason'].map((h, i) => (
                      <th key={h} className={`py-2.5 font-medium ${i === 0 ? 'px-5' : 'px-4'}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && !data ? <SkeletonRows cols={7} /> : error ? (
                    <tr><td colSpan={7} className="px-5 py-12 text-center">
                      <div className="text-sm font-medium text-red-700">{error}</div>
                      <button type="button" onClick={reload} className="mt-3 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50">Retry</button>
                    </td></tr>
                  ) : visible.length === 0 ? (
                    <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                      {data?.is_future ? 'No leave is booked for this date.' : 'No absences or leave for this shift on this date.'}
                    </td></tr>
                  ) : visible.map((r) => (
                    <tr key={r.employee_pk} className="hover:bg-slate-50/70">
                      <td className="px-5 py-2.5">
                        <div className="font-medium text-slate-900">{r.name}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">{r.employee_code}</div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{r.department ?? '—'}</td>
                      <td className="px-4 py-2.5 text-slate-600">{r.shift_code ?? '—'}</td>
                      <td className="px-4 py-2.5"><StatusMark row={r} /></td>
                      <td className="px-4 py-2.5 text-slate-600">{r.leave_type ?? '—'}</td>
                      <td className="px-4 py-2.5 text-slate-600 tabular-nums">{r.leave_period ?? date}</td>
                      <td className="px-4 py-2.5 text-slate-500 max-w-xs truncate">{r.leave_reason ?? r.remarks ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Leave requests</h3>
              <p className="text-xs text-slate-500 mt-0.5">Approved requests are written to the attendance register as LEAVE.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SearchBox value={search} onChange={setSearch} />
              <select value={requestFilter} onChange={(e) => setRequestFilter(e.target.value)} className={selectCls} aria-label="Status">
                <option value="ALL">All statuses</option><option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  {['Employee', 'Leave type', 'Dates', 'Days (unpaid)', 'Reason', 'Status', 'Action'].map((h, i) => (
                    <th key={h} className={`py-2.5 font-medium ${i === 0 ? 'px-5' : 'px-4'} ${i === 6 ? 'text-right' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reqLoading ? <SkeletonRows cols={7} /> : visibleRequests.length === 0 ? (
                  <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-500">No leave requests match the current filters.</td></tr>
                ) : visibleRequests.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-2.5">
                      <div className="font-medium text-slate-900">{a.employee_name}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">{a.employee_code}</div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{a.leave_type_name}</td>
                    <td className="px-4 py-2.5 text-slate-600 tabular-nums">{a.start_date === a.end_date ? a.start_date : `${a.start_date} to ${a.end_date}`}</td>
                    <td className="px-4 py-2.5 text-slate-800 tabular-nums">{a.total_days}</td>
                    <td className="px-4 py-2.5 text-slate-500 max-w-xs truncate">{a.reason || '—'}</td>
                    <td className={`px-4 py-2.5 font-medium ${REQUEST_STYLE[a.status] ?? 'text-slate-600'}`}>{a.status.charAt(0) + a.status.slice(1).toLowerCase()}</td>
                    <td className="px-5 py-2.5 text-right whitespace-nowrap">
                      {a.status === 'PENDING' && (
                        <div className="inline-flex gap-2">
                          <button onClick={() => handleAction(a.id, 'APPROVE')} className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800">Approve</button>
                          <button onClick={() => handleAction(a.id, 'REJECT')} className="px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50">Reject</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {showApply && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 max-w-md w-full">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Record leave</h3>
                <p className="text-xs text-slate-500 mt-0.5">Recorded as unpaid leave (LWP).</p>
              </div>
              <button onClick={() => setShowApply(false)} className="text-slate-400 hover:text-slate-600" aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleApply} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Worker</label>
                <select value={empId} onChange={(e) => setEmpId(Number(e.target.value))} className={inputCls}>
                  {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.employee_id} - {emp.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Leave type</label>
                <select value={typeId} onChange={(e) => setTypeId(Number(e.target.value))} className={inputCls}>
                  {leaveTypes.map((lt) => <option key={lt.id} value={lt.id}>{lt.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="block text-xs font-medium text-slate-600 mb-1">From</label>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} /></div>
                <div><label className="block text-xs font-medium text-slate-600 mb-1">To</label>
                  <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} /></div>
                <div><label className="block text-xs font-medium text-slate-600 mb-1">Days</label>
                  <input type="number" step="0.5" min="0.5" value={days} onChange={(e) => setDays(Number(e.target.value))} className={`${inputCls} tabular-nums`} /></div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Reason</label>
                <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Family function, medical appointment" className={inputCls} />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button type="button" onClick={() => setShowApply(false)} className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save leave'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export const LeavePage: React.FC = () => (
  <PageBoundary><LeavePageInner /></PageBoundary>
);
