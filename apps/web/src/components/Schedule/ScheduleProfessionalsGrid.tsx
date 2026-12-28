'use client';

import { Stethoscope } from 'lucide-react';
import type {
  ScheduleAppointmentItem,
  ScheduleProfessionalItem
} from '@/hooks/useScheduleTimeline';

interface ScheduleProfessionalsGridProps {
  professionals: ScheduleProfessionalItem[];
  activeAppointments: ScheduleAppointmentItem[];
}

export function ScheduleProfessionalsGrid({
  professionals,
  activeAppointments
}: ScheduleProfessionalsGridProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {professionals.map((prof) => {
        const profAppts = activeAppointments.filter((a) => a.professionalId === prof.id);
        return (
          <div key={prof.id} className="sorlivia-card p-4 flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-slate-900">{prof.name}</h3>
              <p className="text-xs text-slate-500">
                {prof.cro} • {prof.specialties.join(', ')}
              </p>
              <p className="mt-1.5 text-xs font-medium text-brand-700">
                {profAppts.length === 0
                  ? 'Nenhum agendamento Sorlivia registrado.'
                  : `${profAppts.length} agendamento(s) Sorlivia na agenda.`}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
