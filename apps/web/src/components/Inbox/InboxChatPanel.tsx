'use client';

import { Bot, Send, UserCheck, UserRound } from 'lucide-react';
import type { FormEvent } from 'react';
import { Skeleton } from '@/components/Skeleton';
import type { PanelInboxItem } from '@/hooks/useInboxConversations';
import { formatTimePtBr } from '@/lib/formatters';

interface InboxChatPanelProps {
  selected: PanelInboxItem | null;
  initialLoading: boolean;
  replyText: string;
  busy: boolean;
  onReplyTextChange: (value: string) => void;
  onTogglePause: (conv: PanelInboxItem) => void;
  onSendReply: () => void;
}

export function InboxChatPanel({
  selected,
  initialLoading,
  replyText,
  busy,
  onReplyTextChange,
  onTogglePause,
  onSendReply
}: InboxChatPanelProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSendReply();
  };

  return (
    <section className="lg:col-span-7 sorlivia-card p-5 flex flex-col justify-between min-h-[520px]">
      {initialLoading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label="Carregando mensagens"
          className="flex flex-1 flex-col justify-between space-y-5"
        >
          <span className="sr-only">Carregando mensagens...</span>
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-28" />
                </div>
              </div>
              <Skeleton className="h-9 w-36 rounded-xl" />
            </div>
            <div className="space-y-3 py-2">
              <Skeleton className="h-14 w-3/4 rounded-2xl" />
              <Skeleton className="ml-auto h-16 w-2/3 rounded-2xl" />
              <Skeleton className="h-12 w-1/2 rounded-2xl" />
            </div>
          </div>
          <div className="flex gap-2 border-t border-slate-100 pt-4">
            <Skeleton className="h-10 flex-1 rounded-xl" />
            <Skeleton className="h-10 w-28 rounded-xl" />
          </div>
        </div>
      ) : !selected ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center p-8 text-slate-400">
          <UserRound className="h-10 w-10 mb-2 text-slate-300" />
          <p className="text-sm font-medium text-slate-500">
            Selecione uma conversa na fila ao lado para visualizar o histórico.
          </p>
        </div>
      ) : (
        <>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">
                  {selected.patientName.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {selected.patientName}
                  </h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        selected.aiPaused
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-health-50 text-health-700'
                      }`}
                    >
                      {selected.aiPaused ? 'Atendimento Humano' : 'IA Ativa'}
                    </span>
                    <span>
                      Estado: <code className="font-mono text-slate-700">{selected.state}</code>
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => onTogglePause(selected)}
                className={
                  selected.aiPaused
                    ? 'sorlivia-btn-accent'
                    : 'inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition disabled:opacity-50'
                }
              >
                {selected.aiPaused ? (
                  <>
                    <Bot className="h-3.5 w-3.5" />
                    Devolver para IA
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3.5 w-3.5" />
                    Assumir Atendimento
                  </>
                )}
              </button>
            </div>

            {selected.summary ? (
              <div className="my-4 rounded-xl bg-brand-50/60 border border-brand-200/70 p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
                  Resumo para a recepção
                </p>
                <p className="mt-1 text-sm text-slate-800">{selected.summary}</p>
              </div>
            ) : null}

            <div className="space-y-3 py-2 max-h-[340px] overflow-y-auto pr-1">
              {selected.messages.map((msg) => {
                const isPatient = msg.author === 'PATIENT';
                const isHuman = msg.author === 'HUMAN';
                return (
                  <div
                    key={msg.id}
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                      isPatient
                        ? 'bg-slate-100 text-slate-800 rounded-tl-sm'
                        : isHuman
                          ? 'ml-auto bg-amber-600 text-white rounded-tr-sm'
                          : 'ml-auto bg-brand-600 text-white rounded-tr-sm'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.contentText}</p>
                    <span className="mt-1 block text-[10px] opacity-80">
                      {isPatient ? 'Paciente' : isHuman ? 'Recepção' : 'Sorlivia IA'} •{' '}
                      {formatTimePtBr(msg.createdAt)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 pt-4 border-t border-slate-100 flex gap-2">
            <input
              type="text"
              value={replyText}
              onChange={(e) => onReplyTextChange(e.target.value)}
              placeholder="Responder como recepção (mantém a IA pausada)..."
              className="sorlivia-input flex-1"
            />
            <button
              type="submit"
              disabled={busy || !replyText.trim()}
              className="sorlivia-btn-primary px-4"
            >
              <Send className="h-3.5 w-3.5" />
              Responder
            </button>
          </form>
        </>
      )}
    </section>
  );
}
