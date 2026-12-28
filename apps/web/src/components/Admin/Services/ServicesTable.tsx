'use client';

import { Clock, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { RowActionsMenu } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import { computePaginationBounds, formatBrlCurrency } from '@/lib/formatters';
import type { ClinicServiceItem, PaginationMeta } from '@/types/admin';

interface ServicesTableProps {
  services: ClinicServiceItem[];
  pagination: PaginationMeta;
  pageSize: number;
  loading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onOpenCreate: () => void;
  onEdit: (svc: ClinicServiceItem) => void;
  onToggleActive: (svc: ClinicServiceItem) => void;
  onRequestDelete: (svc: ClinicServiceItem) => void;
}

export function ServicesTable({
  services,
  pagination,
  pageSize,
  loading,
  onPageChange,
  onPageSizeChange,
  onOpenCreate,
  onEdit,
  onToggleActive,
  onRequestDelete
}: ServicesTableProps) {
  const { startIndex, endIndex } = computePaginationBounds(pagination, services.length);

  return (
    <div className="sorlivia-card p-5 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 mb-4">
        <h3 className="font-display text-sm font-bold text-slate-900">
          Serviços cadastrados ({pagination.total})
        </h3>
        <button
          type="button"
          onClick={onOpenCreate}
          className="sorlivia-btn-primary inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Novo serviço
        </button>
      </div>

      {loading ? (
        <TableSkeleton
          columns={5}
          rows={Math.min(pageSize, 6)}
          headers={['Serviço', 'Preço mínimo', 'Duração', 'Status', 'Ações']}
        />
      ) : services.length === 0 ? (
        <p className="text-xs text-slate-500">
          Nenhum serviço cadastrado ainda para esta clínica. Clique em &ldquo;Novo serviço&rdquo;
          para começar.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-4">Serviço</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Preço mínimo</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Duração</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {services.map((svc) => (
                  <tr key={svc.id} className="transition hover:bg-slate-50/80">
                    <td className="py-3 pr-4 align-middle">
                      <p className="font-display text-sm font-bold text-slate-900">{svc.name}</p>
                      {svc.description ? (
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                          {svc.description}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-3 px-3 align-middle whitespace-nowrap font-semibold text-brand-700">
                      {formatBrlCurrency(svc.minPriceCents)}
                    </td>
                    <td className="py-3 px-3 align-middle whitespace-nowrap text-slate-600">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {svc.durationMinutes} min
                      </span>
                    </td>
                    <td className="py-3 px-3 align-middle whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          svc.active
                            ? 'bg-health-100 text-health-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {svc.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="py-3 pl-3 align-middle text-right whitespace-nowrap">
                      <RowActionsMenu
                        ariaLabel={`Ações para ${svc.name}`}
                        items={[
                          {
                            label: 'Editar',
                            icon: Pencil,
                            onClick: () => onEdit(svc)
                          },
                          {
                            label: svc.active ? 'Desativar' : 'Ativar',
                            icon: Power,
                            onClick: () => onToggleActive(svc)
                          },
                          {
                            label: 'Excluir',
                            icon: Trash2,
                            variant: 'danger',
                            dividerBefore: true,
                            onClick: () => onRequestDelete(svc)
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
    </div>
  );
}
