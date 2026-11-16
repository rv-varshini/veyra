import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MainLayout } from './layouts/MainLayout';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { EmployeesPage } from './features/employees/EmployeesPage';
import { WorkRegisterPage } from './features/work-management/WorkRegisterPage';
import { AttendancePage } from './features/attendance/AttendancePage';
import { ShiftsPage } from './features/shifts/ShiftsPage';
import { LeavePage } from './features/leave/LeavePage';
import { OvertimePage } from './features/overtime/OvertimePage';
import { PayrollPage } from './features/payroll/PayrollPage';
import { BonusPage } from './features/bonus/BonusPage';
import { AdvancesPage } from './features/advances/AdvancesPage';
import { ExcelImportPage } from './features/excel-import/ExcelImportPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { SettingsPage } from './features/settings/SettingsPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MainLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="employees" element={<EmployeesPage />} />
          <Route path="work-register" element={<WorkRegisterPage />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="shifts" element={<ShiftsPage />} />
          <Route path="leave" element={<LeavePage />} />
          <Route path="overtime" element={<OvertimePage />} />
          <Route path="payroll" element={<PayrollPage />} />
          <Route path="bonus" element={<BonusPage />} />
          <Route path="advances" element={<AdvancesPage />} />
          <Route path="excel" element={<ExcelImportPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;

