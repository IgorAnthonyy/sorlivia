'use client';

import { useState } from 'react';
import { ProfessionalFormModal } from '@/components/Admin/Professionals/ProfessionalFormModal';
import { ProfessionalsTable } from '@/components/Admin/Professionals/ProfessionalsTable';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { useProfessionalsAdmin } from '@/hooks/useProfessionalsAdmin';
import type { ProfessionalAdminItem } from '@/types/admin';

export function ProfessionalsAdminTab({ clinicId }: { clinicId: string }) {
  const {
    professionalsPagination,
    busy,
    deleting,
    feedback,
    saveProfessional,
    rotateIcs,
    deleteProfessional,
    copyIcs
  } = useProfessionalsAdmin(clinicId);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProf, setEditingProf] = useState<ProfessionalAdminItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProfessionalAdminItem | null>(null);

  if (!clinicId) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-900">
        Selecione uma clínica ativa primeiro.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <FeedbackBanner feedback={feedback} />

      <ProfessionalsTable
        items={professionalsPagination.items}
        pagination={professionalsPagination.pagination}
        pageSize={professionalsPagination.pageSize}
        loading={professionalsPagination.loading}
        busy={busy}
        onPageChange={professionalsPagination.setPage}
        onPageSizeChange={professionalsPagination.setPageSize}
        onOpenCreate={() => {
          setEditingProf(null);
          setModalOpen(true);
        }}
        onEdit={(prof) => {
          setEditingProf(prof);
          setModalOpen(true);
        }}
        onCopyIcs={copyIcs}
        onRotateIcs={rotateIcs}
        onRequestDelete={setDeleteTarget}
      />

      <ProfessionalFormModal
        open={modalOpen}
        editingProf={editingProf}
        busy={busy}
        onClose={() => {
          setModalOpen(false);
          setEditingProf(null);
        }}
        onSubmit={saveProfessional}
      />

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const targetId = deleteTarget.id;
          setDeleteTarget(null);
          await deleteProfessional(targetId);
        }}
        title="Remover ou desativar profissional?"
        itemName={deleteTarget?.name ?? ''}
        description="Se houver agendamentos históricos vinculados, o profissional será desativado para preservar o histórico clínico."
        confirmLabel="Confirmar remoção"
        loading={deleting}
      />
    </div>
  );
}
