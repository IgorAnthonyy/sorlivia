'use client';

import { useCallback, useState } from 'react';
import type { FeedbackMessage } from '@/components/FeedbackBanner';
import { useBackendPagination } from '@/hooks/useBackendPagination';
import { apiRequest } from '@/lib/apiClient';
import { parseReaisInputToCents } from '@/lib/formatters';
import type { ClinicServiceItem, PaginationMeta } from '@/types/admin';

export interface SaveServiceInput {
  editingId: string | null;
  name: string;
  description: string;
  minPriceReais: string;
  durationMinutes: string;
  active: boolean;
}

export function useServicesAdmin(clinicId: string) {
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const handleError = useCallback((text: string) => {
    setFeedback({ kind: 'err', text });
  }, []);

  const servicesFetcher = useCallback(
    async (page: number, pageSize: number) => {
      const res = await apiRequest<{
        services: ClinicServiceItem[];
        pagination?: PaginationMeta;
      }>(
        `/api/admin/clinics/${encodeURIComponent(clinicId)}/services?page=${page}&pageSize=${pageSize}`
      );
      return { items: res.services ?? [], pagination: res.pagination };
    },
    [clinicId]
  );

  const servicesPagination = useBackendPagination<ClinicServiceItem>({
    enabled: Boolean(clinicId),
    resetKey: clinicId,
    fetcher: servicesFetcher,
    onError: handleError,
    defaultErrorMessage: 'Erro ao carregar serviços.'
  });

  const saveService = useCallback(
    async (input: SaveServiceInput): Promise<void> => {
      if (!clinicId) return;
      const minPriceCents = parseReaisInputToCents(input.minPriceReais);
      if (minPriceCents === null) {
        throw new Error('Informe um preço mínimo válido em reais (ex: 250,00).');
      }

      const payload = {
        name: input.name.trim(),
        description: input.description.trim() || null,
        minPriceCents,
        durationMinutes: Number(input.durationMinutes) || 45,
        active: input.active
      };

      setSaving(true);
      setFeedback(null);
      try {
        if (input.editingId) {
          await apiRequest(`/api/admin/services/${encodeURIComponent(input.editingId)}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          setFeedback({ kind: 'ok', text: 'Serviço atualizado com sucesso!' });
        } else {
          await apiRequest(`/api/admin/clinics/${encodeURIComponent(clinicId)}/services`, {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          setFeedback({ kind: 'ok', text: 'Serviço cadastrado e disponível para a IA!' });
        }
        await servicesPagination.reload();
      } finally {
        setSaving(false);
      }
    },
    [clinicId, servicesPagination]
  );

  const toggleActive = useCallback(
    async (svc: ClinicServiceItem): Promise<void> => {
      try {
        await apiRequest(`/api/admin/services/${encodeURIComponent(svc.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ active: !svc.active })
        });
        await servicesPagination.reload();
      } catch (err) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Erro ao alterar status do serviço.'
        });
      }
    },
    [servicesPagination]
  );

  const deleteService = useCallback(
    async (svc: ClinicServiceItem): Promise<void> => {
      setDeleting(true);
      setFeedback(null);
      try {
        await apiRequest(`/api/admin/services/${encodeURIComponent(svc.id)}`, {
          method: 'DELETE'
        });
        setFeedback({ kind: 'ok', text: `Serviço "${svc.name}" removido.` });
        await servicesPagination.refreshAfterDelete();
      } catch (err) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Erro ao remover serviço.'
        });
      } finally {
        setDeleting(false);
      }
    },
    [servicesPagination]
  );

  return {
    servicesPagination,
    saving,
    deleting,
    feedback,
    saveService,
    toggleActive,
    deleteService
  };
}
