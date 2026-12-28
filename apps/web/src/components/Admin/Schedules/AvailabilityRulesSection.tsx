'use client';

import { Clock3, Plus, Trash2 } from 'lucide-react';
import { RowActionsMenu } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import type { DeleteRuleTarget } from '@/hooks/useSchedulesAndBlocks';
import { computePaginationBounds, WEEKDAYS } from '@/lib/formatters';
import type { AvailabilityRuleItem, PaginationMeta, ProfessionalAdminItem } from '@/types/admin';

interface AvailabilityRulesSectionProps {
  professionals: ProfessionalAdminItem[];
  selectedProfId: string;
  onSelectProf: (profId: string) => void;
  rules: AvailabilityRuleItem[];
  pagination: PaginationMeta;
  pageSize: number;
  loading: boolean;
  busy: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onOpenCreateModal: () => void;
  onRequestDelete: (target: DeleteRuleTarget) => void;
}

export function AvailabilityRulesSection({
  professionals,
  selectedProfId,
  onSelectProf,
  rules,
  pagination,
  pageSize,
  loading,
  busy,
  onPageChange,
  onPageSizeChange,
  onOpenCreateModal,
  onRequestDelete
}: AvailabilityRulesSectionProps) {
  const { startIndex, endIndex } = computePaginationBounds(pagination, rules.length);

  return (
    <section className="sorlivia-card p-5 space-y-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Clock3 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Grade Semanal por Profissional
            </h3>
            <p className="text-xs text-slate-500">{pagination.total} turno(s) cadastrado(s)</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Selecionar profissional"
            value={selectedProfId}
            onChange={(e) => onSelectProf(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-brand-600 focus:outline-none"
          >
            {professionals.length === 0 ? (
              <option value="">Sem profissionais</option>
            ) : (
              professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            disabled={!selectedProfId}
            onClick={onOpenCreateModal}
            className="sorlivia-btn-primary inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Novo turno
          </button>
        </div>
      </div>

      <div>
        {loading ? (
          <TableSkeleton
            columns={3}
            rows={Math.min(pageSize, 5)}
            headers={['Dia da semana', 'Horário', 'Ações']}
          />
        ) : rules.length === 0 ? (
          <p className="text-xs text-slate-500">
            Nenhum turno cadastrado para este profissional. Clique em &ldquo;Novo turno&rdquo; para
            a IA oferecer horários.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pr-4">Dia da semana</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Horário</th>
                    <th className="py-2.5 pl-3 text-right whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {rules.map((r) => {
                    const dayLabel =
                      WEEKDAYS.find((d) => d.value === r.dayOfWeek)?.label ??
                      `Dia ${r.dayOfWeek}`;
                    return (
                      <tr key={r.id} className="transition hover:bg-slate-50/80">
                        <td className="py-2.5 pr-4 align-middle font-semibold text-slate-800 whitespace-nowrap">
                          {dayLabel}
                        </td>
                        <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                          <span className="inline-flex rounded-full bg-brand-50 border border-brand-200/80 px-2.5 py-0.5 text-xs font-semibold text-brand-900">
                            {r.startTimeLocal} – {r.endTimeLocal}
                          </span>
                        </td>
                        <td className="py-2.5 pl-3 align-middle text-right whitespace-nowrap">
                          <RowActionsMenu
                            ariaLabel={`Ações para turno de ${dayLabel}`}
                            items={[
                              {
                                label: 'Remover turno',
                                icon: Trash2,
                                variant: 'danger',
                                disabled: busy,
                                onClick: () =>
                                  onRequestDelete({
                                    id: r.id,
                                    label: `${dayLabel} (${r.startTimeLocal} – ${r.endTimeLocal})`
                                  })
                              }
                            ]}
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
