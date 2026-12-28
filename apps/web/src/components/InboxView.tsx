'use client';

import { InboxChatPanel } from '@/components/Inbox/InboxChatPanel';
import { InboxConversationList } from '@/components/Inbox/InboxConversationList';
import { useInboxConversations, type PanelInboxItem } from '@/hooks/useInboxConversations';

export type { PanelInboxItem };

export function InboxView({
  clinicId,
  onP0CountChange
}: {
  clinicId?: string;
  onP0CountChange?: (count: number) => void;
}) {
  const {
    data,
    initialLoading,
    selected,
    selectConversation,
    replyText,
    setReplyText,
    busy,
    error,
    togglePause,
    sendHumanReply
  } = useInboxConversations(clinicId, onP0CountChange);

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
      <InboxConversationList
        clinicName={data?.clinicName}
        conversations={data?.conversations ?? []}
        selectedId={selected?.id ?? null}
        initialLoading={initialLoading}
        error={error}
        onSelect={selectConversation}
      />

      <InboxChatPanel
        selected={selected}
        initialLoading={initialLoading}
        replyText={replyText}
        busy={busy}
        onReplyTextChange={setReplyText}
        onTogglePause={togglePause}
        onSendReply={sendHumanReply}
      />
    </div>
  );
}
