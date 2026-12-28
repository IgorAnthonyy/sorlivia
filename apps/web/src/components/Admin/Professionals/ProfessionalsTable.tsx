'use client';

import { Copy, Pencil, Plus, RefreshCw, Trash2, UserRoundCheck } from 'lucide-react';
import { RowActionsMenu } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import { computePaginationBounds } from '@/lib/formatters';
import type { PaginationMeta, ProfessionalAdminItem } from '@/types/admin';

interface ProfessionalsTableProps {
  items: ProfessionalAdminItem[];
  pagination: PaginationMeta;
  pageSize: number;
  loading: boolean;
  busy: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onOpenCreate: () => void;
  onEdit: (prof: ProfessionalAdminItem) => void;
  onCopyIcs: (url: string) => void;
  onRotateIcs: (prof: ProfessionalAdminItem) => void;
  onRequestDelete: (prof: ProfessionalAdminItem) => void;
}

export function ProfessionalsTable({
  items,
  pagination,
  pageSize,
  loading,
  busy,
  onPageChange,
  onPageSizeChange,
  onOpenCreate,
  onEdit,
  onCopyIcs,
  onRotateIcs,
  onRequestDelete
}: ProfessionalsTableProps) {
  const { startIndex, endIndex } = computePaginationBounds(pagination, items.length);

  return (
    <section className="sorlivia-card p-5 space-y-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <UserRoundCheck className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">Doutores da Clínica</h3>
            <p className="text-xs text-slate-500">
              {pagination.total} profissional(is) cadastrado(s)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="sorlivia-btn-primary inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Novo doutor
        </button>
      </div>

      {loading ? (
        <TableSkeleton
          columns={5}
          rows={Math.min(pageSize, 6)}
          headers={['Profissional', 'Especialidades', 'Avaliação', 'Status', 'Ações']}
        />
      ) : items.length === 0 ? (
        <p className="text-xs text-slate-500">
          Nenhum profissional cadastrado nesta clínica ainda. Clique em &ldquo;Novo doutor&rdquo;
          para cadastrar.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-4">Profissional</th>
                  <th className="py-2.5 px-3">Especialidades</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Avaliação</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {items.map((prof) => (
                  <tr key={prof.id} className="transition hover:bg-slate-50/80">
                    <td className="py-3 pr-4 align-middle">
                      <p className="font-display text-sm font-bold text-slate-900">{prof.name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{prof.cro}</p>
                    </td>
                    <td className="py-3 px-3 align-middle">
                      <div className="flex flex-wrap gap-1">
                        {prof.specialties.map((s) => (
                          <span
                            key={s}
                            className="rounded-full bg-brand-50 border border-brand-200/70 text-brand-800 px-2 py-0.5 text-[11px] font-medium"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-3 align-middle whitespace-nowrap font-medium text-slate-600">
                      {prof.defaultEvaluationMinutes} min
                    </td>
                    <td className="py-3 px-3 align-middle whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          prof.active
                            ? 'bg-health-100 text-health-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {prof.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="py-3 pl-3 align-middle text-right whitespace-nowrap">
                      <RowActionsMenu
                        ariaLabel={`Ações para ${prof.name}`}
                        items={[
                          {
                            label: 'Editar',
                            icon: Pencil,
                            onClick: () => onEdit(prof)
                          },
                          {
                            label: 'Copiar link .ics',
                            icon: Copy,
                            onClick: () => onCopyIcs(prof.icsUrl)
                          },
                          {
                            label: 'Revogar e gerar novo .ics',
                            icon: RefreshCw,
                            disabled: busy,
                            onClick: () => onRotateIcs(prof)
                          },
                          {
                            label: 'Remover / Desativar',
                            icon: Trash2,
                            variant: 'danger',
                            disabled: busy,
                            dividerBefore: true,
                            onClick: () => onRequestDelete(prof)
                          }
                        ]}
                      />
                    </td>
                  </tr>
                ))}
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
    </section>
  );
}
