'use client';

import { Clock, Pencil, Plus, Power, Tag, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { Modal } from '@/components/Modal';
import { RowActionsMenu } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import { apiRequest } from '@/lib/apiClient';
import type { ClinicServiceItem, PaginationMeta } from '@/types/admin';

const BRL_CURRENCY_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL'
});

interface ServicesAdminViewProps {
  clinicId: string;
}

export function ServicesAdminView({ clinicId }: ServicesAdminViewProps) {
  const [services, setServices] = useState<ClinicServiceItem[]>([]);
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
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [minPriceReais, setMinPriceReais] = useState('250,00');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [active, setActive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClinicServiceItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const loadServices = useCallback(async () => {
    if (!clinicId) return;
    setLoadingList(true);
    try {
      const res = await apiRequest<{
        services: ClinicServiceItem[];
        pagination?: PaginationMeta;
      }>(
        `/api/admin/clinics/${encodeURIComponent(clinicId)}/services?page=${page}&pageSize=${pageSize}`
      );
      const list = res.services ?? [];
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
      setServices(list);
      setPagination(meta);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar serviços.'
      });
    } finally {
      setLoadingList(false);
    }
  }, [clinicId, page, pageSize]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  useEffect(() => {
    setPage(1);
  }, [clinicId]);

  const closeFormModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setName('');
    setDescription('');
    setMinPriceReais('250,00');
    setDurationMinutes('45');
    setActive(true);
    setFormError(null);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setMinPriceReais('250,00');
    setDurationMinutes('45');
    setActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (svc: ClinicServiceItem) => {
    setEditingId(svc.id);
    setName(svc.name);
    setDescription(svc.description ?? '');
    setMinPriceReais(
      (svc.minPriceCents / 100).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
    );
    setDurationMinutes(String(svc.durationMinutes));
    setActive(svc.active);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!clinicId) return;
    setLoading(true);
    setFormError(null);
    setFeedback(null);

    const parsedReais = Number(minPriceReais.replace(/\./g, '').replace(',', '.'));
    if (Number.isNaN(parsedReais) || parsedReais < 0) {
      setFormError('Informe um preço mínimo válido em reais (ex: 250,00).');
      setLoading(false);
      return;
    }

    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      minPriceCents: Math.round(parsedReais * 100),
      durationMinutes: Number(durationMinutes) || 45,
      active
    };

    try {
      if (editingId) {
        await apiRequest(`/api/admin/services/${encodeURIComponent(editingId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
        setFeedback({ type: 'ok', text: 'Serviço atualizado com sucesso!' });
      } else {
        await apiRequest(`/api/admin/clinics/${encodeURIComponent(clinicId)}/services`, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        setFeedback({ type: 'ok', text: 'Serviço cadastrado e disponível para a IA!' });
      }
      closeFormModal();
      await loadServices();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar serviço.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (svc: ClinicServiceItem) => {
    try {
      await apiRequest(`/api/admin/services/${encodeURIComponent(svc.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !svc.active })
      });
      await loadServices();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao alterar status do serviço.'
      });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/services/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE'
      });
      setFeedback({ type: 'ok', text: `Serviço "${deleteTarget.name}" removido.` });
      setDeleteTarget(null);
      if (services.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        await loadServices();
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao remover serviço.'
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const startIndex = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize;
  const endIndex = Math.min(startIndex + services.length, pagination.total);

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
            Serviços cadastrados ({pagination.total})
          </h3>
          <button
            type="button"
            onClick={openCreateModal}
            className="sorlivia-btn-primary inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Novo serviço
          </button>
        </div>

        {loadingList ? (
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
                        {BRL_CURRENCY_FORMATTER.format(svc.minPriceCents / 100)}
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
                              onClick: () => openEditModal(svc)
                            },
                            {
                              label: svc.active ? 'Desativar' : 'Ativar',
                              icon: Power,
                              onClick: () => handleToggleActive(svc)
                            },
                            {
                              label: 'Excluir',
                              icon: Trash2,
                              variant: 'danger',
                              dividerBefore: true,
                              onClick: () => setDeleteTarget(svc)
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
        title={editingId ? 'Editar serviço' : 'Novo serviço'}
        subtitle="Configure o nome, preço mínimo e duração usados pela IA nos atendimentos."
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
              Nome do serviço *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Clareamento Dental"
              className="sorlivia-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Preço mínimo (R$) *
              </label>
              <input
                type="text"
                required
                value={minPriceReais}
                onChange={(e) => setMinPriceReais(e.target.value)}
                placeholder="900,00"
                className="sorlivia-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Duração (min) *
              </label>
              <input
                type="number"
                min={10}
                max={360}
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="sorlivia-input"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Descrição curta (opcional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Resumo usado pela IA para explicar o serviço ao paciente"
              className="sorlivia-input"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-600"
            />
            Serviço ativo para consulta da IA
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
              {loading ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Adicionar serviço'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Excluir serviço?"
        itemName={deleteTarget?.name ?? ''}
        description="O serviço deixará de ser listado no catálogo e nas consultas de valores da IA."
        loading={deleting}
      />
    </div>
  );
}
