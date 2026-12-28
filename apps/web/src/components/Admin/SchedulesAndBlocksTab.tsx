'use client';

import { useState } from 'react';
import { AvailabilityRuleModal } from '@/components/Admin/Schedules/AvailabilityRuleModal';
import { AvailabilityRulesSection } from '@/components/Admin/Schedules/AvailabilityRulesSection';
import { ScheduleBlockModal } from '@/components/Admin/Schedules/ScheduleBlockModal';
import { ScheduleBlocksSection } from '@/components/Admin/Schedules/ScheduleBlocksSection';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { useSchedulesAndBlocks, type DeleteRuleTarget } from '@/hooks/useSchedulesAndBlocks';
import type { ScheduleBlockItem } from '@/types/admin';

export function SchedulesAndBlocksTab({ clinicId }: { clinicId: string }) {
  const {
    professionals,
    selectedProfId,
    selectedProfName,
    selectProfessional,
    rulesPagination,
    blocksPagination,
    busy,
    deleting,
    feedback,
    addRule,
    deleteRule,
    addBlock,
    deleteBlock
  } = useSchedulesAndBlocks(clinicId);

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [deleteRuleTarget, setDeleteRuleTarget] = useState<DeleteRuleTarget | null>(null);
  const [deleteBlockTarget, setDeleteBlockTarget] = useState<ScheduleBlockItem | null>(null);

  if (!clinicId) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-900">
        Selecione uma clínica ativa primeiro.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <FeedbackBanner feedback={feedback} />

      <AvailabilityRulesSection
        professionals={professionals}
        selectedProfId={selectedProfId}
        onSelectProf={selectProfessional}
        rules={rulesPagination.items}
        pagination={rulesPagination.pagination}
        pageSize={rulesPagination.pageSize}
        loading={rulesPagination.loading}
        busy={busy}
        onPageChange={rulesPagination.setPage}
        onPageSizeChange={rulesPagination.setPageSize}
        onOpenCreateModal={() => setRuleModalOpen(true)}
        onRequestDelete={setDeleteRuleTarget}
      />

      <ScheduleBlocksSection
        blocks={blocksPagination.items}
        pagination={blocksPagination.pagination}
        pageSize={blocksPagination.pageSize}
        loading={blocksPagination.loading}
        busy={busy}
        onPageChange={blocksPagination.setPage}
        onPageSizeChange={blocksPagination.setPageSize}
        onOpenCreateModal={() => setBlockModalOpen(true)}
        onRequestDelete={setDeleteBlockTarget}
      />

      <AvailabilityRuleModal
        open={ruleModalOpen}
        professionalName={selectedProfName}
        busy={busy}
        onClose={() => setRuleModalOpen(false)}
        onSubmit={addRule}
      />

      <ScheduleBlockModal
        open={blockModalOpen}
        professionals={professionals}
        busy={busy}
        onClose={() => setBlockModalOpen(false)}
        onSubmit={addBlock}
      />

      <ConfirmDeleteModal
        open={Boolean(deleteRuleTarget)}
        onClose={() => setDeleteRuleTarget(null)}
        onConfirm={async () => {
          if (!deleteRuleTarget) return;
          const targetId = deleteRuleTarget.id;
          setDeleteRuleTarget(null);
          await deleteRule(targetId);
        }}
        title="Remover turno semanal?"
        itemName={deleteRuleTarget?.label ?? ''}
        description="A IA deixará de oferecer novos horários neste turno recorrente."
        loading={deleting}
      />

      <ConfirmDeleteModal
        open={Boolean(deleteBlockTarget)}
        onClose={() => setDeleteBlockTarget(null)}
        onConfirm={async () => {
          if (!deleteBlockTarget) return;
          const targetId = deleteBlockTarget.id;
          setDeleteBlockTarget(null);
          await deleteBlock(targetId);
        }}
        title="Remover bloqueio de agenda?"
        itemName={deleteBlockTarget?.reason ?? ''}
        description="Os horários deste período voltarão a ficar disponíveis conforme a grade semanal."
        loading={deleting}
      />
    </div>
  );
}
