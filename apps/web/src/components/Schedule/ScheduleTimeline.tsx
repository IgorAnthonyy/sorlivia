'use client';

import { ExternalLink } from 'lucide-react';
import type { TimelineDayGroup } from '@/hooks/useScheduleTimeline';
import { DEFAULT_TIMEZONE, formatTimePtBr } from '@/lib/formatters';

interface ScheduleTimelineProps {
  timelineByDay: TimelineDayGroup[];
  timezone: string;
  cancelledCount: number;
  showCancelled: boolean;
  onToggleShowCancelled: () => void;
}

export function ScheduleTimeline({
  timelineByDay,
  timezone,
  cancelledCount,
  showCancelled,
  onToggleShowCancelled
}: ScheduleTimelineProps) {
  const safeTz = timezone || DEFAULT_TIMEZONE;

  return (
    <div className="sorlivia-card p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <h3 className="font-display text-sm font-bold text-slate-900">Linha do Tempo por Dia</h3>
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
              onClick={onToggleShowCancelled}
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
                            {formatTimePtBr(item.startsAt, safeTz)} –{' '}
                            {formatTimePtBr(item.endsAt, safeTz)}
                          </span>
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600">{item.subtitle}</p>
                        {item.status === 'HOLD' && item.holdExpiresAt ? (
                          <p className="mt-1 text-[11px] font-medium text-amber-800">
                            Pré-reserva expira às {formatTimePtBr(item.holdExpiresAt)}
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
  );
}
