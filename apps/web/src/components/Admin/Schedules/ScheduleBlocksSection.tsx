'use client';

import { CalendarOff, Plus, Trash2 } from 'lucide-react';
import { RowActionsMenu } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import { computePaginationBounds, formatDateTimePtBr } from '@/lib/formatters';
import type { PaginationMeta, ScheduleBlockItem } from '@/types/admin';

interface ScheduleBlocksSectionProps {
  blocks: ScheduleBlockItem[];
  pagination: PaginationMeta;
  pageSize: number;
  loading: boolean;
  busy: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onOpenCreateModal: () => void;
  onRequestDelete: (block: ScheduleBlockItem) => void;
}

export function ScheduleBlocksSection({
  blocks,
  pagination,
  pageSize,
  loading,
  busy,
  onPageChange,
  onPageSizeChange,
  onOpenCreateModal,
  onRequestDelete
}: ScheduleBlocksSectionProps) {
  const { startIndex, endIndex } = computePaginationBounds(pagination, blocks.length);

  return (
    <section className="sorlivia-card p-5 space-y-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <CalendarOff className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Bloqueios de Agenda &amp; Feriados
            </h3>
            <p className="text-xs text-slate-500">{pagination.total} bloqueio(s) cadastrado(s)</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCreateModal}
          className="sorlivia-btn-primary inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Novo bloqueio
        </button>
      </div>

      <div>
        {loading ? (
          <TableSkeleton
            columns={4}
            rows={Math.min(pageSize, 5)}
            headers={['Período', 'Profissional / Escopo', 'Motivo', 'Ações']}
          />
        ) : blocks.length === 0 ? (
          <p className="text-xs text-slate-500">
            Nenhum bloqueio futuro cadastrado. Clique em &ldquo;Novo bloqueio&rdquo; para registrar
            feriados ou ausências.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pr-3">Período</th>
                    <th className="py-2.5 px-3">Profissional / Escopo</th>
                    <th className="py-2.5 px-3">Motivo</th>
                    <th className="py-2.5 pl-3 text-right whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {blocks.map((block) => (
                    <tr key={block.id} className="transition hover:bg-slate-50/80">
                      <td className="py-2.5 pr-3 align-middle text-slate-600 whitespace-nowrap">
                        {formatDateTimePtBr(block.startsAt)} – {formatDateTimePtBr(block.endsAt)}
                      </td>
                      <td className="py-2.5 px-3 align-middle font-medium text-slate-800">
                        {block.professionalName}
                      </td>
                      <td className="py-2.5 px-3 align-middle text-slate-600">{block.reason}</td>
                      <td className="py-2.5 pl-3 align-middle text-right whitespace-nowrap">
                        <RowActionsMenu
                          ariaLabel={`Ações para bloqueio ${block.reason}`}
                          items={[
                            {
                              label: 'Remover bloqueio',
                              icon: Trash2,
                              variant: 'danger',
                              disabled: busy,
                              onClick: () => onRequestDelete(block)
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
    </section>
  );
}
