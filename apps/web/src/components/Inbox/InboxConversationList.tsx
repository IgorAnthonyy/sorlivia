'use client';

import { AlertTriangle, Bot, Inbox as InboxIcon, UserCheck } from 'lucide-react';
import { Skeleton } from '@/components/Skeleton';
import type { PanelInboxItem } from '@/hooks/useInboxConversations';
import { formatTimePtBr } from '@/lib/formatters';

interface InboxConversationListProps {
  clinicName?: string;
  conversations: PanelInboxItem[];
  selectedId: string | null;
  initialLoading: boolean;
  error: string | null;
  onSelect: (id: string) => void;
}

export function InboxConversationList({
  clinicName,
  conversations,
  selectedId,
  initialLoading,
  error,
  onSelect
}: InboxConversationListProps) {
  return (
    <section className="lg:col-span-5 sorlivia-card p-5 flex flex-col">
      <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <InboxIcon className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Central de Atendimento
            </h2>
            <p className="text-xs text-slate-500">{clinicName ?? 'Carregando fila...'}</p>
          </div>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
          {conversations.length}
        </span>
      </div>

      {error ? (
        <p className="mb-3 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
          {error}
        </p>
      ) : null}

      {initialLoading ? (
        <div role="status" aria-busy="true" aria-label="Carregando conversas" className="space-y-2.5">
          <span className="sr-only">Carregando conversas...</span>
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="rounded-xl border border-slate-200/80 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-5 w-12 rounded-full" />
              </div>
              <Skeleton className="h-3 w-full" />
              <div className="flex items-center justify-between pt-1">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-10" />
              </div>
            </div>
          ))}
        </div>
      ) : conversations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
          Nenhuma conversa registrada ainda. Envie uma mensagem na aba{' '}
          <strong className="text-slate-700">Simulador WhatsApp</strong> para acompanhar aqui em
          tempo real.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
          {conversations.map((conv) => {
            const priorityLabel = conv.handoffPriority ?? 'IA';
            const badgeStyles =
              priorityLabel === 'P0'
                ? 'bg-red-600 text-white border-red-600'
                : priorityLabel === 'P1'
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : priorityLabel === 'P2'
                    ? 'bg-sky-100 text-sky-900 border-sky-200'
                    : 'bg-health-50 text-health-700 border-emerald-200';

            const isSelected = selectedId === conv.id;

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelect(conv.id)}
                className={`w-full cursor-pointer rounded-xl border p-3.5 text-left transition duration-150 ${
                  isSelected
                    ? 'border-brand-600 bg-brand-50/60 shadow-sm'
                    : 'border-slate-200/90 bg-white hover:border-brand-200 hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900 truncate">
                    {conv.patientName}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeStyles}`}
                  >
                    {priorityLabel === 'P0' ? <AlertTriangle className="h-3 w-3" /> : null}
                    {priorityLabel}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 line-clamp-2">
                  {conv.handoffReason ?? conv.summary ?? conv.state}
                </p>
                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      conv.aiPaused ? 'text-amber-700' : 'text-health-700'
                    }`}
                  >
                    {conv.aiPaused ? (
                      <>
                        <UserCheck className="h-3.5 w-3.5" />
                        IA Pausada (Humano)
                      </>
                    ) : (
                      <>
                        <Bot className="h-3.5 w-3.5" />
                        IA Ativa
                      </>
                    )}
                  </span>
                  <span className="text-slate-400">{formatTimePtBr(conv.updatedAt)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
