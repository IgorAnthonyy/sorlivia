'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FeedbackMessage } from '@/components/FeedbackBanner';
import { apiRequest } from '@/lib/apiClient';
import { DEFAULT_TIMEZONE } from '@/lib/formatters';
import type { ClinicItem, GoogleCalendarOption, GoogleCalendarStatus } from '@/types/admin';

export interface UpdateClinicGeneralInput {
  name: string;
  technicalResponsibleName: string;
  technicalResponsibleCro: string;
  emergencyPhone: string;
  timezone: string;
}

export function useClinicSettingsAndGoogle(
  clinic: ClinicItem | null,
  onClinicUpdated: () => Promise<void>
) {
  const [savingClinic, setSavingClinic] = useState(false);
  const [googleStatus, setGoogleStatus] = useState<GoogleCalendarStatus | null>(null);
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendarOption[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState('primary');
  const [loadingGoogleStatus, setLoadingGoogleStatus] = useState(true);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const loadGoogleStatus = useCallback(async () => {
    if (!clinic?.id) {
      setLoadingGoogleStatus(false);
      return;
    }
    setLoadingGoogleStatus(true);
    try {
      const status = await apiRequest<GoogleCalendarStatus>(
        `/api/integrations/google/status?clinicId=${encodeURIComponent(clinic.id)}`
      );
      setGoogleStatus(status);
      if (status.connected) {
        const calRes = await apiRequest<{ calendars: GoogleCalendarOption[] }>(
          `/api/integrations/google/calendars?clinicId=${encodeURIComponent(clinic.id)}`
        ).catch(() => ({ calendars: [] }));
        const calendars = calRes.calendars ?? [];
        setGoogleCalendars(calendars);

        if (status.calendarId === 'primary') {
          const primaryCal = calendars.find((c) => c.primary);
          setSelectedCalendarId(primaryCal?.id ?? 'primary');
        } else if (status.calendarId) {
          const matched = calendars.find((c) => c.id === status.calendarId);
          setSelectedCalendarId(matched?.id ?? status.calendarId);
        } else if (calendars.length > 0) {
          const primaryCal = calendars.find((c) => c.primary);
          setSelectedCalendarId(primaryCal?.id ?? calendars[0].id);
        }
      } else {
        setGoogleCalendars([]);
        if (status.calendarId) setSelectedCalendarId(status.calendarId);
      }
    } catch {
      setGoogleStatus(null);
    } finally {
      setLoadingGoogleStatus(false);
    }
  }, [clinic?.id]);

  useEffect(() => {
    loadGoogleStatus();
  }, [loadGoogleStatus]);

  const saveClinic = useCallback(
    async (input: UpdateClinicGeneralInput): Promise<void> => {
      if (!clinic) return;
      setSavingClinic(true);
      setFeedback(null);
      try {
        await apiRequest(`/api/admin/clinics/${encodeURIComponent(clinic.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: input.name.trim(),
            technicalResponsibleName: input.technicalResponsibleName.trim(),
            technicalResponsibleCro: input.technicalResponsibleCro.trim(),
            emergencyPhone: input.emergencyPhone.trim() || null,
            timezone: input.timezone.trim() || DEFAULT_TIMEZONE
          })
        });
        await onClinicUpdated();
        setFeedback({ kind: 'ok', text: 'Dados da clínica atualizados com sucesso!' });
      } catch (err) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Erro ao atualizar clínica.'
        });
      } finally {
        setSavingClinic(false);
      }
    },
    [clinic, onClinicUpdated]
  );

  const connectGoogle = useCallback(async (): Promise<void> => {
    if (!clinic) return;
    setGoogleLoading(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ authUrl: string }>(
        `/api/integrations/google/auth-url?clinicId=${encodeURIComponent(clinic.id)}`
      );
      window.location.href = res.authUrl;
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao iniciar conexão com o Google.'
      });
      setGoogleLoading(false);
    }
  }, [clinic]);

  const selectGoogleCalendar = useCallback(async (): Promise<void> => {
    if (!clinic) return;
    setGoogleLoading(true);
    setFeedback(null);
    const calObj = googleCalendars.find((c) => c.id === selectedCalendarId);
    try {
      const updated = await apiRequest<GoogleCalendarStatus>(
        '/api/integrations/google/select-calendar',
        {
          method: 'PATCH',
          body: JSON.stringify({
            clinicId: clinic.id,
            calendarId: selectedCalendarId,
            calendarSummary: calObj?.summary ?? selectedCalendarId
          })
        }
      );
      setGoogleStatus(updated);
      setFeedback({ kind: 'ok', text: 'Agenda do Google selecionada e sincronizada!' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar agenda do Google.'
      });
    } finally {
      setGoogleLoading(false);
    }
  }, [clinic, googleCalendars, selectedCalendarId]);

  const disconnectGoogle = useCallback(async (): Promise<void> => {
    if (!clinic) return;
    setGoogleLoading(true);
    setFeedback(null);
    try {
      await apiRequest(
        `/api/integrations/google/disconnect?clinicId=${encodeURIComponent(clinic.id)}`,
        { method: 'DELETE' }
      );
      await loadGoogleStatus();
      setFeedback({ kind: 'ok', text: 'Google Agenda desconectado desta clínica.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao desconectar Google Agenda.'
      });
    } finally {
      setGoogleLoading(false);
    }
  }, [clinic, loadGoogleStatus]);

  return {
    savingClinic,
    googleStatus,
    googleCalendars,
    selectedCalendarId,
    setSelectedCalendarId,
    loadingGoogleStatus,
    googleLoading,
    feedback,
    saveClinic,
    connectGoogle,
    selectGoogleCalendar,
    disconnectGoogle
  };
}
