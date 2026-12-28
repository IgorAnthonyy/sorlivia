'use client';

import { Copy, Pencil, Plus, RefreshCw, Trash2, UserRoundCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { Modal } from '@/components/Modal';
import { RowActionsMenu } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import { apiRequest } from '@/lib/apiClient';
import type { PaginationMeta, ProfessionalAdminItem } from '@/types/admin';

const SPECIALTY_SUGGESTIONS = [
  'Implantes',
  'Estética',
  'Lentes de Contato Dental',
  'Ortodontia',
  'Endodontia',
  'Reabilitação Oral',
  'Clareamento',
  'Avaliação Geral'
];

export function ProfessionalsAdminTab({ clinicId }: { clinicId: string }) {
  const [items, setItems] = useState<ProfessionalAdminItem[]>([]);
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
  const [cro, setCro] = useState('');
  const [specialtiesText, setSpecialtiesText] = useState('Avaliação Geral');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProfessionalAdminItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const loadProfessionals = useCallback(async () => {
    if (!clinicId) {
      setItems([]);
      setLoadingList(false);
      return;
    }
    setLoadingList(true);
    try {
      const res = await apiRequest<{
        professionals: ProfessionalAdminItem[];
        pagination?: PaginationMeta;
      }>(`/api/admin/clinics/${clinicId}/professionals?page=${page}&pageSize=${pageSize}`);
      const list = res.professionals ?? [];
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
      setItems(list);
      setPagination(meta);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao listar profissionais.'
      });
    } finally {
      setLoadingList(false);
    }
  }, [clinicId, page, pageSize]);

  useEffect(() => {
    loadProfessionals();
  }, [loadProfessionals]);

  useEffect(() => {
    setPage(1);
  }, [clinicId]);

  const closeFormModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setName('');
    setCro('');
    setSpecialtiesText('Avaliação Geral');
    setDurationMinutes('45');
    setActive(true);
    setFormError(null);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setCro('');
    setSpecialtiesText('Avaliação Geral');
    setDurationMinutes('45');
    setActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (prof: ProfessionalAdminItem) => {
    setEditingId(prof.id);
    setName(prof.name);
    setCro(prof.cro);
    setSpecialtiesText(prof.specialties.join(', '));
    setDurationMinutes(String(prof.defaultEvaluationMinutes));
    setActive(prof.active);
    setFormError(null);
    setModalOpen(true);
  };

  const appendSpecialty = (spec: string) => {
    const current = specialtiesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!current.some((s) => s.toLowerCase() === spec.toLowerCase())) {
      setSpecialtiesText([...current, spec].join(', '));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicId) return;
    setFormError(null);
    setFeedback(null);

    const specialties = specialtiesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name: name.trim(),
      cro: cro.trim(),
      specialties,
      defaultEvaluationMinutes: Number(durationMinutes) || 45,
      active
    };

    setBusy(true);
    try {
      if (editingId) {
        await apiRequest(`/api/admin/professionals/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
        setFeedback({ kind: 'ok', text: 'Profissional atualizado com sucesso!' });
      } else {
        await apiRequest(`/api/admin/clinics/${clinicId}/professionals`, {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        setFeedback({ kind: 'ok', text: 'Profissional cadastrado com sucesso!' });
      }
      closeFormModal();
      await loadProfessionals();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar profissional.');
    } finally {
      setBusy(false);
    }
  };

  const handleRotateIcs = async (prof: ProfessionalAdminItem) => {
    setBusy(true);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/professionals/${prof.id}/rotate-ics-token`, {
        method: 'POST',
        body: JSON.stringify({})
      });
      await loadProfessionals();
      setFeedback({
        kind: 'ok',
        text: `Link .ics de ${prof.name} revogado e regenerado com sucesso!`
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao rotacionar token .ics.'
      });
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/professionals/${deleteTarget.id}`, {
        method: 'DELETE'
      });
      setDeleteTarget(null);
      if (items.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        await loadProfessionals();
      }
      setFeedback({ kind: 'ok', text: res.message });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao remover profissional.'
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyIcs = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback({ kind: 'ok', text: 'Link .ics copiado para a área de transferência!' });
    } catch {
      setFeedback({ kind: 'err', text: 'Não foi possível copiar automaticamente.' });
    }
  };

  if (!clinicId) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-900">
        Selecione uma clínica ativa primeiro.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {feedback ? (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <section className="sorlivia-card p-5 space-y-4 w-full">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <UserRoundCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Doutores da Clínica
              </h3>
              <p className="text-xs text-slate-500">
                {pagination.total} profissional(is) cadastrado(s)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="sorlivia-btn-primary inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Novo doutor
          </button>
        </div>

        {loadingList ? (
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
                              onClick: () => openEditModal(prof)
                            },
                            {
                              label: 'Copiar link .ics',
                              icon: Copy,
                              onClick: () => handleCopyIcs(prof.icsUrl)
                            },
                            {
                              label: 'Revogar e gerar novo .ics',
                              icon: RefreshCw,
                              disabled: busy,
                              onClick: () => handleRotateIcs(prof)
                            },
                            {
                              label: 'Remover / Desativar',
                              icon: Trash2,
                              variant: 'danger',
                              disabled: busy,
                              dividerBefore: true,
                              onClick: () => setDeleteTarget(prof)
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
              startIndex={
                pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize
              }
              endIndex={Math.min(
                (pagination.page - 1) * pagination.pageSize + items.length,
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
      </section>

      <Modal
        open={modalOpen}
        onClose={busy ? () => undefined : closeFormModal}
        title={editingId ? 'Editar profissional' : 'Novo doutor'}
        subtitle="Especialidades e duração usadas pela IA ao sugerir horários."
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {formError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {formError}
            </div>
          ) : null}

          <label className="block">
            <span className="font-semibold text-slate-700">Nome do(a) Doutor(a) *</span>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Dr. Rafael Oliveira"
              className="sorlivia-input mt-1"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="font-semibold text-slate-700">CRO *</span>
              <input
                required
                type="text"
                value={cro}
                onChange={(e) => setCro(e.target.value)}
                placeholder="Ex: CRO-SP 554433"
                className="sorlivia-input mt-1"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700">Duração da Avaliação (min) *</span>
              <input
                required
                type="number"
                min={10}
                max={240}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="sorlivia-input mt-1"
              />
            </label>
          </div>

          <label className="block">
            <span className="font-semibold text-slate-700">
              Especialidades (separadas por vírgula) *
            </span>
            <input
              required
              type="text"
              value={specialtiesText}
              onChange={(e) => setSpecialtiesText(e.target.value)}
              placeholder="Implantes, Reabilitação Oral, Avaliação Geral"
              className="sorlivia-input mt-1"
            />
          </label>

          <div className="flex flex-wrap gap-1.5">
            {SPECIALTY_SUGGESTIONS.map((spec) => (
              <button
                key={spec}
                type="button"
                onClick={() => appendSpecialty(spec)}
                className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition"
              >
                + {spec}
              </button>
            ))}
          </div>

          <label className="flex cursor-pointer items-center gap-2 pt-1">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-600"
            />
            <span className="text-slate-700 font-medium">
              Profissional ativo para agendamentos
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={closeFormModal}
              disabled={busy}
              className="sorlivia-btn-secondary"
            >
              Cancelar
            </button>
            <button type="submit" disabled={busy} className="sorlivia-btn-primary">
              {busy ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Cadastrar doutor'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Remover ou desativar profissional?"
        itemName={deleteTarget?.name ?? ''}
        description="Se houver agendamentos históricos vinculados, o profissional será desativado para preservar o histórico clínico."
        confirmLabel="Confirmar remoção"
        loading={deleting}
      />
    </div>
  );
}
