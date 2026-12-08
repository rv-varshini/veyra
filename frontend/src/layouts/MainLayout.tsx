import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from '../components/Sidebar';
import { Header } from '../components/Header';

const titleMap: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'Spinning Mill Workforce Dashboard', subtitle: 'Live operational KPIs, attendance rates, working hours & shift distribution' },
  '/employees': { title: 'Employee Master Directory', subtitle: 'Manage operator records, employment history, departments, and wage parameters' },
  '/work-register': { title: 'Daily Work Register & Calculation Engine', subtitle: 'Multi-session tracking, regular vs extra shifts, overnight shifts and automated hours' },
  '/attendance': { title: 'Attendance Management', subtitle: 'Daily check-in registers, monthly rosters, late tracking, and supervisory approvals' },
  '/shifts': { title: 'Shift Management & Rostering', subtitle: 'Configure production shifts (A/B/C Night/General) and worker assignments' },
  '/leave': { title: 'Leave Management', subtitle: 'Process worker leave applications, verify balances, and manage paid/unpaid leaves' },
  '/overtime': { title: 'Overtime & Callout Register', subtitle: 'Review extra shift durations, overtime approvals, and hourly multipliers' },
  '/payroll': { title: 'Payroll Processing Engine', subtitle: 'Generate monthly salaries from approved work registers, manage deductions, and export payslips' },
  '/bonus': { title: 'Bonus & Incentives', subtitle: 'Manage monthly attendance incentives, festival bonuses, and production allowances' },
  '/advances': { title: 'Loans & Advances', subtitle: 'Track advance disbursements, repayment schedules, and payroll deductions' },
  '/excel': { title: 'Excel Import / Export Hub', subtitle: 'Stage Excel/CSV files, map columns, preview validation errors, and commit to live registers' },
  '/hours-sheet': { title: 'Hours to Salary Sheet', subtitle: 'Upload daily hours per worker and download days worked, overtime and salary' },
  '/reports': { title: 'Workforce & Operations Reports', subtitle: 'Generate audit-ready reports, export registers to Excel, and print official PDF summaries' },
  '/settings': { title: 'System Configuration & Audit Logs', subtitle: 'Configure mill operational policies, grace periods, OT rules, and inspect audit trails' },
};

export const MainLayout: React.FC = () => {
  const location = useLocation();
  const currentInfo = titleMap[location.pathname] || { title: 'MillCore HRMS', subtitle: 'Spinning Mill Workforce Management' };

  return (
    <div className="flex h-screen bg-slate-50 text-slate-800 antialiased overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        <Header title={currentInfo.title} subtitle={currentInfo.subtitle} />
        <main className="flex-1 overflow-y-auto p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

