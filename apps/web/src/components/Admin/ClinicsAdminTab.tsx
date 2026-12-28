'use client';

import { useState } from 'react';
import { ClinicFormModal } from '@/components/Admin/Clinics/ClinicFormModal';
import { ClinicsTable } from '@/components/Admin/Clinics/ClinicsTable';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { useClinicsAdmin } from '@/hooks/useClinicsAdmin';
import type { ClinicItem } from '@/types/admin';

interface ClinicsAdminTabProps {
  clinics: ClinicItem[];
  activeClinicId: string;
  onSelectActiveClinic: (clinicId: string) => void;
  onClinicsChanged: (preferredActiveId?: string) => Promise<void>;
}

export function ClinicsAdminTab({
  clinics: _contextClinics,
  activeClinicId,
  onSelectActiveClinic,
  onClinicsChanged
}: ClinicsAdminTabProps) {
  const { clinicsPagination, saving, deleting, feedback, saveClinic, deleteClinic } =
    useClinicsAdmin(onClinicsChanged);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClinic, setEditingClinic] = useState<ClinicItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClinicItem | null>(null);

  return (
    <div className="space-y-4">
      <FeedbackBanner feedback={feedback} />

      <ClinicsTable
        clinics={clinicsPagination.items}
        activeClinicId={activeClinicId}
        pagination={clinicsPagination.pagination}
        pageSize={clinicsPagination.pageSize}
        loading={clinicsPagination.loading}
        saving={saving}
        onPageChange={clinicsPagination.setPage}
        onPageSizeChange={clinicsPagination.setPageSize}
        onOpenCreate={() => {
          setEditingClinic(null);
          setModalOpen(true);
        }}
        onSelectActiveClinic={onSelectActiveClinic}
        onEdit={(clinic) => {
          setEditingClinic(clinic);
          setModalOpen(true);
        }}
        onRequestDelete={setDeleteTarget}
      />

      <ClinicFormModal
        open={modalOpen}
        editingClinic={editingClinic}
        saving={saving}
        onClose={() => {
          setModalOpen(false);
          setEditingClinic(null);
        }}
        onSubmit={saveClinic}
      />

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const targetId = deleteTarget.id;
          setDeleteTarget(null);
          await deleteClinic(targetId);
        }}
        title="Excluir clínica?"
        itemName={deleteTarget?.name ?? ''}
        description="Todos os dados operacionais vinculados a esta unidade serão removidos permanentemente."
        loading={deleting}
      />
    </div>
  );
}
