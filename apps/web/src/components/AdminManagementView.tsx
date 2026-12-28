'use client';

import { useState } from 'react';
import type { ClinicItem } from '@/types/admin';
import { ClinicsAdminTab } from './Admin/ClinicsAdminTab';
import { ProfessionalsAdminTab } from './Admin/ProfessionalsAdminTab';
import { SchedulesAndBlocksTab } from './Admin/SchedulesAndBlocksTab';

type AdminSubTab = 'clinics' | 'professionals' | 'schedules';

interface AdminManagementViewProps {
  clinics: ClinicItem[];
  activeClinicId: string;
  onSelectActiveClinic: (clinicId: string) => void;
  onClinicsChanged: (preferredActiveId?: string) => Promise<void>;
}

export function AdminManagementView({
  clinics,
  activeClinicId,
  onSelectActiveClinic,
  onClinicsChanged
}: AdminManagementViewProps) {
  const [subTab, setSubTab] = useState<AdminSubTab>('clinics');

  const tabs: Array<{ id: AdminSubTab; label: string }> = [
    { id: 'clinics', label: '1. Clínicas' },
    { id: 'professionals', label: '2. Doutores & Especialidades' },
    { id: 'schedules', label: '3. Horários & Bloqueios' }
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Gestão Micro-SaaS (Cadastros Multi-Clínica)
          </h2>
          <p className="text-xs text-slate-500">
            Cadastre clínicas, doutores, turnos semanais e bloqueios sem SQL manual — tudo entra em
            vigor imediatamente na IA e na Agenda.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subTab === tab.id
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'clinics' && (
        <ClinicsAdminTab
          clinics={clinics}
          activeClinicId={activeClinicId}
          onSelectActiveClinic={onSelectActiveClinic}
          onClinicsChanged={onClinicsChanged}
        />
      )}

      {subTab === 'professionals' && <ProfessionalsAdminTab clinicId={activeClinicId} />}

      {subTab === 'schedules' && <SchedulesAndBlocksTab clinicId={activeClinicId} />}
    </div>
  );
}
