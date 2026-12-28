'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FeedbackMessage } from '@/components/FeedbackBanner';
import { useBackendPagination } from '@/hooks/useBackendPagination';
import { apiRequest } from '@/lib/apiClient';
import type {
  AvailabilityRuleItem,
  PaginationMeta,
  ProfessionalAdminItem,
  ScheduleBlockItem
} from '@/types/admin';

export interface DeleteRuleTarget {
  id: string;
  label: string;
}

export interface CreateRuleInput {
  dayOfWeek: number;
  startTimeLocal: string;
  endTimeLocal: string;
}

export interface CreateBlockInput {
  blockTarget: string;
  startsAt: string;
  endsAt: string;
  reason: string;
}

export function useSchedulesAndBlocks(clinicId: string) {
  const [professionals, setProfessionals] = useState<ProfessionalAdminItem[]>([]);
  const [selectedProfId, setSelectedProfId] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const handleError = useCallback((text: string) => {
    setFeedback({ kind: 'err', text });
  }, []);

  const rulesFetcher = useCallback(
    async (page: number, pageSize: number) => {
      const res = await apiRequest<{
        rules: AvailabilityRuleItem[];
        pagination?: PaginationMeta;
      }>(
        `/api/admin/professionals/${selectedProfId}/availability-rules?page=${page}&pageSize=${pageSize}`
      );
      return { items: res.rules ?? [], pagination: res.pagination };
    },
    [selectedProfId]
  );

  const blocksFetcher = useCallback(
    async (page: number, pageSize: number) => {
      const res = await apiRequest<{
        blocks: ScheduleBlockItem[];
        pagination?: PaginationMeta;
      }>(`/api/admin/clinics/${clinicId}/schedule-blocks?page=${page}&pageSize=${pageSize}`);
      return { items: res.blocks ?? [], pagination: res.pagination };
    },
    [clinicId]
  );

  const rulesPagination = useBackendPagination<AvailabilityRuleItem>({
    enabled: Boolean(selectedProfId),
    resetKey: `${clinicId}:${selectedProfId}`,
    fetcher: rulesFetcher,
    onError: handleError,
    defaultErrorMessage: 'Erro ao carregar grade semanal.'
  });

  const blocksPagination = useBackendPagination<ScheduleBlockItem>({
    enabled: Boolean(clinicId),
    resetKey: clinicId,
    fetcher: blocksFetcher,
    onError: handleError,
    defaultErrorMessage: 'Erro ao carregar bloqueios.'
  });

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
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Erro ao carregar profissionais.'
      });
    }
  }, [clinicId]);

  useEffect(() => {
    loadProfessionals();
  }, [loadProfessionals]);

  const selectProfessional = useCallback(
    (profId: string) => {
      setSelectedProfId(profId);
      rulesPagination.resetPage();
    },
    [rulesPagination]
  );

  const addRule = useCallback(
    async (input: CreateRuleInput): Promise<void> => {
      if (!selectedProfId) return;
      setBusy(true);
      setFeedback(null);
      try {
        await apiRequest(`/api/admin/professionals/${selectedProfId}/availability-rules`, {
          method: 'POST',
          body: JSON.stringify({
            dayOfWeek: Number(input.dayOfWeek),
            startTimeLocal: input.startTimeLocal,
            endTimeLocal: input.endTimeLocal
          })
        });
        await rulesPagination.reload();
        setFeedback({ kind: 'ok', text: 'Turno semanal adicionado à grade do profissional!' });
      } finally {
        setBusy(false);
      }
    },
    [selectedProfId, rulesPagination]
  );

  const deleteRule = useCallback(
    async (ruleId: string): Promise<void> => {
      setDeleting(true);
      setFeedback(null);
      try {
        await apiRequest(`/api/admin/availability-rules/${ruleId}`, {
          method: 'DELETE'
        });
        await rulesPagination.refreshAfterDelete();
        setFeedback({ kind: 'ok', text: 'Turno removido da grade.' });
      } catch (err) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Erro ao remover turno.'
        });
      } finally {
        setDeleting(false);
      }
    },
    [rulesPagination]
  );

  const addBlock = useCallback(
    async (input: CreateBlockInput): Promise<void> => {
      if (!clinicId) return;
      setBusy(true);
      setFeedback(null);
      try {
        await apiRequest(`/api/admin/clinics/${clinicId}/schedule-blocks`, {
          method: 'POST',
          body: JSON.stringify({
            applyToAllProfessionals: input.blockTarget === 'ALL',
            professionalId: input.blockTarget === 'ALL' ? null : input.blockTarget,
            startsAt: new Date(input.startsAt).toISOString(),
            endsAt: new Date(input.endsAt).toISOString(),
            reason: input.reason.trim()
          })
        });
        await blocksPagination.reload();
        setFeedback({ kind: 'ok', text: 'Bloqueio de agenda registrado com sucesso!' });
      } finally {
        setBusy(false);
      }
    },
    [clinicId, blocksPagination]
  );

  const deleteBlock = useCallback(
    async (blockId: string): Promise<void> => {
      setDeleting(true);
      setFeedback(null);
      try {
        await apiRequest(`/api/admin/schedule-blocks/${blockId}`, {
          method: 'DELETE'
        });
        await blocksPagination.refreshAfterDelete();
        setFeedback({ kind: 'ok', text: 'Bloqueio removido.' });
      } catch (err) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Erro ao remover bloqueio.'
        });
      } finally {
        setDeleting(false);
      }
    },
    [blocksPagination]
  );

  const selectedProfName =
    professionals.find((p) => p.id === selectedProfId)?.name ?? 'Profissional';

  return {
    professionals,
    selectedProfId,
    selectedProfName,
    selectProfessional,
    rulesPagination,
    blocksPagination,
    busy,
    deleting,
    feedback,
    addRule,
    deleteRule,
    addBlock,
    deleteBlock
  };
}
