'use client';

import { Pencil, Plus, Power, Shield, Trash2 } from 'lucide-react';
import { RowActionsMenu, type RowActionItem } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import { computePaginationBounds } from '@/lib/formatters';
import type { AppUserAdminItem, PaginationMeta } from '@/types/admin';

interface UsersTableProps {
  users: AppUserAdminItem[];
  currentUserId: string;
  pagination: PaginationMeta;
  pageSize: number;
  loading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onOpenCreate: () => void;
  onEdit: (user: AppUserAdminItem) => void;
  onToggleActive: (user: AppUserAdminItem) => void;
  onRequestDelete: (user: AppUserAdminItem) => void;
}

export function UsersTable({
  users,
  currentUserId,
  pagination,
  pageSize,
  loading,
  onPageChange,
  onPageSizeChange,
  onOpenCreate,
  onEdit,
  onToggleActive,
  onRequestDelete
}: UsersTableProps) {
  const { startIndex, endIndex } = computePaginationBounds(pagination, users.length);

  return (
    <div className="sorlivia-card p-5 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-4">
        <h3 className="font-display text-sm font-bold text-slate-900">
          Usuários cadastrados ({pagination.total})
        </h3>
        <button
          type="button"
          onClick={onOpenCreate}
          className="sorlivia-btn-primary inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Novo usuário
        </button>
      </div>

      {loading ? (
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
                      onClick: () => onEdit(u)
                    }
                  ];
                  if (!isSelf) {
                    menuItems.push(
                      {
                        label: u.active ? 'Desativar' : 'Ativar',
                        icon: Power,
                        onClick: () => onToggleActive(u)
                      },
                      {
                        label: 'Excluir',
                        icon: Trash2,
                        variant: 'danger',
                        dividerBefore: true,
                        onClick: () => onRequestDelete(u)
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
                        <RowActionsMenu ariaLabel={`Ações para ${u.fullName}`} items={menuItems} />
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
            startIndex={startIndex}
            endIndex={endIndex}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
          />
        </>
      )}
    </div>
  );
}
