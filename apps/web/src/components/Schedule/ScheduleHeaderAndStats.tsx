'use client';

import { CalendarCheck2, CalendarClock, CalendarDays, RefreshCw } from 'lucide-react';
import type { GoogleCalendarStatus } from '@/types/admin';

interface ScheduleHeaderAndStatsProps {
  timezone: string;
  googleStatus: GoogleCalendarStatus | null;
  syncing: boolean;
  confirmedCount: number;
  holdCount: number;
  externalGoogleEventsCount: number;
  onManualSync: () => void;
  onOpenGoogleSettings?: () => void;
}

export function ScheduleHeaderAndStats({
  timezone,
  googleStatus,
  syncing,
  confirmedCount,
  holdCount,
  externalGoogleEventsCount,
  onManualSync,
  onOpenGoogleSettings
}: ScheduleHeaderAndStatsProps) {
  return (
    <>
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
                onClick={onManualSync}
                className="sorlivia-btn-secondary py-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Sincronizando...' : 'Sincronizar'}
              </button>
            </>
          ) : (
            <button type="button" onClick={onOpenGoogleSettings} className="sorlivia-btn-primary">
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
              {externalGoogleEventsCount}
            </p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
            <CalendarDays className="h-5 w-5" />
          </div>
        </div>
      </div>
    </>
  );
}
