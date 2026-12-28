'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { LoginView } from '@/components/LoginView';
import { useAuthWorkspace } from '@/context/AuthWorkspaceContext';
import type { AuthUser } from '@/types/admin';

export default function LoginPage() {
  const router = useRouter();
  const { authChecked, user, setAuthenticatedUser } = useAuthWorkspace();

  const redirectForUser = useCallback(
    (target: AuthUser) => {
      if (target.role === 'SORLIVIA_ADMIN') {
        router.replace('/admin/clinicas');
      } else if (target.clinicId) {
        router.replace(`/clinica/${encodeURIComponent(target.clinicId)}/inbox`);
      }
    },
    [router]
  );

  useEffect(() => {
    if (!authChecked || !user) return;
    redirectForUser(user);
  }, [authChecked, user, redirectForUser]);

  if (!authChecked || user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4fafb] text-sm text-slate-500">
        Carregando Sorlivia...
      </div>
    );
  }

  return (
    <LoginView
      onLoggedIn={(loggedUser) => {
        setAuthenticatedUser(loggedUser);
        redirectForUser(loggedUser);
      }}
    />
  );
}
