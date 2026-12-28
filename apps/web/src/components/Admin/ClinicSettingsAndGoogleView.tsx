'use client';

import { Building2, CalendarCheck2, CheckCircle2, Link2, Unlink } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Skeleton } from '@/components/Skeleton';
import { apiRequest } from '@/lib/apiClient';
import type { ClinicItem, GoogleCalendarOption, GoogleCalendarStatus } from '@/types/admin';

interface ClinicSettingsAndGoogleViewProps {
  clinic: ClinicItem | null;
  onClinicUpdated: () => Promise<void>;
}

export function ClinicSettingsAndGoogleView({
  clinic,
  onClinicUpdated
}: ClinicSettingsAndGoogleViewProps) {
  const [name, setName] = useState('');
  const [technicalResponsibleName, setTechnicalResponsibleName] = useState('');
  const [technicalResponsibleCro, setTechnicalResponsibleCro] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [savingClinic, setSavingClinic] = useState(false);

  const [googleStatus, setGoogleStatus] = useState<GoogleCalendarStatus | null>(null);
  const [googleCalendars, setGoogleCalendars] = useState<GoogleCalendarOption[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState('primary');
  const [loadingGoogleStatus, setLoadingGoogleStatus] = useState(true);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!clinic) return;
    setName(clinic.name);
    setTechnicalResponsibleName(clinic.technicalResponsibleName);
    setTechnicalResponsibleCro(clinic.technicalResponsibleCro);
    setEmergencyPhone(clinic.emergencyPhone ?? '');
    setTimezone(clinic.timezone);
  }, [clinic]);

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

  const handleSaveClinic = async (e: FormEvent) => {
    e.preventDefault();
    if (!clinic) return;
    setSavingClinic(true);
    setFeedback(null);

    try {
      await apiRequest(`/api/admin/clinics/${encodeURIComponent(clinic.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          technicalResponsibleName: technicalResponsibleName.trim(),
          technicalResponsibleCro: technicalResponsibleCro.trim(),
          emergencyPhone: emergencyPhone.trim() || null,
          timezone: timezone.trim() || 'America/Sao_Paulo'
        })
      });
      await onClinicUpdated();
      setFeedback({ type: 'ok', text: 'Dados da clínica atualizados com sucesso!' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao atualizar clínica.'
      });
    } finally {
      setSavingClinic(false);
    }
  };

  const handleConnectGoogle = async () => {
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
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao iniciar conexão com o Google.'
      });
      setGoogleLoading(false);
    }
  };

  const handleSelectCalendar = async () => {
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
      setFeedback({ type: 'ok', text: 'Agenda do Google selecionada e sincronizada!' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao salvar agenda do Google.'
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    if (!clinic) return;
    setGoogleLoading(true);
    setFeedback(null);
    try {
      await apiRequest(
        `/api/integrations/google/disconnect?clinicId=${encodeURIComponent(clinic.id)}`,
        { method: 'DELETE' }
      );
      await loadGoogleStatus();
      setFeedback({ type: 'ok', text: 'Google Agenda desconectado desta clínica.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao desconectar Google Agenda.'
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  if (!clinic) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Carregando configurações da clínica"
        className="grid grid-cols-1 lg:grid-cols-2 gap-5"
      >
        <span className="sr-only">Carregando configurações da clínica...</span>
        <div className="sorlivia-card p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-10 w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
          <Skeleton className="h-9 w-44 rounded-xl" />
        </div>
        <div className="sorlivia-card p-6 space-y-4 h-fit">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <Skeleton className="h-10 w-10 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-9 w-48 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleSaveClinic} className="sorlivia-card p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Dados da Clínica (CFO / LGPD)
              </h2>
              <p className="text-xs text-slate-500">
                Informações usadas pela IA nas respostas ao paciente e nos avisos éticos.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nome da clínica
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sorlivia-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Responsável Técnico
              </label>
              <input
                type="text"
                required
                value={technicalResponsibleName}
                onChange={(e) => setTechnicalResponsibleName(e.target.value)}
                className="sorlivia-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">CRO</label>
              <input
                type="text"
                required
                value={technicalResponsibleCro}
                onChange={(e) => setTechnicalResponsibleCro(e.target.value)}
                className="sorlivia-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Telefone de urgência (P0)
              </label>
              <input
                type="text"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                placeholder="(11) 99999-0000"
                className="sorlivia-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Fuso horário</label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="sorlivia-input"
              />
            </div>
          </div>

          <p className="rounded-xl border border-brand-200/70 bg-brand-50/50 px-3.5 py-2.5 text-xs text-brand-900">
            Valores e descrições dos atendimentos (incluindo consulta de avaliação) são gerenciados
            na aba <strong>Serviços &amp; Preços</strong>.
          </p>

          <button type="submit" disabled={savingClinic} className="sorlivia-btn-primary">
            {savingClinic ? 'Salvando...' : 'Salvar dados da clínica'}
          </button>
        </form>

        <div className="sorlivia-card p-6 space-y-4 h-fit">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <CalendarCheck2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Conectar Google Agenda
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Horários ocupados no Google bloqueiam a IA automaticamente e agendamentos
                  confirmados aparecem na agenda.
                </p>
              </div>
            </div>
            {loadingGoogleStatus ? (
              <Skeleton className="h-6 w-24 rounded-full shrink-0" />
            ) : (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${
                  googleStatus?.connected
                    ? 'bg-health-100 text-health-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {googleStatus?.connected ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                {googleStatus?.connected ? 'Conectado' : 'Não conectado'}
              </span>
            )}
          </div>

          {loadingGoogleStatus ? (
            <div role="status" aria-busy="true" className="space-y-3">
              <span className="sr-only">Carregando status do Google Agenda...</span>
              <Skeleton className="h-20 w-full rounded-xl" />
              <Skeleton className="h-9 w-48 rounded-xl" />
            </div>
          ) : (
            <>
              {googleStatus && !googleStatus.configured ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <strong>Credenciais Google OAuth ainda não configuradas no servidor.</strong>{' '}
                  Preencha <code className="font-mono">GOOGLE_CLIENT_ID</code> e{' '}
                  <code className="font-mono">GOOGLE_CLIENT_SECRET</code> no arquivo{' '}
                  <code className="font-mono">.env</code> para habilitar a conexão.
                </div>
              ) : null}

              {googleStatus?.connected ? (
                <div className="space-y-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                  <div className="text-xs text-slate-700 space-y-1.5">
                    <p>
                      <strong>Conta Google:</strong> {googleStatus.googleAccountEmail ?? 'Conectada'}
                    </p>
                    <p>
                      <strong>Agenda sincronizada:</strong>{' '}
                      {googleStatus.calendarSummary ?? googleStatus.calendarId}
                    </p>
                    {googleStatus.lastSyncedAt ? (
                      <p className="text-slate-500">
                        Última sincronização:{' '}
                        {new Date(googleStatus.lastSyncedAt).toLocaleString('pt-BR')}
                      </p>
                    ) : null}
                  </div>

                  {googleCalendars.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <select
                        value={selectedCalendarId}
                        onChange={(e) => setSelectedCalendarId(e.target.value)}
                        className="sorlivia-input flex-1 py-1.5 text-xs"
                      >
                        {googleCalendars.map((cal) => (
                          <option key={cal.id} value={cal.id}>
                            {cal.summary} {cal.primary ? '(Principal)' : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={googleLoading}
                        onClick={handleSelectCalendar}
                        className="sorlivia-btn-primary py-2"
                      >
                        Usar agenda
                      </button>
                    </div>
                  ) : null}

                  <div className="pt-1">
                    <button
                      type="button"
                      disabled={googleLoading}
                      onClick={handleDisconnectGoogle}
                      className="sorlivia-btn-danger"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      Desconectar Google Agenda
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={googleLoading || (googleStatus !== null && !googleStatus.configured)}
                  onClick={handleConnectGoogle}
                  className="sorlivia-btn-primary"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {googleLoading ? 'Redirecionando...' : 'Conectar com Google Agenda'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
