'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuthWorkspace } from '@/context/AuthWorkspaceContext';

export default function HomePage() {
  const router = useRouter();
  const { authChecked, user } = useAuthWorkspace();

  useEffect(() => {
    if (!authChecked) return;

    const search = typeof window !== 'undefined' ? window.location.search : '';
    if (!user) {
      router.replace(`/login${search}`);
      return;
    }

    if (user.role === 'SORLIVIA_ADMIN') {
      router.replace('/admin/clinicas');
    } else if (user.clinicId) {
      router.replace(`/clinica/${encodeURIComponent(user.clinicId)}/inbox${search}`);
    } else {
      router.replace('/login');
    }
  }, [authChecked, user, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
      Carregando Sorlivia...
    </div>
  );
}
