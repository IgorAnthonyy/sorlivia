'use client';

import { CalendarOff, Clock3, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { Modal } from '@/components/Modal';
import { RowActionsMenu } from '@/components/RowActionsMenu';
import { TablePagination } from '@/components/TablePagination';
import { TableSkeleton } from '@/components/TableSkeleton';
import { apiRequest } from '@/lib/apiClient';
import type {
  AvailabilityRuleItem,
  PaginationMeta,
  ProfessionalAdminItem,
  ScheduleBlockItem
} from '@/types/admin';

const WEEKDAYS = [
  { value: 0, label: 'Domingo' },
  { value: 1, label: 'Segunda-feira' },
  { value: 2, label: 'Terça-feira' },
  { value: 3, label: 'Quarta-feira' },
  { value: 4, label: 'Quinta-feira' },
  { value: 5, label: 'Sexta-feira' },
  { value: 6, label: 'Sábado' }
];

export function SchedulesAndBlocksTab({ clinicId }: { clinicId: string }) {
  const [professionals, setProfessionals] = useState<ProfessionalAdminItem[]>([]);
  const [selectedProfId, setSelectedProfId] = useState('');
  const [rules, setRules] = useState<AvailabilityRuleItem[]>([]);
  const [rulesPage, setRulesPage] = useState(1);
  const [rulesPageSize, setRulesPageSize] = useState(10);
  const [rulesMeta, setRulesMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1
  });
  const [loadingRules, setLoadingRules] = useState(true);

  const [blocks, setBlocks] = useState<ScheduleBlockItem[]>([]);
  const [blocksPage, setBlocksPage] = useState(1);
  const [blocksPageSize, setBlocksPageSize] = useState(10);
  const [blocksMeta, setBlocksMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1
  });
  const [loadingBlocks, setLoadingBlocks] = useState(true);

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTimeLocal, setStartTimeLocal] = useState('09:00');
  const [endTimeLocal, setEndTimeLocal] = useState('12:00');
  const [ruleFormError, setRuleFormError] = useState<string | null>(null);

  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [blockTarget, setBlockTarget] = useState('ALL');
  const [blockStartsAt, setBlockStartsAt] = useState('');
  const [blockEndsAt, setBlockEndsAt] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [blockFormError, setBlockFormError] = useState<string | null>(null);

  const [deleteRuleTarget, setDeleteRuleTarget] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [deleteBlockTarget, setDeleteBlockTarget] = useState<ScheduleBlockItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadProfessionals = useCallback(async () => {
    if (!clinicId) return;
    try {
      const profRes = await apiRequest<{ professionals: ProfessionalAdminItem[] }>(
        `/api/admin/clinics/${clinicId}/professionals`
      );
      const profs = profRes.professionals ?? [];
      setProfessionals(profs);
      setSelectedProfId((prev) =>
        prev && profs.some((p) => p.id === prev) ? prev : (profs[0]?.id ?? '')
      );
      if (profs.length === 0) {
        setLoadingRules(false);
      }
    } catch (err) {
      setLoadingRules(false);
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar profissionais.'
      });
    }
  }, [clinicId]);

  const loadBlocks = useCallback(async () => {
    if (!clinicId) return;
    setLoadingBlocks(true);
    try {
      const res = await apiRequest<{
        blocks: ScheduleBlockItem[];
        pagination?: PaginationMeta;
      }>(
        `/api/admin/clinics/${clinicId}/schedule-blocks?page=${blocksPage}&pageSize=${blocksPageSize}`
      );
      const list = res.blocks ?? [];
      const meta = res.pagination ?? {
        page: blocksPage,
        pageSize: blocksPageSize,
        total: list.length,
        totalPages: 1
      };
      if (blocksPage > meta.totalPages) {
        setBlocksPage(meta.totalPages);
        return;
      }
      setBlocks(list);
      setBlocksMeta(meta);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar bloqueios.'
      });
    } finally {
      setLoadingBlocks(false);
    }
  }, [clinicId, blocksPage, blocksPageSize]);

  const loadRules = useCallback(async () => {
    if (!selectedProfId) {
      setRules([]);
      setRulesMeta({ page: 1, pageSize: rulesPageSize, total: 0, totalPages: 1 });
      setLoadingRules(false);
      return;
    }
    setLoadingRules(true);
    try {
      const res = await apiRequest<{
        rules: AvailabilityRuleItem[];
        pagination?: PaginationMeta;
      }>(
        `/api/admin/professionals/${selectedProfId}/availability-rules?page=${rulesPage}&pageSize=${rulesPageSize}`
      );
      const list = res.rules ?? [];
      const meta = res.pagination ?? {
        page: rulesPage,
        pageSize: rulesPageSize,
        total: list.length,
        totalPages: 1
      };
      if (rulesPage > meta.totalPages) {
        setRulesPage(meta.totalPages);
        return;
      }
      setRules(list);
      setRulesMeta(meta);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar grade semanal.'
      });
    } finally {
      setLoadingRules(false);
    }
  }, [selectedProfId, rulesPage, rulesPageSize]);

  useEffect(() => {
    setRulesPage(1);
    setBlocksPage(1);
    loadProfessionals();
  }, [loadProfessionals]);

  useEffect(() => {
    loadBlocks();
  }, [loadBlocks]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfId) return;
    setBusy(true);
    setRuleFormError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/professionals/${selectedProfId}/availability-rules`, {
        method: 'POST',
        body: JSON.stringify({
          dayOfWeek: Number(dayOfWeek),
          startTimeLocal,
          endTimeLocal
        })
      });
      setRuleModalOpen(false);
      await loadRules();
      setFeedback({ kind: 'ok', text: 'Turno semanal adicionado à grade do profissional!' });
    } catch (err) {
      setRuleFormError(err instanceof Error ? err.message : 'Erro ao adicionar turno.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteRule = async () => {
    if (!deleteRuleTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/availability-rules/${deleteRuleTarget.id}`, {
        method: 'DELETE'
      });
      setDeleteRuleTarget(null);
      if (rules.length === 1 && rulesPage > 1) {
        setRulesPage((prev) => prev - 1);
      } else {
        await loadRules();
      }
      setFeedback({ kind: 'ok', text: 'Turno removido da grade.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao remover turno.'
      });
      setDeleteRuleTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicId) return;
    setBusy(true);
    setBlockFormError(null);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/clinics/${clinicId}/schedule-blocks`, {
        method: 'POST',
        body: JSON.stringify({
          applyToAllProfessionals: blockTarget === 'ALL',
          professionalId: blockTarget === 'ALL' ? null : blockTarget,
          startsAt: new Date(blockStartsAt).toISOString(),
          endsAt: new Date(blockEndsAt).toISOString(),
          reason: blockReason.trim()
        })
      });
      setBlockModalOpen(false);
      setBlockReason('');
      setBlockStartsAt('');
      setBlockEndsAt('');
      setBlockTarget('ALL');
      await loadBlocks();
      setFeedback({ kind: 'ok', text: 'Bloqueio de agenda registrado com sucesso!' });
    } catch (err) {
      setBlockFormError(err instanceof Error ? err.message : 'Erro ao criar bloqueio.');
    } finally {
      setBusy(false);
    }
  };

  const confirmDeleteBlock = async () => {
    if (!deleteBlockTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/schedule-blocks/${deleteBlockTarget.id}`, {
        method: 'DELETE'
      });
      setDeleteBlockTarget(null);
      if (blocks.length === 1 && blocksPage > 1) {
        setBlocksPage((prev) => prev - 1);
      } else {
        await loadBlocks();
      }
      setFeedback({ kind: 'ok', text: 'Bloqueio removido.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao remover bloqueio.'
      });
      setDeleteBlockTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const selectedProfName =
    professionals.find((p) => p.id === selectedProfId)?.name ?? 'Profissional';

  if (!clinicId) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-900">
        Selecione uma clínica ativa primeiro.
      </div>
    );
  }

  return (
    <div className="space-y-5">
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
              <Clock3 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Grade Semanal por Profissional
              </h3>
              <p className="text-xs text-slate-500">
                {rulesMeta.total} turno(s) cadastrado(s)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Selecionar profissional"
              value={selectedProfId}
              onChange={(e) => {
                setSelectedProfId(e.target.value);
                setRulesPage(1);
              }}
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
              onClick={() => {
                setRuleFormError(null);
                setRuleModalOpen(true);
              }}
              className="sorlivia-btn-primary inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Novo turno
            </button>
          </div>
        </div>

        <div>
          {loadingRules ? (
            <TableSkeleton
              columns={3}
              rows={Math.min(rulesPageSize, 5)}
              headers={['Dia da semana', 'Horário', 'Ações']}
            />
          ) : rules.length === 0 ? (
            <p className="text-xs text-slate-500">
              Nenhum turno cadastrado para este profissional. Clique em &ldquo;Novo turno&rdquo;
              para a IA oferecer horários.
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
                                    setDeleteRuleTarget({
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
                page={rulesMeta.page}
                pageSize={rulesMeta.pageSize}
                totalItems={rulesMeta.total}
                totalPages={rulesMeta.totalPages}
                startIndex={
                  rulesMeta.total === 0 ? 0 : (rulesMeta.page - 1) * rulesMeta.pageSize
                }
                endIndex={Math.min(
                  (rulesMeta.page - 1) * rulesMeta.pageSize + rules.length,
                  rulesMeta.total
                )}
                onPageChange={setRulesPage}
                onPageSizeChange={(nextSize) => {
                  setRulesPageSize(nextSize);
                  setRulesPage(1);
                }}
              />
            </>
          )}
        </div>
      </section>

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
              <p className="text-xs text-slate-500">
                {blocksMeta.total} bloqueio(s) cadastrado(s)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setBlockFormError(null);
              setBlockModalOpen(true);
            }}
            className="sorlivia-btn-primary inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Novo bloqueio
          </button>
        </div>

        <div>
          {loadingBlocks ? (
            <TableSkeleton
              columns={4}
              rows={Math.min(blocksPageSize, 5)}
              headers={['Período', 'Profissional / Escopo', 'Motivo', 'Ações']}
            />
          ) : blocks.length === 0 ? (
            <p className="text-xs text-slate-500">
              Nenhum bloqueio futuro cadastrado. Clique em &ldquo;Novo bloqueio&rdquo; para
              registrar feriados ou ausências.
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
                          {new Date(block.startsAt).toLocaleString('pt-BR', {
                            dateStyle: 'short',
                            timeStyle: 'short'
                          })}{' '}
                          –{' '}
                          {new Date(block.endsAt).toLocaleString('pt-BR', {
                            dateStyle: 'short',
                            timeStyle: 'short'
                          })}
                        </td>
                        <td className="py-2.5 px-3 align-middle font-medium text-slate-800">
                          {block.professionalName}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-slate-600">
                          {block.reason}
                        </td>
                        <td className="py-2.5 pl-3 align-middle text-right whitespace-nowrap">
                          <RowActionsMenu
                            ariaLabel={`Ações para bloqueio ${block.reason}`}
                            items={[
                              {
                                label: 'Remover bloqueio',
                                icon: Trash2,
                                variant: 'danger',
                                disabled: busy,
                                onClick: () => setDeleteBlockTarget(block)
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
                page={blocksMeta.page}
                pageSize={blocksMeta.pageSize}
                totalItems={blocksMeta.total}
                totalPages={blocksMeta.totalPages}
                startIndex={
                  blocksMeta.total === 0 ? 0 : (blocksMeta.page - 1) * blocksMeta.pageSize
                }
                endIndex={Math.min(
                  (blocksMeta.page - 1) * blocksMeta.pageSize + blocks.length,
                  blocksMeta.total
                )}
                onPageChange={setBlocksPage}
                onPageSizeChange={(nextSize) => {
                  setBlocksPageSize(nextSize);
                  setBlocksPage(1);
                }}
              />
            </>
          )}
        </div>
      </section>

      <Modal
        open={ruleModalOpen}
        onClose={busy ? () => undefined : () => setRuleModalOpen(false)}
        title="Novo turno semanal"
        subtitle={`Adicionar horário recorrente para ${selectedProfName}.`}
        size="sm"
      >
        <form onSubmit={handleAddRule} className="space-y-4 text-xs">
          {ruleFormError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {ruleFormError}
            </div>
          ) : null}

          <label className="block">
            <span className="font-semibold text-slate-700">Dia da semana *</span>
            <select
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(Number(e.target.value))}
              className="sorlivia-input mt-1"
            >
              {WEEKDAYS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-semibold text-slate-700">Início *</span>
              <input
                required
                type="time"
                value={startTimeLocal}
                onChange={(e) => setStartTimeLocal(e.target.value)}
                className="sorlivia-input mt-1"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-slate-700">Término *</span>
              <input
                required
                type="time"
                value={endTimeLocal}
                onChange={(e) => setEndTimeLocal(e.target.value)}
                className="sorlivia-input mt-1"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setRuleModalOpen(false)}
              disabled={busy}
              className="sorlivia-btn-secondary"
            >
              Cancelar
            </button>
            <button type="submit" disabled={busy} className="sorlivia-btn-primary">
              {busy ? 'Salvando...' : 'Adicionar turno'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={blockModalOpen}
        onClose={busy ? () => undefined : () => setBlockModalOpen(false)}
        title="Novo bloqueio de agenda"
        subtitle="Impede agendamentos da IA durante feriados, férias ou compromissos."
        size="md"
      >
        <form onSubmit={handleAddBlock} className="space-y-4 text-xs">
          {blockFormError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {blockFormError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="font-semibold text-slate-700">Aplicar para</span>
              <select
                value={blockTarget}
                onChange={(e) => setBlockTarget(e.target.value)}
                className="sorlivia-input mt-1 text-xs"
              >
                <option value="ALL">Toda a clínica (todos os doutores ativos)</option>
                {professionals.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700">Motivo *</span>
              <input
                required
                type="text"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="Ex: Feriado, Férias, Congresso"
                className="sorlivia-input mt-1 text-xs"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700">Início *</span>
              <input
                required
                type="datetime-local"
                value={blockStartsAt}
                onChange={(e) => setBlockStartsAt(e.target.value)}
                className="sorlivia-input mt-1 text-xs"
              />
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700">Término *</span>
              <input
                required
                type="datetime-local"
                value={blockEndsAt}
                onChange={(e) => setBlockEndsAt(e.target.value)}
                className="sorlivia-input mt-1 text-xs"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setBlockModalOpen(false)}
              disabled={busy}
              className="sorlivia-btn-secondary"
            >
              Cancelar
            </button>
            <button type="submit" disabled={busy} className="sorlivia-btn-primary">
              {busy ? 'Salvando...' : 'Cadastrar bloqueio'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteRuleTarget)}
        onClose={() => setDeleteRuleTarget(null)}
        onConfirm={confirmDeleteRule}
        title="Remover turno semanal?"
        itemName={deleteRuleTarget?.label ?? ''}
        description="A IA deixará de oferecer novos horários neste turno recorrente."
        loading={deleting}
      />

      <ConfirmDeleteModal
        open={Boolean(deleteBlockTarget)}
        onClose={() => setDeleteBlockTarget(null)}
        onConfirm={confirmDeleteBlock}
        title="Remover bloqueio de agenda?"
        itemName={deleteBlockTarget?.reason ?? ''}
        description="Os horários deste período voltarão a ficar disponíveis conforme a grade semanal."
        loading={deleting}
      />
    </div>
  );
}
