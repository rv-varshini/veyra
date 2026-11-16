import React, { useState } from 'react';
import { Settings, ShieldCheck, Database, Save, CheckCircle2, History } from 'lucide-react';

export const SettingsPage: React.FC = () => {
  const [gracePeriod, setGracePeriod] = useState(15);
  const [shiftHours, setShiftHours] = useState(12.0);
  const [otMultiplier, setOtMultiplier] = useState(1.5);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-2">
          <Settings className="w-5 h-5 text-blue-600" />
          <h3 className="text-base font-bold text-slate-800">Mill Operational Rules & System Settings</h3>
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Configurable policies for working hours calculation engine, overtime multipliers, and audit logs
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Policy Configuration Form */}
        <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h4 className="text-sm font-bold text-slate-800">Working Hour Engine Policies</h4>
          </div>

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Standard Shift Duration (Hours)
              </label>
              <input
                type="number"
                step="0.5"
                value={shiftHours}
                onChange={(e) => setShiftHours(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono focus:ring-1 focus:ring-blue-500"
              />
              <p className="text-[10px] text-slate-400 mt-0.5">
                Standard duration for mill shifts: Morning (08:00 - 20:00) &amp; Night (20:00 - 08:00)
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Late Arrival Grace Period (Minutes)
              </label>
              <input
                type="number"
                value={gracePeriod}
                onChange={(e) => setGracePeriod(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono focus:ring-1 focus:ring-blue-500"
              />
              <p className="text-[10px] text-slate-400 mt-0.5">Arrivals after this tolerance are marked as LATE</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Overtime Rate Multiplier
              </label>
              <input
                type="number"
                step="0.1"
                value={otMultiplier}
                onChange={(e) => setOtMultiplier(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono focus:ring-1 focus:ring-blue-500"
              />
              <p className="text-[10px] text-slate-400 mt-0.5">Applied to base hourly rate for approved overtime callouts</p>
            </div>

            <div className="pt-2 flex items-center justify-between">
              {saved && (
                <span className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> Policy settings updated!
                </span>
              )}
              <button
                type="submit"
                className="ml-auto flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Policies</span>
              </button>
            </div>
          </form>
        </div>

        {/* Database & Facility Status */}
        <div className="bg-white p-6 rounded-xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
              <Database className="w-4 h-4 text-blue-600" />
              <h4 className="text-sm font-bold text-slate-800">Mill Infrastructure & Environment</h4>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-slate-500">Database Engine:</span>
                <span className="font-mono font-bold text-slate-800">SQLite / PostgreSQL (SQLAlchemy 2.0)</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-slate-500">Backend Server:</span>
                <span className="font-mono font-bold text-emerald-700">FastAPI 0.115 (Production ASGI)</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-slate-500">Spreadsheet Processor:</span>
                <span className="font-mono font-bold text-slate-800">Pandas 2.2 + OpenPyXL 3.1</span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-slate-500">PDF Payslip Engine:</span>
                <span className="font-mono font-bold text-slate-800">ReportLab 5.1 (A4 Official)</span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 text-[11px] text-slate-400 text-center">
            MillCore Spinning Mill HRMS &bull; Version 1.0.0 Enterprise
          </div>
        </div>
      </div>
    </div>
  );
};

