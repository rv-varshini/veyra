import React, { createContext, useContext, useState, useEffect } from 'react';

export interface UserAccount {
  id: number;
  name: string;
  role: string;
  email: string;
  phone: string;
  unit: string;
  plantCode: string;
  spindles: number;
  securityLevel: string;
  lastLogin: string;
}

interface AuthContextType {
  user: UserAccount | null;
  isAuthenticated: boolean;
  login: (email?: string, password?: string) => Promise<boolean>;
  logout: () => void;
  updateUser: (updated: Partial<UserAccount>) => void;
}

const DEFAULT_DIRECTOR: UserAccount = {
  id: 1,
  name: 'Admin Director',
  role: 'Mill Operations Director',
  email: 'director.ops@millcoretextiles.com',
  phone: '+91 94432 18900',
  unit: 'Unit 1 - Ring Spinning & Autoconer',
  plantCode: 'MILL-SPN-01',
  spindles: 28800,
  securityLevel: 'Executive Level 4 (Full Access)',
  lastLogin: 'Today, 07:45 AM'
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserAccount | null>(() => {
    const saved = localStorage.getItem('millcore_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return DEFAULT_DIRECTOR;
      }
    }
    return DEFAULT_DIRECTOR;
  });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const auth = localStorage.getItem('millcore_auth');
    return auth !== 'false'; // default to true so system is immediately live
  });

  useEffect(() => {
    if (user) {
      localStorage.setItem('millcore_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('millcore_user');
    }
    localStorage.setItem('millcore_auth', isAuthenticated ? 'true' : 'false');
  }, [user, isAuthenticated]);

  const login = async (email?: string, password?: string): Promise<boolean> => {
    // Standard mock authentication for MillCore
    setUser(DEFAULT_DIRECTOR);
    setIsAuthenticated(true);
    return true;
  };

  const logout = () => {
    setIsAuthenticated(false);
    setUser(null);
  };

  const updateUser = (updated: Partial<UserAccount>) => {
    setUser(prev => prev ? { ...prev, ...updated } : DEFAULT_DIRECTOR);
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
