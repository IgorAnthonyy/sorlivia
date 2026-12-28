'use client';

import { useParams, usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { AppShellSkeleton } from '@/components/AppShellSkeleton';
import { ClinicTopBar } from '@/components/ClinicTopBar';
import { SidebarNav } from '@/components/SidebarNav';
import { useAuthWorkspace } from '@/context/AuthWorkspaceContext';

const KNOWN_SUBROUTES = new Set([
  'inbox',
  'agenda',
  'simulador',
  'servicos',
  'doutores',
  'horarios',
  'configuracoes'
]);

export default function ClinicLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ clinicId: string }>();
  const clinicId = typeof params?.clinicId === 'string' ? params.clinicId : '';

  const { authChecked, user, clinics, p0Count, logout } = useAuthWorkspace();
  const [banner, setBanner] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get('denied') === '1') {
      setBanner({ type: 'warn', text: 'Acesso restrito à sua clínica.' });
      window.history.replaceState({}, '', window.location.pathname);
    } else if (searchParams.get('google_connected') === '1') {
      setBanner({ type: 'ok', text: 'Google Agenda conectada com sucesso!' });
      window.history.replaceState({}, '', window.location.pathname);
    } else if (searchParams.get('google_error')) {
      setBanner({
        type: 'err',
        text: `Erro ao conectar Google Agenda: ${searchParams.get('google_error')}`
      });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [pathname]);

  useEffect(() => {
    if (!authChecked) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role === 'CLINIC_MANAGER' && user.clinicId && clinicId !== user.clinicId) {
      router.replace(`/clinica/${encodeURIComponent(user.clinicId)}/inbox?denied=1`);
    }
  }, [authChecked, user, clinicId, router]);

  if (!authChecked || !user) {
    return <AppShellSkeleton />;
  }

  if (user.role === 'CLINIC_MANAGER' && user.clinicId && clinicId !== user.clinicId) {
    return <AppShellSkeleton />;
  }

  const activeClinic = clinics.find((c) => c.id === clinicId) ?? null;

  const handleSelectClinic = (nextClinicId: string) => {
    const segments = pathname.split('/').filter(Boolean);
    const currentSubRoute = segments[2] && KNOWN_SUBROUTES.has(segments[2]) ? segments[2] : 'inbox';
    router.push(`/clinica/${encodeURIComponent(nextClinicId)}/${currentSubRoute}`);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row lg:h-screen lg:overflow-hidden bg-[#f4fafb]">
      <SidebarNav
        mode="clinic"
        clinicId={clinicId}
        p0Count={p0Count}
        clinicName={activeClinic?.name ?? user.clinicName ?? undefined}
        userFullName={user.fullName}
        userRoleLabel={user.role === 'SORLIVIA_ADMIN' ? 'Admin Sorlivia' : 'Gestor da Clínica'}
      />

      <div className="flex-1 min-w-0 flex flex-col lg:h-screen lg:overflow-hidden">
        <div className="shrink-0 px-4 pt-4 lg:px-6 lg:pt-5">
          <ClinicTopBar
            user={user}
            mode="clinic"
            clinics={clinics}
            activeClinicId={clinicId}
            onEnterSystemMode={() => router.push('/admin/clinicas')}
            onSelectClinic={handleSelectClinic}
            onLogout={logout}
          />
        </div>

        <div className="flex-1 min-h-0 flex flex-col px-4 py-4 lg:px-6 lg:pt-4 lg:pb-6">
          <main className="flex-1 min-h-0 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white/80 shadow-sm p-4 md:p-5 lg:p-6">
            {banner ? (
              <div
                className={`mb-5 rounded-xl border px-4 py-3 text-xs font-medium flex items-center justify-between shadow-soft ${
                  banner.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : banner.type === 'warn'
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                <span>{banner.text}</span>
                <button
                  type="button"
                  onClick={() => setBanner(null)}
                  className="cursor-pointer font-semibold underline ml-3"
                >
                  Fechar
                </button>
              </div>
            ) : null}

            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
