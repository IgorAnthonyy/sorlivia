'use client';

import { Users } from 'lucide-react';
import { useState } from 'react';
import { UserFormModal } from '@/components/Admin/Users/UserFormModal';
import { UsersTable } from '@/components/Admin/Users/UsersTable';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { FeedbackBanner } from '@/components/FeedbackBanner';
import { useUsersAdmin } from '@/hooks/useUsersAdmin';
import type { AppUserAdminItem, ClinicItem } from '@/types/admin';

interface UsersAdminViewProps {
  clinics: ClinicItem[];
  currentUserId: string;
}

export function UsersAdminView({ clinics, currentUserId }: UsersAdminViewProps) {
  const { usersPagination, saving, deleting, feedback, saveUser, toggleActive, deleteUser } =
    useUsersAdmin();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUserAdminItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AppUserAdminItem | null>(null);

  return (
    <div className="space-y-5">
      <div className="sorlivia-card p-5 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Usuários &amp; Controle de Acesso
          </h2>
          <p className="text-xs text-slate-500">
            Cadastre gestores vinculados a cada clínica (acesso isolado) ou administradores da
            plataforma Sorlivia.
          </p>
        </div>
      </div>

      <FeedbackBanner feedback={feedback} />

      <UsersTable
        users={usersPagination.items}
        currentUserId={currentUserId}
        pagination={usersPagination.pagination}
        pageSize={usersPagination.pageSize}
        loading={usersPagination.loading}
        onPageChange={usersPagination.setPage}
        onPageSizeChange={usersPagination.setPageSize}
        onOpenCreate={() => {
          setEditingUser(null);
          setModalOpen(true);
        }}
        onEdit={(user) => {
          setEditingUser(user);
          setModalOpen(true);
        }}
        onToggleActive={toggleActive}
        onRequestDelete={setDeleteTarget}
      />

      <UserFormModal
        open={modalOpen}
        editingUser={editingUser}
        clinics={clinics}
        saving={saving}
        onClose={() => {
          setModalOpen(false);
          setEditingUser(null);
        }}
        onSubmit={saveUser}
      />

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          setDeleteTarget(null);
          await deleteUser(target);
        }}
        title="Excluir usuário?"
        itemName={deleteTarget ? `${deleteTarget.fullName} (${deleteTarget.email})` : ''}
        description="O usuário perderá imediatamente o acesso ao painel da Sorlivia."
        loading={deleting}
      />
    </div>
  );
}
