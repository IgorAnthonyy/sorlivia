'use client';

import { Pencil, Plus, Power, Shield, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { Modal } from '@/components/Modal';
import { RowActionsMenu, type RowActionItem } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import { apiRequest } from '@/lib/apiClient';
import type { AppUserAdminItem, AppUserRole, ClinicItem, PaginationMeta } from '@/types/admin';

interface UsersAdminViewProps {
  clinics: ClinicItem[];
  currentUserId: string;
}

export function UsersAdminView({ clinics, currentUserId }: UsersAdminViewProps) {
  const [users, setUsers] = useState<AppUserAdminItem[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1
  });
  const [loadingList, setLoadingList] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AppUserRole>('CLINIC_MANAGER');
  const [clinicId, setClinicId] = useState<string>(clinics[0]?.id ?? '');
  const [active, setActive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AppUserAdminItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await apiRequest<{
        users: AppUserAdminItem[];
        pagination?: PaginationMeta;
      }>(`/api/admin/users?page=${page}&pageSize=${pageSize}`);
      const list = res.users ?? [];
      const meta = res.pagination ?? {
        page,
        pageSize,
        total: list.length,
        totalPages: 1
      };
      if (page > meta.totalPages) {
        setPage(meta.totalPages);
        return;
      }
      setUsers(list);
      setPagination(meta);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar usuários.'
      });
    } finally {
      setLoadingList(false);
    }
  }, [page, pageSize]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (!clinicId && clinics[0]?.id) {
      setClinicId(clinics[0].id);
    }
  }, [clinicId, clinics]);

  const closeFormModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setFullName('');
    setEmail('');
    setPassword('');
    setRole('CLINIC_MANAGER');
    setClinicId(clinics[0]?.id ?? '');
    setActive(true);
    setFormError(null);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setFullName('');
    setEmail('');
    setPassword('');
    setRole('CLINIC_MANAGER');
    setClinicId(clinics[0]?.id ?? '');
    setActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (u: AppUserAdminItem) => {
    setEditingId(u.id);
    setFullName(u.fullName);
    setEmail(u.email);
    setPassword('');
    setRole(u.role);
    setClinicId(u.clinicId ?? clinics[0]?.id ?? '');
    setActive(u.active);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFormError(null);
    setFeedback(null);

    try {
      if (editingId) {
        await apiRequest(`/api/admin/users/${encodeURIComponent(editingId)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: fullName.trim(),
            password: password.trim() || undefined,
            role,
            clinicId: role === 'CLINIC_MANAGER' ? clinicId : null,
            active
          })
        });
        setFeedback({ type: 'ok', text: 'Usuário atualizado com sucesso!' });
      } else {
        await apiRequest('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            fullName: fullName.trim(),
            password,
            role,
            clinicId: role === 'CLINIC_MANAGER' ? clinicId : null,
            active
          })
        });
        setFeedback({ type: 'ok', text: 'Usuário criado com sucesso!' });
      }
      closeFormModal();
      await loadUsers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar usuário.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (u: AppUserAdminItem) => {
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(u.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !u.active })
      });
      setFeedback({
        type: 'ok',
        text: `Usuário ${u.fullName} ${u.active ? 'desativado' : 'ativado'}.`
      });
      await loadUsers();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao alterar status do usuário.'
      });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE'
      });
      setFeedback({ type: 'ok', text: `Usuário ${deleteTarget.email} removido.` });
      setDeleteTarget(null);
      if (users.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        await loadUsers();
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao remover usuário.'
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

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

      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="sorlivia-card p-5 w-full">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-4">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Usuários cadastrados ({pagination.total})
          </h3>
          <button
            type="button"
            onClick={openCreateModal}
            className="sorlivia-btn-primary inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Novo usuário
          </button>
        </div>

        {loadingList ? (
          <TableSkeleton
            columns={5}
            rows={Math.min(pageSize, 6)}
            headers={['Usuário', 'Perfil', 'Clínica', 'Status', 'Ações']}
          />
        ) : users.length === 0 ? (
          <p className="text-xs text-slate-500">
            Nenhum usuário cadastrado ainda. Clique em &ldquo;Novo usuário&rdquo; para cadastrar.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pr-4">Usuário</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Perfil</th>
                    <th className="py-2.5 px-3">Clínica</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 pl-3 text-right whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {users.map((u) => {
                    const isSelf = u.id === currentUserId;
                    const menuItems: RowActionItem[] = [
                      {
                        label: 'Editar',
                        icon: Pencil,
                        onClick: () => openEditModal(u)
                      }
                    ];
                    if (!isSelf) {
                      menuItems.push(
                        {
                          label: u.active ? 'Desativar' : 'Ativar',
                          icon: Power,
                          onClick: () => handleToggleActive(u)
                        },
                        {
                          label: 'Excluir',
                          icon: Trash2,
                          variant: 'danger',
                          dividerBefore: true,
                          onClick: () => setDeleteTarget(u)
                        }
                      );
                    }

                    return (
                      <tr key={u.id} className="transition hover:bg-slate-50/80">
                        <td className="py-3 pr-4 align-middle">
                          <p className="font-display text-sm font-bold text-slate-900">
                            {u.fullName}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="py-3 px-3 align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              u.role === 'SORLIVIA_ADMIN'
                                ? 'bg-brand-900 text-cyan-100'
                                : 'bg-brand-50 text-brand-800 border border-brand-200/70'
                            }`}
                          >
                            <Shield className="h-3 w-3" />
                            {u.role === 'SORLIVIA_ADMIN' ? 'Admin Sorlivia' : 'Gestor de Clínica'}
                          </span>
                        </td>
                        <td className="py-3 px-3 align-middle text-slate-600">
                          {u.clinicName ?? 'Acesso global'}
                        </td>
                        <td className="py-3 px-3 align-middle whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              u.active
                                ? 'bg-health-100 text-health-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {u.active ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                        <td className="py-3 pl-3 align-middle text-right whitespace-nowrap">
                          <RowActionsMenu
                            ariaLabel={`Ações para ${u.fullName}`}
                            items={menuItems}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={pagination.page}
              pageSize={pagination.pageSize}
              totalItems={pagination.total}
              totalPages={pagination.totalPages}
              startIndex={
                pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize
              }
              endIndex={Math.min(
                (pagination.page - 1) * pagination.pageSize + users.length,
                pagination.total
              )}
              onPageChange={setPage}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
            />
          </>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={loading ? () => undefined : closeFormModal}
        title={editingId ? 'Editar usuário' : 'Novo usuário'}
        subtitle="Defina credenciais, perfil de acesso e vínculo com clínica."
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {formError}
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nome completo *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ex: Dra. Juliana Rocha"
              className="sorlivia-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail *</label>
            <input
              type="email"
              required
              disabled={Boolean(editingId)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="gestor@clinica.com.br"
              className="sorlivia-input disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {editingId ? 'Nova senha (vazio mantém atual)' : 'Senha inicial (mín. 6 dígitos) *'}
            </label>
            <input
              type="password"
              required={!editingId}
              minLength={editingId ? 0 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="sorlivia-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Perfil *</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AppUserRole)}
              className="sorlivia-input"
            >
              <option value="CLINIC_MANAGER">Gestor de Clínica (acesso restrito)</option>
              <option value="SORLIVIA_ADMIN">Admin Sorlivia (acesso global)</option>
            </select>
          </div>

          {role === 'CLINIC_MANAGER' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Clínica vinculada *
              </label>
              <select
                value={clinicId}
                required
                onChange={(e) => setClinicId(e.target.value)}
                className="sorlivia-input"
              >
                {clinics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 pt-1">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-600"
            />
            Usuário ativo
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={closeFormModal}
              disabled={loading}
              className="sorlivia-btn-secondary"
            >
              Cancelar
            </button>
            <button type="submit" disabled={loading} className="sorlivia-btn-primary">
              {loading ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Criar usuário'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Excluir usuário?"
        itemName={deleteTarget ? `${deleteTarget.fullName} (${deleteTarget.email})` : ''}
        description="O usuário perderá imediatamente o acesso ao painel da Sorlivia."
        loading={deleting}
      />
    </div>
  );
}
