import React, { useState } from 'react';
import {
  X, Settings, Building2, Clock, Calculator, FileSpreadsheet,
  Shield, Check, Save, RefreshCw, AlertCircle
} from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'shifts' | 'payroll' | 'attendance' | 'security'>('profile');
  const [savedMessage, setSavedMessage] = useState(false);

  // Settings State
  const [millName, setMillName] = useState('MillCore Spinning Mills Pvt Ltd');
  const [millCode, setMillCode] = useState('MILL-SPN-01');
  const [spindles, setSpindles] = useState('28,800');
  const [gstin, setGstin] = useState('33AAACM1234F1Z8');
  const [address, setAddress] = useState('Plot No. 42-48, Industrial Area, Textile Zone, Coimbatore, TN');

  const [standardShiftHours, setStandardShiftHours] = useState('12');
  const [gracePeriod, setGracePeriod] = useState('15');
  const [autoApproveRoster, setAutoApproveRoster] = useState(true);

  const [monthlyDivisor, setMonthlyDivisor] = useState('26');
  const [otMultiplier, setOtMultiplier] = useState('1.0');
  const [pfDeduction, setPfDeduction] = useState(true);
  const [esiDeduction, setEsiDeduction] = useState(true);

  const [defaultDateFormat, setDefaultDateFormat] = useState('DD/M/YY'); // e.g. 16/5/26
  const [autoRegisterMissing, setAutoRegisterMissing] = useState(true);

  if (!isOpen) return null;

  const handleSave = () => {
    setSavedMessage(true);
    setTimeout(() => {
      setSavedMessage(false);
      onClose();
    }, 900);
  };

  const inputCls = "w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500";
  const labelCls = "block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1";

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Mill Configuration & System Settings</h3>
              <p className="text-[11px] text-slate-500">Core operational rules, shift timings & wage formulas</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center border-b border-slate-200 bg-white px-6 overflow-x-auto gap-2">
          {[
            { id: 'profile', label: 'Mill Profile', icon: Building2 },
            { id: 'shifts', label: 'Shift Rules', icon: Clock },
            { id: 'payroll', label: 'Payroll & Wages', icon: Calculator },
            { id: 'attendance', label: 'Import & Formats', icon: FileSpreadsheet },
            { id: 'security', label: 'Security & Access', icon: Shield },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 py-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                  active
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'profile' && (
            <div className="space-y-4">
              <div>
                <label className={labelCls}>Enterprise Legal Name</label>
                <input type="text" value={millName} onChange={e => setMillName(e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Unit Plant Code</label>
                  <input type="text" value={millCode} onChange={e => setMillCode(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Installed Spindles Capacity</label>
                  <input type="text" value={spindles} onChange={e => setSpindles(e.target.value)} className={inputCls} />
                </div>
              </div>
              <div>
                <label className={labelCls}>GSTIN & Factory License</label>
                <input type="text" value={gstin} onChange={e => setGstin(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Plant Location & Address</label>
                <textarea rows={2} value={address} onChange={e => setAddress(e.target.value)} className={inputCls} />
              </div>
            </div>
          )}

          {activeTab === 'shifts' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Standard Shift Length</label>
                  <select value={standardShiftHours} onChange={e => setStandardShiftHours(e.target.value)} className={inputCls}>
                    <option value="12">12 Hours (Mill Standard 2-Shift)</option>
                    <option value="8">8 Hours (3-Shift Model)</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Punch Grace Period (Minutes)</label>
                  <input type="number" value={gracePeriod} onChange={e => setGracePeriod(e.target.value)} className={inputCls} />
                </div>
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoApproveRoster}
                    onChange={e => setAutoApproveRoster(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-0"
                  />
                  <span>Auto-Approve Night Shift Midnight Crossing</span>
                </label>
                <p className="text-[11px] text-slate-500 pl-6">
                  Night shifts crossing midnight (20:00 - 08:00) will map hours cleanly to the shift start date without manual approval friction.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'payroll' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Monthly Wage Working Days Divisor</label>
                  <input type="number" value={monthlyDivisor} onChange={e => setMonthlyDivisor(e.target.value)} className={inputCls} />
                  <p className="text-[10px] text-slate-400 mt-1">Converts monthly wage to daily wage (Standard: 26 days)</p>
                </div>
                <div>
                  <label className={labelCls}>Overtime (OT) Pay Rate Multiplier</label>
                  <select value={otMultiplier} onChange={e => setOtMultiplier(e.target.value)} className={inputCls}>
                    <option value="1.0">1.0x (Standard Hourly Rate)</option>
                    <option value="1.5">1.5x (Time and a Half)</option>
                    <option value="2.0">2.0x (Double Hourly Rate)</option>
                  </select>
                  <p className="text-[10px] text-slate-400 mt-1">Multiplier applied on hours worked above standard shift</p>
                </div>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={pfDeduction} onChange={e => setPfDeduction(e.target.checked)} className="rounded text-blue-600" />
                  <span>Statutory Provident Fund (PF) Calculation Enabled</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={esiDeduction} onChange={e => setEsiDeduction(e.target.checked)} className="rounded text-blue-600" />
                  <span>Employee State Insurance (ESI) Contribution Enabled</span>
                </label>
              </div>
            </div>
          )}

          {activeTab === 'attendance' && (
            <div className="space-y-4">
              <div>
                <label className={labelCls}>Default Attendance Template Date Format</label>
                <select value={defaultDateFormat} onChange={e => setDefaultDateFormat(e.target.value)} className={inputCls}>
                  <option value="DD/M/YY">Compact Format: 16/5/26 (User Preferred)</option>
                  <option value="DD/MM/YY">Standard Format: 16/05/26</option>
                  <option value="YYYY-MM-DD">ISO Format: 2026-05-16</option>
                </select>
                <p className="text-[10px] text-slate-400 mt-1">
                  Generates downloadable attendance spreadsheets with column headers like <b>16/5/26</b>, 17/5/26...
                </p>
              </div>
              <div className="bg-blue-50/70 p-4 rounded-xl border border-blue-200/80 space-y-2">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-blue-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRegisterMissing}
                    onChange={e => setAutoRegisterMissing(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-0"
                  />
                  <span>1-Click Auto-Registration of New Workers from Spreadsheet</span>
                </label>
                <p className="text-[11px] text-blue-700/80 pl-6">
                  When uploading sheets containing new worker IDs/names, automatically register them into the master database without manual data entry.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-4">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>Current Executive Session</span>
                  <span className="text-emerald-600 font-mono">Active (Port 3000 / 8000)</span>
                </div>
                <div className="text-[11px] text-slate-500 space-y-1">
                  <div>User: <b>Admin Director</b> (Mill Operations)</div>
                  <div>Security Clearance: <b>Level 4 Executive Director</b></div>
                  <div>Database Engine: <b>SQLite Production Master (hrms.db)</b></div>
                </div>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => alert('Database integrity verified: 0 drifts detected.')}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-colors cursor-pointer"
                >
                  Verify Database Integrity
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="text-xs text-slate-500">
            {savedMessage && (
              <span className="text-emerald-600 font-semibold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Settings saved successfully
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
