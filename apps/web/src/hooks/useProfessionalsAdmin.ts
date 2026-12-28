'use client';

import { useCallback, useState } from 'react';
import type { FeedbackMessage } from '@/components/FeedbackBanner';
import { useBackendPagination } from '@/hooks/useBackendPagination';
import { apiRequest } from '@/lib/apiClient';
import type { PaginationMeta, ProfessionalAdminItem } from '@/types/admin';

export interface SaveProfessionalInput {
  editingId: string | null;
  name: string;
  cro: string;
  specialtiesText: string;
  durationMinutes: string;
  active: boolean;
}

export function useProfessionalsAdmin(clinicId: string) {
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const handleError = useCallback((text: string) => {
    setFeedback({ kind: 'err', text });
  }, []);

  const professionalsFetcher = useCallback(
    async (page: number, pageSize: number) => {
      const res = await apiRequest<{
        professionals: ProfessionalAdminItem[];
        pagination?: PaginationMeta;
      }>(`/api/admin/clinics/${clinicId}/professionals?page=${page}&pageSize=${pageSize}`);
      return { items: res.professionals ?? [], pagination: res.pagination };
    },
    [clinicId]
  );

  const professionalsPagination = useBackendPagination<ProfessionalAdminItem>({
    enabled: Boolean(clinicId),
    resetKey: clinicId,
    fetcher: professionalsFetcher,
    onError: handleError,
    defaultErrorMessage: 'Erro ao listar profissionais.'
  });

  const saveProfessional = useCallback(
    async (input: SaveProfessionalInput): Promise<void> => {
      if (!clinicId) return;
      setFeedback(null);

      const specialties = input.specialtiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        name: input.name.trim(),
        cro: input.cro.trim(),
        specialties,
        defaultEvaluationMinutes: Number(input.durationMinutes) || 45,
        active: input.active
      };

      setBusy(true);
      try {
        if (input.editingId) {
          await apiRequest(`/api/admin/professionals/${input.editingId}`, {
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
        await professionalsPagination.reload();
      } finally {
        setBusy(false);
      }
    },
    [clinicId, professionalsPagination]
  );

  const rotateIcs = useCallback(
    async (prof: ProfessionalAdminItem): Promise<void> => {
      setBusy(true);
      setFeedback(null);
      try {
        await apiRequest(`/api/admin/professionals/${prof.id}/rotate-ics-token`, {
          method: 'POST',
          body: JSON.stringify({})
        });
        await professionalsPagination.reload();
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
    },
    [professionalsPagination]
  );

  const deleteProfessional = useCallback(
    async (profId: string): Promise<void> => {
      setDeleting(true);
      setFeedback(null);
      try {
        const res = await apiRequest<{ message: string }>(`/api/admin/professionals/${profId}`, {
          method: 'DELETE'
        });
        await professionalsPagination.refreshAfterDelete();
        setFeedback({ kind: 'ok', text: res.message });
      } catch (err) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Erro ao remover profissional.'
        });
      } finally {
        setDeleting(false);
      }
    },
    [professionalsPagination]
  );

  const copyIcs = useCallback(async (url: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback({ kind: 'ok', text: 'Link .ics copiado para a área de transferência!' });
    } catch {
      setFeedback({ kind: 'err', text: 'Não foi possível copiar automaticamente.' });
    }
  }, []);

  return {
    professionalsPagination,
    busy,
    deleting,
    feedback,
    saveProfessional,
    rotateIcs,
    deleteProfessional,
    copyIcs
  };
}
