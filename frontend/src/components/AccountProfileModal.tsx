import React, { useState } from 'react';
import { X, ShieldCheck, Mail, Phone, Building2, User, Key, Check, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AccountProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AccountProfileModal: React.FC<AccountProfileModalProps> = ({ isOpen, onClose }) => {
  const { user, updateUser, logout } = useAuth();
  const [name, setName] = useState(user?.name || 'Admin Director');
  const [email, setEmail] = useState(user?.email || 'director.ops@millcoretextiles.com');
  const [phone, setPhone] = useState(user?.phone || '+91 94432 18900');
  const [saved, setSaved] = useState(false);

  if (!isOpen || !user) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateUser({ name, email, phone });
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 700);
  };

  const handleLogout = () => {
    if (confirm('Are you sure you want to sign out from the Mill Console?')) {
      onClose();
      logout();
    }
  };

  const inputCls = "w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-blue-500";
  const labelCls = "block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1";

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md">
              AD
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold text-slate-900">{user.name}</h3>
                <ShieldCheck className="w-4 h-4 text-blue-600" />
              </div>
              <p className="text-[11px] text-slate-500">{user.role}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div className="bg-blue-50/60 border border-blue-200/80 rounded-xl p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-blue-900">Mill Operations Station</span>
              <span className="font-mono text-[11px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-bold">
                {user.plantCode}
              </span>
            </div>
            <div className="text-[11px] text-blue-700/80">
              Clearance: <b>{user.securityLevel}</b> &bull; Assigned: <b>{user.unit}</b>
            </div>
          </div>

          <div>
            <label className={labelCls}>Full Officer Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="text" value={name} onChange={e => setName(e.target.value)} className={`${inputCls} pl-9`} />
            </div>
          </div>

          <div>
            <label className={labelCls}>Official Communication Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} className={`${inputCls} pl-9`} />
            </div>
          </div>

          <div>
            <label className={labelCls}>Mobile / Emergency Contact</label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="text" value={phone} onChange={e => setPhone(e.target.value)} className={`${inputCls} pl-9`} />
            </div>
          </div>

          <div className="pt-2 flex items-center justify-between border-t border-slate-100">
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-2 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out Session</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 transition-colors"
              >
                Close
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                {saved ? <Check className="w-3.5 h-3.5" /> : null}
                <span>{saved ? 'Updated!' : 'Save Details'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
