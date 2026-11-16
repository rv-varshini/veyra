import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Clock,
  CalendarCheck,
  Layers,
  CalendarOff,
  Hourglass,
  CreditCard,
  Award,
  Wallet,
  FileSpreadsheet,
  BarChart3,
  Settings,
  Flame
} from 'lucide-react';

interface SidebarProps {
  isOpen?: boolean;
}

const navItems = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Employees', path: '/employees', icon: Users },
  { name: 'Daily Work Register', path: '/work-register', icon: Clock, badge: 'Core' },
  { name: 'Attendance', path: '/attendance', icon: CalendarCheck },
  { name: 'Shift Management', path: '/shifts', icon: Layers, badge: '2-Shift' },
  { name: 'Leave & Absence', path: '/leave', icon: CalendarOff, badge: 'LWP' },
  { name: 'Overtime', path: '/overtime', icon: Hourglass },
  { name: 'Payroll Engine', path: '/payroll', icon: CreditCard },
  { name: 'Bonus & Incentives', path: '/bonus', icon: Award },
  { name: 'Loans & Advances', path: '/advances', icon: Wallet },
  { name: 'Excel Import / Export', path: '/excel', icon: FileSpreadsheet, badge: 'XLSX' },
  { name: 'Reports & Analytics', path: '/reports', icon: BarChart3 },
  { name: 'Settings & Audit', path: '/settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = () => {
  return (
    <aside className="w-64 bg-slate-900 border-r border-slate-800 text-slate-300 flex flex-col flex-shrink-0 h-screen sticky top-0 select-none">
      {/* Brand Header */}
      <div className="h-16 flex items-center px-6 gap-3 border-b border-slate-800 bg-slate-950/60">
        <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold shadow-md shadow-blue-500/20">
          <Flame className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="font-bold text-white tracking-wide text-base leading-tight">MILLCORE</h1>
          <p className="text-[11px] text-blue-400 font-medium tracking-wider uppercase">HRMS & Operations</p>
        </div>
      </div>

      {/* Nav List */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <div className="px-3 pb-2 text-[10px] font-semibold text-slate-400 tracking-wider uppercase">
          Workforce Operations
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-blue-600 text-white font-semibold shadow-sm'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                }`
              }
            >
              <div className="flex items-center gap-3">
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span>{item.name}</span>
              </div>
              {item.badge && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer Info */}
      <div className="p-4 border-t border-slate-800 bg-slate-950/40">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
          <span>Active Shift:</span>
          <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            {new Date().getHours() >= 8 && new Date().getHours() < 20
              ? 'Morning (08:00 - 20:00)'
              : 'Night (20:00 - 08:00)'}
          </span>
        </div>
        <div className="text-[11px] text-slate-400">
          Mill Policy: <span className="text-amber-400 font-medium">12h Shifts &bull; Zero Paid Leave</span>
        </div>
      </div>
    </aside>
  );
};

