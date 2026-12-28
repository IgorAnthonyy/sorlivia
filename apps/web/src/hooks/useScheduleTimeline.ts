'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/lib/apiClient';
import { DEFAULT_TIMEZONE, formatDayKey, formatDayLabelPtBr } from '@/lib/formatters';
import type { GoogleCalendarEventItem, GoogleCalendarStatus } from '@/types/admin';

export interface ScheduleProfessionalItem {
  id: string;
  name: string;
  cro: string;
  specialties: string[];
}

export interface ScheduleAppointmentItem {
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

export interface TimelineEntry {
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

export type TimelineDayGroup = [string, { dayLabel: string; items: TimelineEntry[] }];

export function useScheduleTimeline(clinicId?: string) {
  const [professionals, setProfessionals] = useState<ScheduleProfessionalItem[]>([]);
  const [appointments, setAppointments] = useState<ScheduleAppointmentItem[]>([]);
  const [googleStatus, setGoogleStatus] = useState<GoogleCalendarStatus | null>(null);
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEventItem[]>([]);
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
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
            if (syncRes.cancelled > 0) parts.push(`${syncRes.cancelled} cancelamento(s)`);
            if (syncRes.rescheduled > 0) parts.push(`${syncRes.rescheduled} reagendamento(s)`);
            setSyncNotice(
              `Sincronização com Google Agenda concluída: ${parts.join(' e ')} aplicado(s).`
            );
          }
        }

        const qs = clinicId ? `?clinicId=${encodeURIComponent(clinicId)}` : '';
        const [profRes, apptRes] = await Promise.all([
          apiRequest<{ seeded: boolean; professionals: ScheduleProfessionalItem[] }>(
            `/api/panel/professionals${qs}`
          ),
          apiRequest<{ timezone: string; appointments: ScheduleAppointmentItem[] }>(
            `/api/panel/appointments${qs}`
          )
        ]);
        setSeeded(profRes.seeded);
        setProfessionals(profRes.professionals ?? []);
        setAppointments(apptRes.appointments ?? []);
        setTimezone(apptRes.timezone ?? DEFAULT_TIMEZONE);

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
        if (match) linkedByAppt.set(appt.id, match);
      }
    }

    const external: GoogleCalendarEventItem[] = [];
    for (const ev of googleEvents) {
      if (linkedEventIds.has(ev.id)) continue;
      const evStartMs = Date.parse(ev.startsAt);
      const isLegacySorliviaDuplicate =
        ev.summary.startsWith('Sorlivia • ') && activeStartTimes.has(evStartMs);
      if (isLegacySorliviaDuplicate) {
        const legacyAppt = activeAppointments.find(
          (a) => !linkedByAppt.has(a.id) && Date.parse(a.startsAt) === evStartMs
        );
        if (legacyAppt) linkedByAppt.set(legacyAppt.id, ev);
        continue;
      }
      external.push(ev);
    }

    return {
      externalGoogleEvents: external,
      linkedGoogleByAppointmentId: linkedByAppt
    };
  }, [activeAppointments, googleEvents]);

  const timelineByDay = useMemo<TimelineDayGroup[]>(() => {
    const entries: TimelineEntry[] = [];
    const safeTz = timezone || DEFAULT_TIMEZONE;

    for (const appt of visibleAppointments) {
      const linkedGoogleEvent = linkedGoogleByAppointmentId.get(appt.id);
      entries.push({
        id: `sorlivia-${appt.id}`,
        dayKey: formatDayKey(appt.startsAt, safeTz),
        dayLabel: formatDayLabelPtBr(appt.startsAt, safeTz),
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
      entries.push({
        id: `google-${ev.id}`,
        dayKey: formatDayKey(ev.startsAt, safeTz),
        dayLabel: formatDayLabelPtBr(ev.startsAt, safeTz),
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

  return {
    professionals,
    activeAppointments,
    googleStatus,
    externalGoogleEventsCount: externalGoogleEvents.length,
    timezone,
    seeded,
    initialLoading,
    syncing,
    syncNotice,
    dismissSyncNotice: () => setSyncNotice(null),
    showCancelled,
    toggleShowCancelled: () => setShowCancelled((prev) => !prev),
    cancelledCount,
    confirmedCount,
    holdCount,
    timelineByDay,
    error,
    triggerManualSync: () => loadAll(true)
  };
}
