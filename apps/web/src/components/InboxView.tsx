'use client';

import {
  AlertTriangle,
  Bot,
  Inbox as InboxIcon,
  Send,
  UserCheck,
  UserRound
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Skeleton } from '@/components/Skeleton';
import { apiRequest } from '@/lib/apiClient';

export interface PanelInboxItem {
  id: string;
  patientName: string;
  state: string;
  aiPaused: boolean;
  handoffPriority: 'P0' | 'P1' | 'P2' | null;
  handoffReason: string | null;
  summary: string | null;
  updatedAt: string;
  messages: Array<{
    id: string;
    author: string;
    type: string;
    contentText: string | null;
    mediaStorageKey: string | null;
    createdAt: string;
  }>;
}

interface InboxResponse {
  clinicName: string;
  seeded: boolean;
  conversations: PanelInboxItem[];
}

export function InboxView({
  clinicId,
  onP0CountChange
}: {
  clinicId?: string;
  onP0CountChange?: (count: number) => void;
}) {
  const [data, setData] = useState<InboxResponse | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    try {
      const qs = clinicId ? `?clinicId=${encodeURIComponent(clinicId)}` : '';
      const res = await apiRequest<InboxResponse>(`/api/panel/inbox${qs}`);
      setData(res);
      setError(null);
      const p0Count = res.conversations.filter((c) => c.handoffPriority === 'P0').length;
      onP0CountChange?.(p0Count);
      setSelectedId((prev) =>
        prev && res.conversations.some((c) => c.id === prev)
          ? prev
          : (res.conversations[0]?.id ?? null)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar Inbox.');
    } finally {
      setInitialLoading(false);
    }
  }, [clinicId, onP0CountChange]);

  useEffect(() => {
    setInitialLoading(true);
    loadInbox();
    const timer = setInterval(loadInbox, 3000);
    return () => clearInterval(timer);
  }, [loadInbox]);

  const selected =
    data?.conversations.find((c) => c.id === selectedId) ?? data?.conversations[0] ?? null;

  const handleTogglePause = async (conv: PanelInboxItem) => {
    setBusy(true);
    try {
      const endpoint = conv.aiPaused
        ? `/api/panel/conversations/${conv.id}/release`
        : `/api/panel/conversations/${conv.id}/takeover`;
      await apiRequest(endpoint, { method: 'POST', body: JSON.stringify({}) });
      await loadInbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar estado da IA.');
    } finally {
      setBusy(false);
    }
  };

  const handleHumanReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim() || busy) return;
    setBusy(true);
    try {
      await apiRequest(`/api/panel/conversations/${selected.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ text: replyText.trim() })
      });
      setReplyText('');
      await loadInbox();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar resposta humana.');
    } finally {
      setBusy(false);
    }
  };

  if (data && !data.seeded) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        <strong>Banco ainda sem clínica cadastrada.</strong> Execute a migration inicial e rode{' '}
        <code className="font-mono">npm run db:seed</code> para criar a Clínica Sorlivia Demo.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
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
              <p className="text-xs text-slate-500">{data?.clinicName ?? 'Carregando fila...'}</p>
            </div>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
            {data?.conversations.length ?? 0}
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
        ) : !data || data.conversations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
            Nenhuma conversa registrada ainda. Envie uma mensagem na aba{' '}
            <strong className="text-slate-700">Simulador WhatsApp</strong> para acompanhar aqui em
            tempo real.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
            {data.conversations.map((conv) => {
              const priorityLabel = conv.handoffPriority ?? 'IA';
              const badgeStyles =
                priorityLabel === 'P0'
                  ? 'bg-red-600 text-white border-red-600'
                  : priorityLabel === 'P1'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : priorityLabel === 'P2'
                      ? 'bg-sky-100 text-sky-900 border-sky-200'
                      : 'bg-health-50 text-health-700 border-emerald-200';

              const isSelected = selected?.id === conv.id;

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setSelectedId(conv.id)}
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
                    <span className="text-slate-400">
                      {new Date(conv.updatedAt).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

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
                  onClick={() => handleTogglePause(selected)}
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
                        {new Date(msg.createdAt).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <form
              onSubmit={handleHumanReply}
              className="mt-4 pt-4 border-t border-slate-100 flex gap-2"
            >
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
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
    </div>
  );
}
