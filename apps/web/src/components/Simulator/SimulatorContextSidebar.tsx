'use client';

import { Activity, CalendarCheck2 } from 'lucide-react';
import { Skeleton } from '@/components/Skeleton';
import type { SimulatorSnapshot } from '@/hooks/useSimulatorChat';
import { formatDateTimePtBr } from '@/lib/formatters';

interface SimulatorContextSidebarProps {
  snapshot: SimulatorSnapshot | null;
  fallbackPatientName: string;
  initialLoading: boolean;
}

export function SimulatorContextSidebar({
  snapshot,
  fallbackPatientName,
  initialLoading
}: SimulatorContextSidebarProps) {
  return (
    <aside className="lg:col-span-4 space-y-5">
      <div className="sorlivia-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-brand-600" />
          <h3 className="font-display text-sm font-bold text-slate-900">Contexto em Tempo Real</h3>
        </div>
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs space-y-1">
          <p className="text-slate-600">
            Prioridade:{' '}
            <strong className="text-slate-900">
              {snapshot?.handoffPriority ? snapshot.handoffPriority : 'Fluxo IA'}
            </strong>
          </p>
          <p className="text-slate-600">
            Paciente:{' '}
            <strong className="text-slate-900">
              {snapshot?.patientName ?? fallbackPatientName}
            </strong>
          </p>
        </div>
        {snapshot?.handoffReason ? (
          <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
            {snapshot.handoffReason}
          </p>
        ) : null}
        <p className="text-xs leading-relaxed text-slate-500">
          Envie &ldquo;Dor forte e inchaço&rdquo; ou uma foto clínica aqui e abra a aba{' '}
          <strong className="text-slate-700">Inbox</strong> para responder como recepção humana.
        </p>
      </div>

      <div className="sorlivia-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <CalendarCheck2 className="h-4 w-4 text-health-600" />
          <h3 className="font-display text-sm font-bold text-slate-900">
            Agendamentos deste Paciente
          </h3>
        </div>
        {initialLoading ? (
          <div role="status" aria-busy="true" className="space-y-2.5">
            <span className="sr-only">Carregando agendamentos...</span>
            <div className="rounded-xl border border-slate-200/80 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-4 w-20 rounded-full" />
              </div>
              <Skeleton className="h-3 w-36" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
        ) : !snapshot || snapshot.appointments.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhum agendamento criado nesta conversa.</p>
        ) : (
          <ul className="space-y-2.5">
            {snapshot.appointments.map((appt) => (
              <li
                key={appt.id}
                className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{appt.specialty}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      appt.status === 'CONFIRMADO'
                        ? 'bg-health-100 text-health-700'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {appt.status}
                  </span>
                </div>
                <p className="text-slate-600">{appt.professionalName}</p>
                <p className="text-slate-500">{formatDateTimePtBr(appt.startsAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
