'use client';

import { ArrowUpRight, Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { Modal } from '@/components/Modal';
import { RowActionsMenu } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import { apiRequest } from '@/lib/apiClient';
import type { ClinicItem, PaginationMeta } from '@/types/admin';

interface ClinicsAdminTabProps {
  clinics: ClinicItem[];
  activeClinicId: string;
  onSelectActiveClinic: (clinicId: string) => void;
  onClinicsChanged: (preferredActiveId?: string) => Promise<void>;
}

const DEFAULT_HOURS_TEXT = '08:30-18:30';

function slugifyClient(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function ClinicsAdminTab({
  clinics: _contextClinics,
  activeClinicId,
  onSelectActiveClinic,
  onClinicsChanged
}: ClinicsAdminTabProps) {
  const [pagedClinics, setPagedClinics] = useState<ClinicItem[]>([]);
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
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [rtName, setRtName] = useState('');
  const [rtCro, setRtCro] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [timezone, setTimezone] = useState('America/Sao_Paulo');
  const [businessHoursRange, setBusinessHoursRange] = useState(DEFAULT_HOURS_TEXT);
  const [metaPhoneNumberId, setMetaPhoneNumberId] = useState('');
  const [metaWabaId, setMetaWabaId] = useState('');

  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ClinicItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const loadClinicsPage = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await apiRequest<{
        clinics: ClinicItem[];
        pagination?: PaginationMeta;
      }>(`/api/admin/clinics?page=${page}&pageSize=${pageSize}`);
      const list = res.clinics ?? [];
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
      setPagedClinics(list);
      setPagination(meta);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar clínicas.'
      });
    } finally {
      setLoadingList(false);
    }
  }, [page, pageSize]);

  useEffect(() => {
    loadClinicsPage();
  }, [loadClinicsPage]);

  const closeFormModal = () => {
    setModalOpen(false);
    setEditingId(null);
    setName('');
    setSlug('');
    setSlugTouched(false);
    setRtName('');
    setRtCro('');
    setEmergencyPhone('');
    setTimezone('America/Sao_Paulo');
    setBusinessHoursRange(DEFAULT_HOURS_TEXT);
    setMetaPhoneNumberId('');
    setMetaWabaId('');
    setFormError(null);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setSlugTouched(false);
    setRtName('');
    setRtCro('');
    setEmergencyPhone('');
    setTimezone('America/Sao_Paulo');
    setBusinessHoursRange(DEFAULT_HOURS_TEXT);
    setMetaPhoneNumberId('');
    setMetaWabaId('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (clinic: ClinicItem) => {
    setEditingId(clinic.id);
    setName(clinic.name);
    setSlug(clinic.slug);
    setSlugTouched(true);
    setRtName(clinic.technicalResponsibleName);
    setRtCro(clinic.technicalResponsibleCro);
    setEmergencyPhone(clinic.emergencyPhone ?? '');
    setTimezone(clinic.timezone || 'America/Sao_Paulo');
    const mon = clinic.businessHoursJson?.monday;
    setBusinessHoursRange(mon ? `${mon.start}-${mon.end}` : DEFAULT_HOURS_TEXT);
    setMetaPhoneNumberId(clinic.metaPhoneNumberId ?? '');
    setMetaWabaId(clinic.metaWabaId ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFeedback(null);

    const [startRaw, endRaw] = businessHoursRange.split('-').map((s) => s.trim());
    const hoursRange =
      startRaw && endRaw ? { start: startRaw, end: endRaw } : { start: '08:30', end: '18:30' };

    const payload = {
      name: name.trim(),
      slug: slug.trim() || undefined,
      technicalResponsibleName: rtName.trim(),
      technicalResponsibleCro: rtCro.trim(),
      emergencyPhone: emergencyPhone.trim() || null,
      timezone: timezone.trim() || 'America/Sao_Paulo',
      businessHoursJson: {
        monday: hoursRange,
        tuesday: hoursRange,
        wednesday: hoursRange,
        thursday: hoursRange,
        friday: hoursRange,
        saturday: { start: '08:30', end: '12:30' }
      },
      metaPhoneNumberId: metaPhoneNumberId.trim() || null,
      metaWabaId: metaWabaId.trim() || null
    };

    setSaving(true);
    try {
      if (editingId) {
        await apiRequest(`/api/admin/clinics/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
        await onClinicsChanged(editingId);
        await loadClinicsPage();
        setFeedback({ kind: 'ok', text: 'Clínica atualizada com sucesso!' });
      } else {
        const res = await apiRequest<{ clinic: ClinicItem }>('/api/admin/clinics', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        await onClinicsChanged(res.clinic.id);
        await loadClinicsPage();
        setFeedback({
          kind: 'ok',
          text: `Clínica "${res.clinic.name}" criada com sucesso!`
        });
      }
      closeFormModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar clínica.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setFeedback(null);
    setDeleting(true);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/clinics/${deleteTarget.id}`, {
        method: 'DELETE'
      });
      setDeleteTarget(null);
      await onClinicsChanged();
      if (pagedClinics.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        await loadClinicsPage();
      }
      setFeedback({ kind: 'ok', text: res.message });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao excluir clínica.'
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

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
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Clínicas Cadastradas
              </h3>
              <p className="text-xs text-slate-500">
                {pagination.total} unidade(s) na plataforma
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="sorlivia-btn-primary inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Nova clínica
          </button>
        </div>

        {loadingList ? (
          <TableSkeleton
            columns={4}
            rows={Math.min(pageSize, 6)}
            headers={['Clínica', 'Responsável / CRO', 'Urgência / Fuso', 'Ações']}
          />
        ) : pagedClinics.length === 0 ? (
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
                  {pagedClinics.map((clinic) => {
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
                                onClick: () => openEditModal(clinic)
                              },
                              {
                                label: 'Excluir',
                                icon: Trash2,
                                variant: 'danger',
                                disabled: saving,
                                dividerBefore: true,
                                onClick: () => setDeleteTarget(clinic)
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
              startIndex={
                pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize
              }
              endIndex={Math.min(
                (pagination.page - 1) * pagination.pageSize + pagedClinics.length,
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
        onClose={saving ? () => undefined : closeFormModal}
        title={editingId ? 'Editar clínica' : 'Nova clínica'}
        subtitle="Dados cadastrais e identificação do Responsável Técnico (CFO)."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {formError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <label className="block">
              <span className="font-semibold text-slate-700">Nome da clínica *</span>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugTouched) setSlug(slugifyClient(e.target.value));
                }}
                placeholder="Ex: Odonto Sorriso Paulista"
                className="sorlivia-input mt-1"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700">Slug (identificador único)</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="odonto-sorriso-paulista"
                className="sorlivia-input mt-1 font-mono"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700">Responsável Técnico (CFO) *</span>
              <input
                required
                type="text"
                value={rtName}
                onChange={(e) => setRtName(e.target.value)}
                placeholder="Ex: Dra. Helena Duarte"
                className="sorlivia-input mt-1"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700">CRO do Responsável *</span>
              <input
                required
                type="text"
                value={rtCro}
                onChange={(e) => setRtCro(e.target.value)}
                placeholder="Ex: CRO-SP 987654"
                className="sorlivia-input mt-1"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700">Telefone de Urgência (P0)</span>
              <input
                type="text"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                placeholder="(11) 99999-0000"
                className="sorlivia-input mt-1"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700">Fuso Horário (IANA)</span>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="sorlivia-input mt-1"
              >
                <option value="America/Sao_Paulo">America/Sao_Paulo (Brasília)</option>
                <option value="America/Manaus">America/Manaus</option>
                <option value="America/Cuiaba">America/Cuiaba</option>
                <option value="America/Fortaleza">America/Fortaleza</option>
                <option value="America/Rio_Branco">America/Rio_Branco</option>
              </select>
            </label>

            <label className="block md:col-span-2">
              <span className="font-semibold text-slate-700">Horário Comercial (Seg–Sex)</span>
              <input
                type="text"
                value={businessHoursRange}
                onChange={(e) => setBusinessHoursRange(e.target.value)}
                placeholder="08:30-18:30"
                className="sorlivia-input mt-1 font-mono"
              />
            </label>
          </div>

          <p className="rounded-xl border border-brand-200/70 bg-brand-50/50 px-3.5 py-2.5 text-xs text-brand-900">
            Valores e descrições dos serviços (incluindo consulta de avaliação) são configurados na
            aba <strong>Serviços &amp; Preços</strong> dentro de cada clínica.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
            <label className="block">
              <span className="font-semibold text-slate-600">
                Meta Phone Number ID (opcional)
              </span>
              <input
                type="text"
                value={metaPhoneNumberId}
                onChange={(e) => setMetaPhoneNumberId(e.target.value)}
                placeholder="WhatsApp Cloud API"
                className="sorlivia-input mt-1 font-mono"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-600">Meta WABA ID (opcional)</span>
              <input
                type="text"
                value={metaWabaId}
                onChange={(e) => setMetaWabaId(e.target.value)}
                placeholder="ID da conta WhatsApp Business"
                className="sorlivia-input mt-1 font-mono"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={closeFormModal}
              disabled={saving}
              className="sorlivia-btn-secondary"
            >
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="sorlivia-btn-primary">
              {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Criar clínica'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title="Excluir clínica?"
        itemName={deleteTarget?.name ?? ''}
        description="Todos os dados operacionais vinculados a esta unidade serão removidos permanentemente."
        loading={deleting}
      />
    </div>
  );
}
