'use client';

import { useCallback, useState } from 'react';
import type { FeedbackMessage } from '@/components/FeedbackBanner';
import { useBackendPagination } from '@/hooks/useBackendPagination';
import { apiRequest } from '@/lib/apiClient';
import type { AppUserAdminItem, AppUserRole, PaginationMeta } from '@/types/admin';

export interface SaveUserInput {
  editingId: string | null;
  fullName: string;
  email: string;
  password: string;
  role: AppUserRole;
  clinicId: string;
  active: boolean;
}

export function useUsersAdmin() {
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const handleError = useCallback((text: string) => {
    setFeedback({ kind: 'err', text });
  }, []);

  const usersFetcher = useCallback(async (page: number, pageSize: number) => {
    const res = await apiRequest<{
      users: AppUserAdminItem[];
      pagination?: PaginationMeta;
    }>(`/api/admin/users?page=${page}&pageSize=${pageSize}`);
    return { items: res.users ?? [], pagination: res.pagination };
  }, []);

  const usersPagination = useBackendPagination<AppUserAdminItem>({
    fetcher: usersFetcher,
    onError: handleError,
    defaultErrorMessage: 'Erro ao carregar usuários.'
  });

  const saveUser = useCallback(
    async (input: SaveUserInput): Promise<void> => {
      setSaving(true);
      setFeedback(null);
      try {
        if (input.editingId) {
          await apiRequest(`/api/admin/users/${encodeURIComponent(input.editingId)}`, {
            method: 'PATCH',
            body: JSON.stringify({
              fullName: input.fullName.trim(),
              password: input.password.trim() || undefined,
              role: input.role,
              clinicId: input.role === 'CLINIC_MANAGER' ? input.clinicId : null,
              active: input.active
            })
          });
          setFeedback({ kind: 'ok', text: 'Usuário atualizado com sucesso!' });
        } else {
          await apiRequest('/api/admin/users', {
            method: 'POST',
            body: JSON.stringify({
              email: input.email.trim(),
              fullName: input.fullName.trim(),
              password: input.password,
              role: input.role,
              clinicId: input.role === 'CLINIC_MANAGER' ? input.clinicId : null,
              active: input.active
            })
          });
          setFeedback({ kind: 'ok', text: 'Usuário criado com sucesso!' });
        }
        await usersPagination.reload();
      } finally {
        setSaving(false);
      }
    },
    [usersPagination]
  );

  const toggleActive = useCallback(
    async (user: AppUserAdminItem): Promise<void> => {
      try {
        await apiRequest(`/api/admin/users/${encodeURIComponent(user.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ active: !user.active })
        });
        setFeedback({
          kind: 'ok',
          text: `Usuário ${user.fullName} ${user.active ? 'desativado' : 'ativado'}.`
        });
        await usersPagination.reload();
      } catch (err) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Erro ao alterar status do usuário.'
        });
      }
    },
    [usersPagination]
  );

  const deleteUser = useCallback(
    async (user: AppUserAdminItem): Promise<void> => {
      setDeleting(true);
      setFeedback(null);
      try {
        await apiRequest(`/api/admin/users/${encodeURIComponent(user.id)}`, {
          method: 'DELETE'
        });
        setFeedback({ kind: 'ok', text: `Usuário ${user.email} removido.` });
        await usersPagination.refreshAfterDelete();
      } catch (err) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Erro ao remover usuário.'
        });
      } finally {
        setDeleting(false);
      }
    },
    [usersPagination]
  );

  return {
    usersPagination,
    saving,
    deleting,
    feedback,
    saveUser,
    toggleActive,
    deleteUser
  };
}
