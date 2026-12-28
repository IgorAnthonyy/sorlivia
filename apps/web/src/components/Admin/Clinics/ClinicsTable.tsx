'use client';

import { ArrowUpRight, Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import { RowActionsMenu } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import { computePaginationBounds } from '@/lib/formatters';
import type { ClinicItem, PaginationMeta } from '@/types/admin';

interface ClinicsTableProps {
  clinics: ClinicItem[];
  activeClinicId: string;
  pagination: PaginationMeta;
  pageSize: number;
  loading: boolean;
  saving: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onOpenCreate: () => void;
  onSelectActiveClinic: (clinicId: string) => void;
  onEdit: (clinic: ClinicItem) => void;
  onRequestDelete: (clinic: ClinicItem) => void;
}

export function ClinicsTable({
  clinics,
  activeClinicId,
  pagination,
  pageSize,
  loading,
  saving,
  onPageChange,
  onPageSizeChange,
  onOpenCreate,
  onSelectActiveClinic,
  onEdit,
  onRequestDelete
}: ClinicsTableProps) {
  const { startIndex, endIndex } = computePaginationBounds(pagination, clinics.length);

  return (
    <section className="sorlivia-card p-5 space-y-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Building2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Clínicas Cadastradas
            </h3>
            <p className="text-xs text-slate-500">{pagination.total} unidade(s) na plataforma</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="sorlivia-btn-primary inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Nova clínica
        </button>
      </div>

      {loading ? (
        <TableSkeleton
          columns={4}
          rows={Math.min(pageSize, 6)}
          headers={['Clínica', 'Responsável / CRO', 'Urgência / Fuso', 'Ações']}
        />
      ) : clinics.length === 0 ? (
        <p className="text-xs text-slate-500">
          Nenhuma clínica cadastrada ainda. Clique em &ldquo;Nova clínica&rdquo; para criar a
          primeira.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-4">Clínica</th>
                  <th className="py-2.5 px-3">Responsável / CRO</th>
                  <th className="py-2.5 px-3">Urgência / Fuso</th>
                  <th className="py-2.5 pl-3 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {clinics.map((clinic) => {
                  const isActive = clinic.id === activeClinicId;
                  return (
                    <tr
                      key={clinic.id}
                      className={`transition ${
                        isActive ? 'bg-brand-50/40 hover:bg-brand-50/70' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 pr-4 align-middle">
                        <div className="flex items-center gap-2">
                          <span className="font-display text-sm font-bold text-slate-900">
                            {clinic.name}
                          </span>
                          {isActive ? (
                            <span className="rounded-full bg-brand-600 text-white px-2 py-0.5 text-[10px] font-bold">
                              Ativa
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">{clinic.slug}</p>
                      </td>
                      <td className="py-3 px-3 align-middle">
                        <p className="font-medium text-slate-800">
                          {clinic.technicalResponsibleName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {clinic.technicalResponsibleCro}
                        </p>
                      </td>
                      <td className="py-3 px-3 align-middle">
                        <p className="font-medium text-slate-700">
                          {clinic.emergencyPhone || 'Não informado'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">{clinic.timezone}</p>
                      </td>
                      <td className="py-3 pl-3 align-middle text-right whitespace-nowrap">
                        <RowActionsMenu
                          ariaLabel={`Ações para ${clinic.name}`}
                          items={[
                            {
                              label: 'Abrir Clínica',
                              icon: ArrowUpRight,
                              onClick: () => onSelectActiveClinic(clinic.id)
                            },
                            {
                              label: 'Editar',
                              icon: Pencil,
                              onClick: () => onEdit(clinic)
                            },
                            {
                              label: 'Excluir',
                              icon: Trash2,
                              variant: 'danger',
                              disabled: saving,
                              dividerBefore: true,
                              onClick: () => onRequestDelete(clinic)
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
    </section>
  );
}
