'use client';

import { Building2, ChevronDown, LayoutGrid, LogOut, ShieldCheck } from 'lucide-react';
import type { WorkspaceMode } from '@/components/SidebarNav';
import type { AuthUser, ClinicItem } from '@/types/admin';

interface ClinicTopBarProps {
  user: AuthUser;
  mode: WorkspaceMode;
  clinics: ClinicItem[];
  activeClinicId: string;
  onEnterSystemMode: () => void;
  onSelectClinic: (clinicId: string) => void;
  onLogout: () => void;
}

export function ClinicTopBar({
  user,
  mode,
  clinics,
  activeClinicId,
  onEnterSystemMode,
  onSelectClinic,
  onLogout
}: ClinicTopBarProps) {
  const activeClinic = clinics.find((c) => c.id === activeClinicId);

  return (
    <header className="sorlivia-card px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {user.role === 'SORLIVIA_ADMIN' ? (
          <>
            <button
              type="button"
              onClick={onEnterSystemMode}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition duration-150 ${
                mode === 'system'
                  ? 'bg-brand-900 text-white shadow-sm'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Painel Sorlivia
            </button>

            <span className="hidden sm:inline-block h-5 w-px bg-slate-200" />

            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-brand-600 shrink-0" />
              <div className="relative">
                <select
                  aria-label="Entrar na clínica"
                  value={mode === 'clinic' ? activeClinicId : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      onSelectClinic(e.target.value);
                    }
                  }}
                  className="cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50 pl-3 pr-8 py-2 text-xs font-semibold text-slate-800 transition hover:border-brand-300 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                >
                  {mode === 'system' ? (
                    <option value="">Entrar em uma clínica...</option>
                  ) : null}
                  {clinics.map((clinic) => (
                    <option key={clinic.id} value={clinic.id}>
                      {clinic.name} ({clinic.technicalResponsibleCro})
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              </div>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-health-50 border border-emerald-200/80 px-3 py-1 text-xs font-semibold text-health-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Gestor da Clínica
            </span>
            <span className="font-display text-sm font-bold text-slate-900">
              {activeClinic?.name ?? user.clinicName ?? 'Minha Clínica'}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="text-right hidden sm:block">
          <p className="text-xs font-semibold text-slate-900">{user.fullName}</p>
          <p className="text-[11px] text-slate-500">
            {user.role === 'SORLIVIA_ADMIN' ? 'Admin Sorlivia' : user.email}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="sorlivia-btn-secondary py-1.5 px-3"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sair
        </button>
      </div>
    </header>
  );
}
