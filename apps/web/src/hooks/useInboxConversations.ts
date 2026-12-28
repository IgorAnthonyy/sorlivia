'use client';

import { useCallback, useEffect, useState } from 'react';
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

export function useInboxConversations(
  clinicId?: string,
  onP0CountChange?: (count: number) => void
) {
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

  const togglePause = useCallback(
    async (conv: PanelInboxItem) => {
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
    },
    [loadInbox]
  );

  const sendHumanReply = useCallback(async () => {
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
  }, [selected, replyText, busy, loadInbox]);

  return {
    data,
    initialLoading,
    selected,
    selectConversation: setSelectedId,
    replyText,
    setReplyText,
    busy,
    error,
    togglePause,
    sendHumanReply
  };
}
