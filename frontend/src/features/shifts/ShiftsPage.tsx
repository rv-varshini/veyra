import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock, Download, Layers, CalendarOff } from 'lucide-react';
import { RosterStatus } from '../../types';
import {
  useRoster, toISODate, longDate, clock, STATUS_META, StatusMark, DateNav, StatStrip,
  SearchBox, selectCls, SkeletonRows, downloadCsv, PageBoundary,
} from '../roster/rosterShared';
import { LeavePage } from '../leave/LeavePage';
import { OvertimePage } from '../overtime/OvertimePage';

const ShiftsPageInner: React.FC = () => {
  const today = toISODate(new Date());
  const [date, setDate] = useState(today);
  const [shiftSel, setShiftSel] = useState('CURRENT'); // opens on the shift running right now
  const [use24h, setUse24h] = useState(false);
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | RosterStatus>('ALL');

  const { data, loading, error, reload } = useRoster(date, shiftSel);

  const activeCode = data?.shift_code ?? shiftSel;
  const activeShift = data?.shifts.find((s) => s.code === activeCode);
  const sum = data?.summary;
  const isFuture = !!data?.is_future;

  const rows = data?.rows ?? [];
  const departments = useMemo(
    () => ['ALL', ...Array.from(new Set(rows.map((r) => r.department).filter(Boolean) as string[])).sort()],
    [rows]
  );
  const statusesPresent = useMemo(() => Array.from(new Set(rows.map((r) => r.status))), [rows]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (dept === 'ALL' || r.department === dept) &&
        (statusFilter === 'ALL' || r.status === statusFilter) &&
        (!q || r.name.toLowerCase().includes(q) || r.employee_code.toLowerCase().includes(q))
    );
  }, [rows, search, dept, statusFilter]);

  const pick = (code: string) => { setShiftSel(code); setDept('ALL'); setStatusFilter('ALL'); };

  const tabs = [
    { code: 'ALL', name: 'All shifts', n: data?.counts.ALL ?? 0 },
    ...(data?.shifts ?? []).map((s) => ({ code: s.code, name: s.name, n: s.headcount })),
    ...((data?.counts.UNASSIGNED ?? 0) > 0 ? [{ code: 'UNASSIGNED', name: 'No shift', n: data!.counts.UNASSIGNED }] : []),
  ];

  const exportCsv = () =>
    downloadCsv(`shift-roster-${activeCode}-${date}.csv`,
      ['Employee ID', 'Name', 'Department', 'Shift', 'In', 'Out', 'Hours', 'Status', 'Remarks'],
      visible.map((r) => [r.employee_code, r.name, r.department, r.shift_code, r.in_time, r.out_time, r.hours,
        STATUS_META[r.status].label + (r.absence_source === 'AUTO' ? ' (no record)' : ''), r.remarks]));

  return (
    <div className="space-y-5 text-slate-800">
      <section className="bg-white border border-slate-200 rounded-lg">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900">
              {activeShift ? activeShift.name : activeCode === 'ALL' ? 'All shifts' : activeCode === 'UNASSIGNED' ? 'Workers without a shift' : 'Shift roster'}
            </h2>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {activeShift
                ? `${clock(activeShift.start_time, use24h)} to ${clock(activeShift.end_time, use24h)}${activeShift.is_overnight ? ' (next day)' : ''}, ${activeShift.duration_hours} hours`
                : 'Everyone on the roster for this date'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DateNav date={date} today={today} onChange={setDate} />
            <div className="inline-flex rounded-md border border-slate-300 overflow-hidden text-xs font-medium">
              {[false, true].map((v) => (
                <button key={String(v)} type="button" onClick={() => setUse24h(v)}
                  className={`px-2.5 py-1.5 ${use24h === v ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>
                  {v ? '24h' : '12h'}
                </button>
              ))}
            </div>
            <button type="button" onClick={exportCsv} disabled={visible.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <div className="px-3 border-t border-slate-200 flex items-center gap-1 overflow-x-auto" role="tablist">
          {tabs.map((t) => {
            const active = activeCode === t.code;
            return (
              <button key={t.code} role="tab" aria-selected={active} type="button" onClick={() => pick(t.code)}
                className={`relative px-3 py-3 text-xs font-medium whitespace-nowrap ${active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'}`}>
                {t.name}<span className="ml-1.5 text-slate-400 tabular-nums">{t.n}</span>
                {active && <span className="absolute left-3 right-3 -bottom-px h-0.5 bg-blue-600" />}
              </button>
            );
          })}
        </div>
      </section>

      <StatStrip items={[
        { label: 'Rostered', value: sum?.rostered ?? '—' },
        isFuture
          ? { label: 'Scheduled', value: sum?.SCHEDULED ?? '—', tone: 'text-blue-700' }
          : { label: 'Present', value: sum?.PRESENT ?? '—', tone: 'text-emerald-700' },
        { label: 'Absent', value: sum?.ABSENT ?? '—', tone: 'text-red-700' },
        { label: 'On leave', value: sum ? sum.ON_LEAVE + sum.LEAVE_PENDING : '—', tone: 'text-amber-700' },
        { label: 'Attendance rate', value: sum?.attendance_rate == null ? '—' : `${sum.attendance_rate}%` },
      ]} />

      {!!sum?.auto_absent && (
        <p className="text-xs text-slate-500 px-1">
          {sum.auto_absent} worker{sum.auto_absent > 1 ? 's are' : ' is'} counted absent because no attendance, work register or leave record exists for this date.
        </p>
      )}

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Workers on duty</h3>
            <p className="text-xs text-slate-500 mt-0.5">{longDate(date)}{date === today && ' (today)'}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox value={search} onChange={setSearch} />
            <select value={dept} onChange={(e) => setDept(e.target.value)} className={selectCls} aria-label="Department">
              {departments.map((d) => <option key={d} value={d}>{d === 'ALL' ? 'All departments' : d}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} className={selectCls} aria-label="Status">
              <option value="ALL">All statuses</option>
              {statusesPresent.map((k) => <option key={k} value={k}>{STATUS_META[k].label}</option>)}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                {['Employee', 'Department', 'Shift', 'In', 'Out', 'Hours', 'Status', 'Remarks'].map((h, i) => (
                  <th key={h} className={`py-2.5 font-medium ${i === 0 ? 'px-5' : 'px-4'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !data ? <SkeletonRows cols={8} /> : error ? (
                <tr><td colSpan={8} className="px-5 py-12 text-center">
                  <div className="text-sm font-medium text-red-700">{error}</div>
                  <button type="button" onClick={reload} className="mt-3 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50">Retry</button>
                </td></tr>
              ) : visible.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-12 text-center text-slate-500">No workers match this shift and these filters.</td></tr>
              ) : visible.map((r) => (
                <tr key={r.employee_pk} className="hover:bg-slate-50/70">
                  <td className="px-5 py-2.5">
                    <div className="font-medium text-slate-900">{r.name}</div>
                    <div className="text-[11px] text-slate-500 tabular-nums">{r.employee_code}</div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{r.department ?? '—'}</td>
                  <td className="px-4 py-2.5 text-slate-600">{r.shift_code ?? '—'}</td>
                  <td className="px-4 py-2.5 text-slate-700 tabular-nums">{clock(r.in_time, use24h)}</td>
                  <td className="px-4 py-2.5 text-slate-700 tabular-nums">{clock(r.out_time, use24h)}</td>
                  <td className="px-4 py-2.5 text-slate-700 tabular-nums">{r.hours ?? '—'}</td>
                  <td className="px-4 py-2.5"><StatusMark row={r} /></td>
                  <td className="px-4 py-2.5 text-slate-500">{r.remarks ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loading && !error && visible.length > 0 && (
          <div className="px-5 py-2.5 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500">
            Showing {visible.length} of {rows.length} workers
          </div>
        )}
      </section>
    </div>
  );
};

interface ShiftsPageProps {
  defaultTab?: 'shifts' | 'leave' | 'overtime';
}

export const ShiftsPage: React.FC<ShiftsPageProps> = ({ defaultTab = 'shifts' }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramTab = searchParams.get('tab') as 'shifts' | 'leave' | 'overtime' | null;
  const [activeTab, setActiveTab] = useState<'shifts' | 'leave' | 'overtime'>(paramTab || defaultTab);

  const handleTabChange = (tab: 'shifts' | 'leave' | 'overtime') => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  return (
    <div className="space-y-6">
      {/* Top Segmented Navigation Tabs */}
      <div className="bg-white p-2 rounded-xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
          <button
            onClick={() => handleTabChange('shifts')}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'shifts'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Shift Management & Roster</span>
          </button>

          <button
            onClick={() => handleTabChange('leave')}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'leave'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarOff className="w-4 h-4" />
            <span>Leave & Absence (LWP)</span>
          </button>

          <button
            onClick={() => handleTabChange('overtime')}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'overtime'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Overtime Management</span>
          </button>
        </div>

        <div className="text-[11px] text-slate-400 font-medium px-3 hidden sm:block">
          Workforce Operations Hub &bull; 2-Shift Model
        </div>
      </div>

      {activeTab === 'shifts' && (
        <PageBoundary><ShiftsPageInner /></PageBoundary>
      )}

      {activeTab === 'leave' && (
        <LeavePage />
      )}

      {activeTab === 'overtime' && (
        <OvertimePage />
      )}
    </div>
  );
};
