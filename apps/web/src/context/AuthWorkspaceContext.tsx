'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from 'react';
import { apiRequest, clearAuthToken, getAuthToken } from '@/lib/apiClient';
import type { AuthUser, ClinicItem } from '@/types/admin';

interface AuthWorkspaceContextValue {
  authChecked: boolean;
  user: AuthUser | null;
  clinics: ClinicItem[];
  p0Count: number;
  setP0Count: (count: number) => void;
  refreshClinics: () => Promise<ClinicItem[]>;
  setAuthenticatedUser: (user: AuthUser) => void;
  logout: () => void;
}

const AuthWorkspaceContext = createContext<AuthWorkspaceContextValue | null>(null);

export function AuthWorkspaceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [clinics, setClinics] = useState<ClinicItem[]>([]);
  const [p0Count, setP0Count] = useState<number>(0);

  const refreshClinics = useCallback(async (): Promise<ClinicItem[]> => {
    try {
      const res = await apiRequest<{ clinics: ClinicItem[] }>('/api/admin/clinics');
      const list = res.clinics ?? [];
      setClinics(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const logout = useCallback(() => {
    clearAuthToken();
    setUser(null);
    setClinics([]);
    setP0Count(0);
    router.replace('/login');
  }, [router]);

  const setAuthenticatedUser = useCallback((loggedUser: AuthUser) => {
    setUser(loggedUser);
    setAuthChecked(true);
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthChecked(true);
      return;
    }

    apiRequest<{ user: AuthUser }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
      })
      .catch(() => {
        clearAuthToken();
        setUser(null);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => logout();
    window.addEventListener('sorlivia:unauthorized', onUnauthorized);
    return () => window.removeEventListener('sorlivia:unauthorized', onUnauthorized);
  }, [logout]);

  useEffect(() => {
    if (user) {
      refreshClinics();
    }
  }, [user, refreshClinics]);

  return (
    <AuthWorkspaceContext.Provider
      value={{
        authChecked,
        user,
        clinics,
        p0Count,
        setP0Count,
        refreshClinics,
        setAuthenticatedUser,
        logout
      }}
    >
      {children}
    </AuthWorkspaceContext.Provider>
  );
}

export function useAuthWorkspace(): AuthWorkspaceContextValue {
  const ctx = useContext(AuthWorkspaceContext);
  if (!ctx) {
    throw new Error('useAuthWorkspace deve ser usado dentro de AuthWorkspaceProvider.');
  }
  return ctx;
}
