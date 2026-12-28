'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { AppShellSkeleton } from '@/components/AppShellSkeleton';
import { ClinicTopBar } from '@/components/ClinicTopBar';
import { SidebarNav } from '@/components/SidebarNav';
import { useAuthWorkspace } from '@/context/AuthWorkspaceContext';

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { authChecked, user, clinics, p0Count, logout } = useAuthWorkspace();

  useEffect(() => {
    if (!authChecked) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== 'SORLIVIA_ADMIN') {
      const target = user.clinicId
        ? `/clinica/${encodeURIComponent(user.clinicId)}/inbox?denied=1`
        : '/login';
      router.replace(target);
    }
  }, [authChecked, user, router]);

  if (!authChecked || !user || user.role !== 'SORLIVIA_ADMIN') {
    return <AppShellSkeleton />;
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row lg:h-screen lg:overflow-hidden bg-[#f4fafb]">
      <SidebarNav
        mode="system"
        p0Count={p0Count}
        userFullName={user.fullName}
        userRoleLabel="Admin Sorlivia"
      />

      <div className="flex-1 min-w-0 flex flex-col lg:h-screen lg:overflow-hidden">
        <div className="shrink-0 px-4 pt-4 lg:px-6 lg:pt-5">
          <ClinicTopBar
            user={user}
            mode="system"
            clinics={clinics}
            activeClinicId=""
            onEnterSystemMode={() => router.push('/admin/clinicas')}
            onSelectClinic={(clinicId) => router.push(`/clinica/${encodeURIComponent(clinicId)}/inbox`)}
            onLogout={logout}
          />
        </div>

        <div className="flex-1 min-h-0 flex flex-col px-4 py-4 lg:px-6 lg:pt-4 lg:pb-6">
          <main className="flex-1 min-h-0 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white/80 shadow-sm p-4 md:p-5 lg:p-6">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
