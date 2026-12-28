'use client';

import { CalendarCheck2, CheckCircle2, Link2, Unlink } from 'lucide-react';
import { Skeleton } from '@/components/Skeleton';
import type { GoogleCalendarOption, GoogleCalendarStatus } from '@/types/admin';

interface GoogleCalendarIntegrationCardProps {
  googleStatus: GoogleCalendarStatus | null;
  googleCalendars: GoogleCalendarOption[];
  selectedCalendarId: string;
  loadingStatus: boolean;
  busy: boolean;
  onSelectCalendarId: (id: string) => void;
  onConnect: () => void;
  onSaveCalendar: () => void;
  onDisconnect: () => void;
}

export function GoogleCalendarIntegrationCard({
  googleStatus,
  googleCalendars,
  selectedCalendarId,
  loadingStatus,
  busy,
  onSelectCalendarId,
  onConnect,
  onSaveCalendar,
  onDisconnect
}: GoogleCalendarIntegrationCardProps) {
  return (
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
              Horários ocupados no Google bloqueiam a IA automaticamente e agendamentos confirmados
              aparecem na agenda.
            </p>
          </div>
        </div>
        {loadingStatus ? (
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

      {loadingStatus ? (
        <div role="status" aria-busy="true" className="space-y-3">
          <span className="sr-only">Carregando status do Google Agenda...</span>
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-9 w-48 rounded-xl" />
        </div>
      ) : (
        <>
          {googleStatus && !googleStatus.configured ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <strong>Credenciais Google OAuth ainda não configuradas no servidor.</strong> Preencha{' '}
              <code className="font-mono">GOOGLE_CLIENT_ID</code> e{' '}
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
                    onChange={(e) => onSelectCalendarId(e.target.value)}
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
                    disabled={busy}
                    onClick={onSaveCalendar}
                    className="sorlivia-btn-primary py-2"
                  >
                    Usar agenda
                  </button>
                </div>
              ) : null}

              <div className="pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onDisconnect}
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
              disabled={busy || (googleStatus !== null && !googleStatus.configured)}
              onClick={onConnect}
              className="sorlivia-btn-primary"
            >
              <Link2 className="h-3.5 w-3.5" />
              {busy ? 'Redirecionando...' : 'Conectar com Google Agenda'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
