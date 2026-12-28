'use client';

import {
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  ExternalLink,
  RefreshCw,
  Stethoscope
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Skeleton } from '@/components/Skeleton';
import { apiRequest } from '@/lib/apiClient';
import type { GoogleCalendarEventItem, GoogleCalendarStatus } from '@/types/admin';

interface ProfessionalItem {
  id: string;
  name: string;
  cro: string;
  specialties: string[];
}

interface AppointmentItem {
  id: string;
  professionalId: string;
  professionalName: string;
  patientName: string;
  specialty: string;
  startsAt: string;
  endsAt: string;
  status: string;
  holdExpiresAt: string | null;
  googleEventId?: string | null;
}

interface TimelineEntry {
  id: string;
  dayKey: string;
  dayLabel: string;
  startsAt: string;
  endsAt: string;
  title: string;
  subtitle: string;
  badgeText: string;
  source: 'SORLIVIA' | 'GOOGLE_CALENDAR';
  status?: string;
  holdExpiresAt?: string | null;
  googleLinked?: boolean;
  htmlLink?: string | null;
}

interface ScheduleViewProps {
  clinicId?: string;
  onOpenGoogleSettings?: () => void;
}

export function ScheduleView({ clinicId, onOpenGoogleSettings }: ScheduleViewProps) {
  const [professionals, setProfessionals] = useState<ProfessionalItem[]>([]);
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [googleStatus, setGoogleStatus] = useState<GoogleCalendarStatus | null>(null);
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEventItem[]>([]);
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [seeded, setSeeded] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(
    async (manualSync = false) => {
      if (manualSync) {
        setSyncing(true);
        setSyncNotice(null);
      }
      try {
        if (manualSync && clinicId) {
          const syncRes = await apiRequest<{
            checked: number;
            cancelled: number;
            rescheduled: number;
          }>('/api/integrations/google/sync', {
            method: 'POST',
            body: JSON.stringify({ clinicId })
          }).catch(() => null);

          if (syncRes && (syncRes.cancelled > 0 || syncRes.rescheduled > 0)) {
            const parts: string[] = [];
            if (syncRes.cancelled > 0) {
              parts.push(`${syncRes.cancelled} cancelamento(s)`);
            }
            if (syncRes.rescheduled > 0) {
              parts.push(`${syncRes.rescheduled} reagendamento(s)`);
            }
            setSyncNotice(
              `Sincronização com Google Agenda concluída: ${parts.join(' e ')} aplicado(s).`
            );
          }
        }

        const qs = clinicId ? `?clinicId=${encodeURIComponent(clinicId)}` : '';
        const [profRes, apptRes] = await Promise.all([
          apiRequest<{ seeded: boolean; professionals: ProfessionalItem[] }>(
            `/api/panel/professionals${qs}`
          ),
          apiRequest<{ timezone: string; appointments: AppointmentItem[] }>(
            `/api/panel/appointments${qs}`
          )
        ]);
        setSeeded(profRes.seeded);
        setProfessionals(profRes.professionals ?? []);
        setAppointments(apptRes.appointments ?? []);
        setTimezone(apptRes.timezone ?? 'America/Sao_Paulo');

        if (clinicId) {
          const [gStatus, gEvents] = await Promise.all([
            apiRequest<GoogleCalendarStatus>(
              `/api/integrations/google/status?clinicId=${encodeURIComponent(clinicId)}`
            ).catch(() => null),
            apiRequest<{ events: GoogleCalendarEventItem[] }>(
              `/api/integrations/google/events?clinicId=${encodeURIComponent(clinicId)}`
            ).catch(() => ({ events: [] }))
          ]);
          setGoogleStatus(gStatus);
          setGoogleEvents(gEvents.events ?? []);
        } else {
          setGoogleStatus(null);
          setGoogleEvents([]);
        }

        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar agenda.');
      } finally {
        setInitialLoading(false);
        if (manualSync) setSyncing(false);
      }
    },
    [clinicId]
  );

  useEffect(() => {
    setInitialLoading(true);
    loadAll(false);
    const timer = setInterval(() => loadAll(false), 6000);
    return () => clearInterval(timer);
  }, [loadAll]);

  const activeAppointments = useMemo(() => {
    const nowMs = Date.now();
    return appointments.filter((a) => {
      if (a.status === 'CONFIRMADO') return true;
      if (a.status === 'HOLD') {
        return !a.holdExpiresAt || Date.parse(a.holdExpiresAt) > nowMs;
      }
      return false;
    });
  }, [appointments]);

  const cancelledCount = useMemo(
    () => appointments.filter((a) => a.status === 'CANCELADO').length,
    [appointments]
  );

  const visibleAppointments = useMemo(
    () => (showCancelled ? appointments : activeAppointments),
    [appointments, activeAppointments, showCancelled]
  );

  const { externalGoogleEvents, linkedGoogleByAppointmentId } = useMemo(() => {
    const googleById = new Map<string, GoogleCalendarEventItem>();
    for (const ev of googleEvents) {
      googleById.set(ev.id, ev);
    }

    const linkedEventIds = new Set<string>();
    const activeStartTimes = new Set<number>();
    const linkedByAppt = new Map<string, GoogleCalendarEventItem>();

    for (const appt of activeAppointments) {
      activeStartTimes.add(Date.parse(appt.startsAt));
      if (appt.googleEventId) {
        linkedEventIds.add(appt.googleEventId);
        const match = googleById.get(appt.googleEventId);
        if (match) {
          linkedByAppt.set(appt.id, match);
        }
      }
    }

    const external: GoogleCalendarEventItem[] = [];
    for (const ev of googleEvents) {
      if (linkedEventIds.has(ev.id)) {
        continue;
      }
      const evStartMs = Date.parse(ev.startsAt);
      const isLegacySorliviaDuplicate =
        ev.summary.startsWith('Sorlivia • ') && activeStartTimes.has(evStartMs);
      if (isLegacySorliviaDuplicate) {
        const legacyAppt = activeAppointments.find(
          (a) => !linkedByAppt.has(a.id) && Date.parse(a.startsAt) === evStartMs
        );
        if (legacyAppt) {
          linkedByAppt.set(legacyAppt.id, ev);
        }
        continue;
      }
      external.push(ev);
    }

    return {
      externalGoogleEvents: external,
      linkedGoogleByAppointmentId: linkedByAppt
    };
  }, [activeAppointments, googleEvents]);

  const timelineByDay = useMemo(() => {
    const entries: TimelineEntry[] = [];
    const safeTz = timezone || 'America/Sao_Paulo';

    for (const appt of visibleAppointments) {
      const startDate = new Date(appt.startsAt);
      const dayKey = startDate.toLocaleDateString('en-CA', { timeZone: safeTz });
      const dayLabel = startDate.toLocaleDateString('pt-BR', {
        timeZone: safeTz,
        weekday: 'long',
        day: '2-digit',
        month: '2-digit'
      });
      const linkedGoogleEvent = linkedGoogleByAppointmentId.get(appt.id);
      entries.push({
        id: `sorlivia-${appt.id}`,
        dayKey,
        dayLabel,
        startsAt: appt.startsAt,
        endsAt: appt.endsAt,
        title: `${appt.patientName} — ${appt.specialty}`,
        subtitle: appt.professionalName,
        badgeText: appt.status,
        source: 'SORLIVIA',
        status: appt.status,
        holdExpiresAt: appt.holdExpiresAt,
        googleLinked: Boolean(appt.googleEventId || linkedGoogleEvent),
        htmlLink: linkedGoogleEvent?.htmlLink ?? null
      });
    }

    for (const ev of externalGoogleEvents) {
      const startDate = new Date(ev.startsAt);
      const dayKey = startDate.toLocaleDateString('en-CA', { timeZone: safeTz });
      const dayLabel = startDate.toLocaleDateString('pt-BR', {
        timeZone: safeTz,
        weekday: 'long',
        day: '2-digit',
        month: '2-digit'
      });
      entries.push({
        id: `google-${ev.id}`,
        dayKey,
        dayLabel,
        startsAt: ev.startsAt,
        endsAt: ev.endsAt,
        title: ev.summary,
        subtitle: googleStatus?.calendarSummary ?? 'Google Agenda da Clínica',
        badgeText: 'Google Agenda',
        source: 'GOOGLE_CALENDAR',
        htmlLink: ev.htmlLink
      });
    }

    const statusOrder: Record<string, number> = {
      CONFIRMADO: 0,
      HOLD: 1,
      CANCELADO: 3
    };

    entries.sort((a, b) => {
      const timeDiff = Date.parse(a.startsAt) - Date.parse(b.startsAt);
      if (timeDiff !== 0) return timeDiff;
      const rankA = a.source === 'GOOGLE_CALENDAR' ? 2 : (statusOrder[a.status ?? ''] ?? 4);
      const rankB = b.source === 'GOOGLE_CALENDAR' ? 2 : (statusOrder[b.status ?? ''] ?? 4);
      return rankA - rankB;
    });

    const grouped = new Map<string, { dayLabel: string; items: TimelineEntry[] }>();
    for (const entry of entries) {
      const existing = grouped.get(entry.dayKey);
      if (existing) {
        existing.items.push(entry);
      } else {
        grouped.set(entry.dayKey, { dayLabel: entry.dayLabel, items: [entry] });
      }
    }
    return Array.from(grouped.entries());
  }, [
    visibleAppointments,
    externalGoogleEvents,
    linkedGoogleByAppointmentId,
    googleStatus?.calendarSummary,
    timezone
  ]);

  const confirmedCount = activeAppointments.filter((a) => a.status === 'CONFIRMADO').length;
  const holdCount = activeAppointments.filter((a) => a.status === 'HOLD').length;

  if (initialLoading) {
    return (
      <div role="status" aria-busy="true" aria-label="Carregando agenda" className="space-y-5">
        <span className="sr-only">Carregando agenda...</span>
        <div className="sorlivia-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-2xl shrink-0" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-72 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-9 w-36 rounded-xl" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="sorlivia-card p-4 flex items-center justify-between">
              <div className="space-y-2">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-7 w-12" />
              </div>
              <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
            </div>
          ))}
        </div>

        <div className="sorlivia-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-48" />
          </div>
          <Skeleton className="h-6 w-36 rounded-lg" />
          <div className="space-y-2.5">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200/80 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-4 w-64 max-w-full" />
                  <Skeleton className="h-3 w-40" />
                </div>
                <Skeleton className="h-6 w-24 rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1].map((idx) => (
            <div key={idx} className="sorlivia-card p-4 flex items-start gap-3">
              <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-56 max-w-full" />
                <Skeleton className="h-3 w-36" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!seeded) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        <strong>Banco ainda sem profissionais cadastrados.</strong> Cadastre doutores na aba{' '}
        <strong>Doutores</strong> ou execute <code className="font-mono">npm run db:seed</code>.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="sorlivia-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">
              Agenda Unificada da Clínica
            </h2>
            <p className="text-xs text-slate-500">
              Fuso {timezone} • Eventos do Google Agenda descontam automaticamente da disponibilidade
              da IA.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {googleStatus?.connected ? (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 border border-sky-200 px-3 py-1 text-xs font-semibold text-sky-800">
                <CalendarCheck2 className="h-3.5 w-3.5" />
                {googleStatus.calendarSummary ?? 'Google Conectado'}
              </span>
              <button
                type="button"
                disabled={syncing}
                onClick={() => loadAll(true)}
                className="sorlivia-btn-secondary py-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Sincronizando...' : 'Sincronizar'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenGoogleSettings}
              className="sorlivia-btn-primary"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Conectar Google Agenda
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="sorlivia-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Confirmados (Sorlivia)</p>
            <p className="mt-1 font-display text-2xl font-bold text-health-700">{confirmedCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-health-50 text-health-700">
            <CalendarCheck2 className="h-5 w-5" />
          </div>
        </div>

        <div className="sorlivia-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Pré-reservas (HOLD)</p>
            <p className="mt-1 font-display text-2xl font-bold text-amber-700">{holdCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <CalendarClock className="h-5 w-5" />
          </div>
        </div>

        <div className="sorlivia-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Eventos Google Agenda</p>
            <p className="mt-1 font-display text-2xl font-bold text-sky-700">
              {externalGoogleEvents.length}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
            <CalendarDays className="h-5 w-5" />
          </div>
        </div>
      </div>

      {syncNotice ? (
        <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-2.5 text-xs font-medium text-sky-900 flex items-center justify-between gap-3">
          <span>{syncNotice}</span>
          <button
            type="button"
            onClick={() => setSyncNotice(null)}
            className="cursor-pointer text-sky-700 hover:underline font-semibold"
          >
            Fechar
          </button>
        </div>
      ) : null}

      {error ? (
        <p className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
          {error}
        </p>
      ) : null}

      <div className="sorlivia-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Linha do Tempo por Dia
          </h3>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-health-700">
              <span className="h-2.5 w-2.5 rounded-full bg-health-600" />
              Confirmado
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-700">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              HOLD
            </span>
            <span className="inline-flex items-center gap-1.5 text-sky-700">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
              Google Agenda
            </span>
            {cancelledCount > 0 ? (
              <button
                type="button"
                onClick={() => setShowCancelled((prev) => !prev)}
                className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100"
              >
                {showCancelled
                  ? `Ocultar cancelados (${cancelledCount})`
                  : `Mostrar cancelados (${cancelledCount})`}
              </button>
            ) : null}
          </div>
        </div>

        {timelineByDay.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-500">
            Nenhum agendamento ou evento encontrado para os próximos dias. Teste agendar pelo
            Simulador WhatsApp ou conecte a Google Agenda.
          </div>
        ) : (
          <div className="space-y-5">
            {timelineByDay.map(([dayKey, group]) => (
              <div key={dayKey} className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-brand-800 bg-brand-50/70 inline-block rounded-lg px-2.5 py-1 capitalize">
                  {group.dayLabel}
                </h4>
                <div className="space-y-2">
                  {group.items.map((item) => {
                    const accentBar =
                      item.source === 'GOOGLE_CALENDAR'
                        ? 'border-l-sky-500 bg-sky-50/35 border-sky-200/80'
                        : item.status === 'CONFIRMADO'
                          ? 'border-l-health-600 bg-white border-slate-200/90'
                          : item.status === 'HOLD'
                            ? 'border-l-amber-500 bg-amber-50/30 border-amber-200/80'
                            : 'border-l-slate-300 bg-white border-slate-200/90';

                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl border border-l-4 p-3.5 flex flex-wrap items-start justify-between gap-3 transition hover:shadow-sm ${accentBar}`}
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            <span className="font-mono text-xs font-bold text-brand-700 mr-2">
                              {new Date(item.startsAt).toLocaleTimeString('pt-BR', {
                                timeZone: timezone || 'America/Sao_Paulo',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}{' '}
                              –{' '}
                              {new Date(item.endsAt).toLocaleTimeString('pt-BR', {
                                timeZone: timezone || 'America/Sao_Paulo',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </span>
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600">{item.subtitle}</p>
                          {item.status === 'HOLD' && item.holdExpiresAt ? (
                            <p className="mt-1 text-[11px] font-medium text-amber-800">
                              Pré-reserva expira às{' '}
                              {new Date(item.holdExpiresAt).toLocaleTimeString('pt-BR', {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-2">
                          {item.source === 'SORLIVIA' && item.googleLinked ? (
                            <span className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                              Google
                            </span>
                          ) : null}
                          {item.htmlLink ? (
                            <a
                              href={item.htmlLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                            >
                              Abrir
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              item.source === 'GOOGLE_CALENDAR'
                                ? 'bg-sky-100 text-sky-800'
                                : item.status === 'CONFIRMADO'
                                  ? 'bg-health-100 text-health-700'
                                  : item.status === 'HOLD'
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.badgeText}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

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
    </div>
  );
}
