import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { api } from '../../services/api';
import { RosterResponse, RosterRow, RosterStatus } from '../../types';

/* ---------- dates & times ---------- */

export const toISODate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return toISODate(d);
};

export const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
  });

export const clock = (t: string | null | undefined, use24h: boolean) => {
  if (!t) return '—';
  const [hh, mm = '00'] = t.split(':');
  if (use24h) return `${hh.padStart(2, '0')}:${mm.slice(0, 2)}`;
  let h = parseInt(hh, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${mm.slice(0, 2)} ${ampm}`;
};

/* ---------- data ---------- */

export function useRoster(date: string, shiftCode: string) {
  const [data, setData] = useState<RosterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const req = useRef(0);

  const reload = useCallback(async () => {
    const id = ++req.current;
    try {
      setLoading(true);
      setError('');
      const res = await api.getRoster(date, shiftCode);
      if (id === req.current) setData(res);
    } catch (err: any) {
      if (id === req.current) setError(err?.message || 'Unable to load the roster.');
    } finally {
      if (id === req.current) setLoading(false);
    }
  }, [date, shiftCode]);

  useEffect(() => { reload(); }, [reload]);

  return { data, loading, error, reload };
}

/* ---------- status ---------- */

export const STATUS_META: Record<RosterStatus, { label: string; dot: string; text: string }> = {
  PRESENT:       { label: 'Present',          dot: 'bg-emerald-500', text: 'text-emerald-700' },
  ABSENT:        { label: 'Absent',           dot: 'bg-red-500',     text: 'text-red-700' },
  ON_LEAVE:      { label: 'On leave',         dot: 'bg-amber-500',   text: 'text-amber-700' },
  LEAVE_PENDING: { label: 'Leave pending',    dot: 'bg-blue-500',    text: 'text-blue-700' },
  NOT_STARTED:   { label: 'Shift not started', dot: 'bg-slate-300',  text: 'text-slate-500' },
  SCHEDULED:     { label: 'Scheduled',        dot: 'bg-blue-400',    text: 'text-blue-700' },
  OFF:           { label: 'Day off',          dot: 'bg-slate-300',   text: 'text-slate-500' },
  UNASSIGNED:    { label: 'No shift assigned', dot: 'bg-slate-300',  text: 'text-slate-500' },
};

export const StatusMark: React.FC<{ row: Pick<RosterRow, 'status' | 'absence_source'> }> = ({ row }) => {
  const m = STATUS_META[row.status];
  return (
    <span className={`inline-flex items-center gap-1.5 font-medium ${m.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${m.dot}`} />
      {m.label}
      {row.status === 'ABSENT' && row.absence_source === 'AUTO' && (
        <span className="font-normal text-slate-400">(no record)</span>
      )}
    </span>
  );
};

/* ---------- shared UI ---------- */

export const DateNav: React.FC<{ date: string; today: string; onChange: (d: string) => void }> = ({ date, today, onChange }) => (
  <>
    <div className="inline-flex items-center rounded-md border border-slate-300 bg-white">
      <button type="button" onClick={() => onChange(addDays(date, -1))}
        className="px-2 py-1.5 text-slate-600 hover:bg-slate-50 rounded-l-md" aria-label="Previous day">
        <ChevronLeft className="w-4 h-4" />
      </button>
      <input type="date" value={date} aria-label="Date"
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="px-2 py-1.5 text-xs font-medium text-slate-800 border-x border-slate-300 focus:outline-none focus:bg-slate-50" />
      <button type="button" onClick={() => onChange(addDays(date, 1))}
        className="px-2 py-1.5 text-slate-600 hover:bg-slate-50 rounded-r-md" aria-label="Next day">
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
    <button type="button" onClick={() => onChange(today)} disabled={date === today}
      className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
      Today
    </button>
  </>
);

export const StatStrip: React.FC<{ items: { label: string; value: React.ReactNode; tone?: string }[] }> = ({ items }) => (
  <section className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 md:grid-cols-5 divide-x divide-slate-200">
    {items.map((k) => (
      <div key={k.label} className="px-5 py-3.5">
        <div className="text-xs text-slate-500">{k.label}</div>
        <div className={`mt-1 text-xl font-semibold tabular-nums ${k.tone ?? 'text-slate-900'}`}>{k.value}</div>
      </div>
    ))}
  </section>
);

export const SearchBox: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <div className="relative">
    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
    <input type="text" placeholder="Search name or ID" value={value} onChange={(e) => onChange(e.target.value)}
      className="pl-8 pr-3 py-1.5 w-52 text-xs border border-slate-300 rounded-md bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500" />
  </div>
);

export const selectCls =
  'px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30';

export const SkeletonRows: React.FC<{ cols: number; rows?: number }> = ({ cols, rows = 6 }) => (
  <>
    {Array.from({ length: rows }).map((_, i) => (
      <tr key={i}><td colSpan={cols} className="px-5 py-3"><div className="h-3 rounded bg-slate-100 animate-pulse" /></td></tr>
    ))}
  </>
);

export const downloadCsv = (filename: string, head: string[], lines: (string | number | null | undefined)[][]) => {
  const q = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const blob = new Blob([[head, ...lines].map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
};

/* Shows the real error instead of a blank screen */
export class PageBoundary extends React.Component<{ children: React.ReactNode }, { err: any }> {
  state = { err: null as any };
  static getDerivedStateFromError(err: any) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="bg-white border border-red-200 rounded-lg p-5 text-xs">
        <div className="text-sm font-semibold text-red-700">This page hit an error</div>
        <pre className="mt-2 whitespace-pre-wrap text-slate-600">{String(this.state.err?.message ?? this.state.err)}</pre>
      </div>
    );
  }
}
