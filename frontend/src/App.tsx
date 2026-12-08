import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginPage } from './features/auth/LoginPage';
import { MainLayout } from './layouts/MainLayout';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { EmployeesPage } from './features/employees/EmployeesPage';
import { WorkRegisterPage } from './features/work-management/WorkRegisterPage';
import { AttendancePage } from './features/attendance/AttendancePage';
import { ShiftsPage } from './features/shifts/ShiftsPage';
import { PayrollPage } from './features/payroll/PayrollPage';
import { BonusPage } from './features/bonus/BonusPage';
import { AdvancesPage } from './features/advances/AdvancesPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { SettingsPage } from './features/settings/SettingsPage';

const AppRoutes: React.FC = () => {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return (
    <Routes>
      <Route path="/" element={<MainLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="employees" element={<EmployeesPage />} />
        <Route path="work-register" element={<WorkRegisterPage />} />
        
        {/* Unified Attendance & Excel Hub */}
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="excel" element={<Navigate to="/attendance" replace />} />
        <Route path="hours-sheet" element={<Navigate to="/attendance" replace />} />

        {/* Unified Shifts, Leave & Overtime Hub */}
        <Route path="shifts" element={<ShiftsPage defaultTab="shifts" />} />
        <Route path="leave" element={<ShiftsPage defaultTab="leave" />} />
        <Route path="overtime" element={<ShiftsPage defaultTab="overtime" />} />

        <Route path="payroll" element={<PayrollPage />} />
        <Route path="bonus" element={<BonusPage />} />
        <Route path="advances" element={<AdvancesPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
