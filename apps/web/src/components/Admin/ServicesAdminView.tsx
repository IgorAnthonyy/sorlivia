'use client';

import { Tag } from 'lucide-react';
import { useState } from 'react';
import { ServiceFormModal } from '@/components/Admin/Services/ServiceFormModal';
import { ServicesTable } from '@/components/Admin/Services/ServicesTable';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { useServicesAdmin } from '@/hooks/useServicesAdmin';
import type { ClinicServiceItem } from '@/types/admin';

interface ServicesAdminViewProps {
  clinicId: string;
}

export function ServicesAdminView({ clinicId }: ServicesAdminViewProps) {
  const {
    servicesPagination,
    saving,
    deleting,
    feedback,
    saveService,
    toggleActive,
    deleteService
  } = useServicesAdmin(clinicId);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ClinicServiceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClinicServiceItem | null>(null);

  return (
    <div className="space-y-5">
      <div className="sorlivia-card p-5 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <Tag className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Catálogo de Serviços &amp; Preço Mínimo
          </h2>
          <p className="text-xs text-slate-500">
            Fonte única de valores da IA (&ldquo;a partir de R$ ...&rdquo;), sempre reforçando que o
            valor exato depende da avaliação clínica presencial (normas CFO).
          </p>
        </div>
      </div>

      <FeedbackBanner feedback={feedback} />

      <ServicesTable
        services={servicesPagination.items}
        pagination={servicesPagination.pagination}
        pageSize={servicesPagination.pageSize}
        loading={servicesPagination.loading}
        onPageChange={servicesPagination.setPage}
        onPageSizeChange={servicesPagination.setPageSize}
        onOpenCreate={() => {
          setEditingService(null);
          setModalOpen(true);
        }}
        onEdit={(svc) => {
          setEditingService(svc);
          setModalOpen(true);
        }}
        onToggleActive={toggleActive}
        onRequestDelete={setDeleteTarget}
      />

      <ServiceFormModal
        open={modalOpen}
        editingService={editingService}
        saving={saving}
        onClose={() => {
          setModalOpen(false);
          setEditingService(null);
        }}
        onSubmit={saveService}
      />

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          await deleteService(target);
        }}
        title="Excluir serviço?"
        itemName={deleteTarget?.name ?? ''}
        description="O serviço deixará de ser listado no catálogo e nas consultas de valores da IA."
        loading={deleting}
      />
    </div>
  );
}
