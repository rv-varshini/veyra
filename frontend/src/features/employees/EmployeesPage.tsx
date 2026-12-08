import React, { useState, useEffect } from 'react';
import {
  Users, UserPlus, Search, Edit2, Phone, Eye, Lock,
  AlertTriangle, ShieldAlert, X, UserMinus, RefreshCw
} from 'lucide-react';
import { api } from '../../services/api';
import { Employee, Department, Designation, Shift } from '../../types';

export const EmployeesPage: React.FC = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & Filters
  const [search, setSearch] = useState('');
  const [selectedDept, setSelectedDept] = useState<number | undefined>(undefined);
  const [selectedStatus, setSelectedStatus] = useState<string>('ACTIVE');
  const [includeInactive, setIncludeInactive] = useState(false);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);

  // Aadhaar Reveal Modal
  const [revealEmp, setRevealEmp] = useState<Employee | null>(null);
  const [revealReason, setRevealReason] = useState('');
  const [revealedAadhaar, setRevealedAadhaar] = useState<string | null>(null);
  const [revealLoading, setRevealLoading] = useState(false);

  // Form State (Only Employee ID and Name are required)
  const [formData, setFormData] = useState<{
    employee_id: string;
    name: string;
    aadhaar: string;
    department_id?: number;
    shift_id?: number;
    designation_id?: number;
    mobile: string;
    gender: string;
    joining_date: string;
    employment_type: string;
    bank_account_number: string;
    bank_ifsc: string;
    address: string;
  }>({
    employee_id: '',
    name: '',
    aadhaar: '',
    department_id: undefined,
    shift_id: undefined,
    designation_id: undefined,
    mobile: '',
    gender: 'MALE',
    joining_date: new Date().toISOString().split('T')[0],
    employment_type: 'PERMANENT',
    bank_account_number: '',
    bank_ifsc: '',
    address: ''
  });

  const loadData = async () => {
    try {
      setLoading(true);
      const isIncInactive = selectedStatus === 'ALL' || selectedStatus === 'INACTIVE';
      const statusParam = selectedStatus === 'ALL' ? undefined : selectedStatus;
      const [empRes, deptRes, desigRes, shiftRes] = await Promise.all([
        api.getEmployees(search, selectedDept, statusParam, isIncInactive),
        api.getDepartments(),
        api.getDesignations(),
        api.getShifts()
      ]);
      setEmployees(empRes);
      setDepartments(deptRes);
      setDesignations(desigRes);
      setShifts(shiftRes);
    } catch (err) {
      console.error('Failed to load employees:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [search, selectedDept, selectedStatus]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.employee_id.trim() || !formData.name.trim()) {
      alert('Employee ID and Name are required.');
      return;
    }
    try {
      await api.createEmployee({
        employee_id: formData.employee_id.trim().toUpperCase(),
        name: formData.name.trim(),
        aadhaar: formData.aadhaar.trim() || undefined,
        department_id: formData.department_id || undefined,
        shift_id: formData.shift_id || undefined,
        designation_id: formData.designation_id || undefined,
        mobile: formData.mobile.trim() || undefined,
        gender: formData.gender,
        joining_date: formData.joining_date,
        employment_type: formData.employment_type,
        bank_account_number: formData.bank_account_number.trim() || undefined,
        bank_ifsc: formData.bank_ifsc.trim() || undefined,
        address: formData.address.trim() || undefined
      });
      setShowAddModal(false);
      setFormData({
        employee_id: '',
        name: '',
        aadhaar: '',
        department_id: undefined,
        shift_id: undefined,
        designation_id: undefined,
        mobile: '',
        gender: 'MALE',
        joining_date: new Date().toISOString().split('T')[0],
        employment_type: 'PERMANENT',
        bank_account_number: '',
        bank_ifsc: '',
        address: ''
      });
      loadData();
    } catch (err: any) {
      alert(`Error creating employee: ${err.message}`);
    }
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmp) return;
    try {
      await api.updateEmployee(editingEmp.id, {
        name: editingEmp.name || `${editingEmp.first_name || ''} ${editingEmp.last_name || ''}`.trim(),
        mobile: editingEmp.mobile || editingEmp.mobile_number,
        department_id: editingEmp.department_id || undefined,
        shift_id: editingEmp.shift_id || editingEmp.default_shift_id || undefined,
        designation_id: editingEmp.designation_id || undefined,
        status: editingEmp.status || editingEmp.employment_status,
        aadhaar: editingEmp.aadhaar || undefined
      });
      setEditingEmp(null);
      loadData();
    } catch (err: any) {
      alert(`Error updating employee: ${err.message}`);
    }
  };

  const handleDeactivate = async (emp: Employee) => {
    if (window.confirm(`Deactivate employee ${emp.employee_code || emp.employee_id} (${emp.name})? Inactive employees remain visible in historical reports.`)) {
      try {
        await api.deleteEmployee(emp.id);
        loadData();
      } catch (err: any) {
        alert(`Deactivation failed: ${err.message}`);
      }
    }
  };

  const handleRevealSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revealEmp || !revealReason.trim()) return;
    try {
      setRevealLoading(true);
      const res = await api.revealAadhaar(revealEmp.id, revealReason.trim());
      setRevealedAadhaar(res.full_aadhaar);
    } catch (err: any) {
      alert(`Reveal failed: ${err.message}`);
    } finally {
      setRevealLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Controls Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-[280px]">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by Employee ID, Name, Mobile..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <select
            value={selectedDept || ''}
            onChange={(e) => setSelectedDept(e.target.value ? Number(e.target.value) : undefined)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
            <option value="ALL">All Employees</option>
          </select>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          <span>Register Employee</span>
        </button>
      </div>

      {/* Employees Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-800">Master Employee Register</h3>
            <span className="text-xs bg-slate-100 text-slate-600 font-semibold px-2 py-0.5 rounded-full ml-2">
              {employees.length} Records
            </span>
          </div>
          <span className="text-xs text-slate-400">Department &amp; Shift Assigned Workforce</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/80">
              <tr>
                <th className="px-6 py-3">Emp ID</th>
                <th className="px-4 py-3 min-w-[140px]">Employee Name</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Assigned Shift</th>
                <th className="px-4 py-3">Mobile</th>
                <th className="px-4 py-3">Aadhaar (Masked)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-slate-400">Loading worker directory...</td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-8 text-center text-slate-400">No employees match the filter criteria.</td>
                </tr>
              ) : (
                employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-3 font-mono font-bold text-blue-700">
                      {emp.employee_code || emp.employee_id}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 text-sm">
                        {emp.name || `${emp.first_name || ''} ${emp.last_name || ''}`.trim()}
                      </div>
                      
                    </td>
                    <td className="px-4 py-3 text-slate-700 font-medium">
                      {emp.department_name ? (
                        <span className="text-slate-800">{emp.department_name}</span>
                      ) : (
                        <span className="text-amber-800 italic">Not Assigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {emp.shift_name ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                          {emp.shift_name}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          Unassigned
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600 font-mono text-[11px]">
                      {emp.mobile || emp.mobile_number || '—'}
                    </td>
                    <td className="px-4 py-3">
                      {emp.aadhaar_last4 ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-slate-700">{emp.aadhaar_last4}</span>
                          <button
                            onClick={() => {
                              setRevealEmp(emp);
                              setRevealedAadhaar(null);
                              setRevealReason('');
                            }}
                            className="p-1 text-slate-400 hover:text-blue-600 transition-colors"
                            title="Reveal Full Aadhaar (Admin Audit Required)"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${(emp.status || emp.employment_status) === 'ACTIVE'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}>
                        {emp.status || emp.employment_status || 'ACTIVE'}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-right space-x-1">
                      <button
                        onClick={() => setEditingEmp(emp)}
                        className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                        title="Edit Employee"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {(emp.status || emp.employment_status) === 'ACTIVE' && (
                        <button
                          onClick={() => handleDeactivate(emp)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                          title="Deactivate Employee (Soft Delete)"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Employee Modal (Only ID and Name required) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-blue-600" />
                Register New Employee
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase mb-1">Employee ID *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SPN0101"
                    value={formData.employee_id}
                    onChange={(e) => setFormData({ ...formData, employee_id: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase mb-1">Full Name (Unicode / Tamil) *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. K. Murugan (முருகன்)"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Department (Optional)</label>
                  <select
                    value={formData.department_id || ''}
                    onChange={(e) => setFormData({ ...formData, department_id: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">-- Assign Later --</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Shift (Optional)</label>
                  <select
                    value={formData.shift_id || ''}
                    onChange={(e) => setFormData({ ...formData, shift_id: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">-- Assign Later --</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.shift_code})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Mobile Number (Optional)</label>
                  <input
                    type="text"
                    placeholder="+91 98..."
                    value={formData.mobile}
                    onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Aadhaar (Optional, 12 Digits)</label>
                  <input
                    type="text"
                    maxLength={12}
                    placeholder="12-digit number (Verhoeff validated)"
                    value={formData.aadhaar}
                    onChange={(e) => setFormData({ ...formData, aadhaar: e.target.value.replace(/\D/g, '') })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">Encrypted at rest with AES-256; displayed as masked.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Bank Account No.</label>
                  <input
                    type="text"
                    value={formData.bank_account_number}
                    onChange={(e) => setFormData({ ...formData, bank_account_number: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Bank IFSC</label>
                  <input
                    type="text"
                    value={formData.bank_ifsc}
                    onChange={(e) => setFormData({ ...formData, bank_ifsc: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-sm"
                >
                  Register Worker
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Employee Modal */}
      {editingEmp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-blue-600" />
                Edit Employee {editingEmp.employee_code || editingEmp.employee_id}
              </h3>
              <button onClick={() => setEditingEmp(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editingEmp.name || `${editingEmp.first_name || ''} ${editingEmp.last_name || ''}`.trim()}
                  onChange={(e) => setEditingEmp({ ...editingEmp, name: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Department</label>
                  <select
                    value={editingEmp.department_id || ''}
                    onChange={(e) => setEditingEmp({ ...editingEmp, department_id: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">-- Unassigned --</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Shift</label>
                  <select
                    value={editingEmp.shift_id || editingEmp.default_shift_id || ''}
                    onChange={(e) => setEditingEmp({ ...editingEmp, shift_id: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="">-- Unassigned --</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.shift_code})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Mobile</label>
                  <input
                    type="text"
                    value={editingEmp.mobile || editingEmp.mobile_number || ''}
                    onChange={(e) => setEditingEmp({ ...editingEmp, mobile: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Status</label>
                  <select
                    value={editingEmp.status || editingEmp.employment_status || 'ACTIVE'}
                    onChange={(e) => setEditingEmp({ ...editingEmp, status: e.target.value, employment_status: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Update Aadhaar (Optional)</label>
                <input
                  type="text"
                  maxLength={12}
                  placeholder="Enter 12 digits to update"
                  value={editingEmp.aadhaar || ''}
                  onChange={(e) => setEditingEmp({ ...editingEmp, aadhaar: e.target.value.replace(/\D/g, '') })}
                  className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEmp(null)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-sm"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Aadhaar Audited Reveal Modal (Admin Role) */}
      {revealEmp && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
              <ShieldAlert className="w-5 h-5 text-amber-600" />
              <span>Aadhaar Security: Full Decrypted View</span>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Viewing unmasked Aadhaar data is restricted to Administrators for statutory compliance. Every reveal is logged to the immutable audit trail with timestamp and reason.
            </p>

            {revealedAadhaar ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
                <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider block">
                  Decrypted Aadhaar Number:
                </span>
                <div className="text-lg font-mono font-bold text-emerald-950 tracking-widest">
                  {revealedAadhaar.replace(/(\d{4})/g, '$1 ').trim()}
                </div>
                <p className="text-[10px] text-emerald-700">Logged to audit trail as authorized view.</p>
              </div>
            ) : (
              <form onSubmit={handleRevealSubmit} className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 uppercase mb-1">
                    Justification / Audit Reason *
                  </label>
                  <textarea
                    required
                    rows={2}
                    placeholder="e.g. PF registration, statutory audit verification..."
                    value={revealReason}
                    onChange={(e) => setRevealReason(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRevealEmp(null);
                      setRevealedAadhaar(null);
                    }}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={revealLoading || !revealReason.trim()}
                    className="px-4 py-1.5 text-xs bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg shadow-sm flex items-center gap-1.5"
                  >
                    {revealLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>Confirm &amp; Reveal</span>
                  </button>
                </div>
              </form>
            )}

            {revealedAadhaar && (
              <div className="flex justify-end pt-2">
                <button
                  onClick={() => {
                    setRevealEmp(null);
                    setRevealedAadhaar(null);
                  }}
                  className="px-4 py-1.5 text-xs bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-lg"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
