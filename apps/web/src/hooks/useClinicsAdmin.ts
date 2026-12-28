'use client';

import { useCallback, useState } from 'react';
import type { FeedbackMessage } from '@/components/FeedbackBanner';
import { useBackendPagination } from '@/hooks/useBackendPagination';
import { apiRequest } from '@/lib/apiClient';
import { DEFAULT_TIMEZONE } from '@/lib/formatters';
import type { ClinicItem, PaginationMeta } from '@/types/admin';

export interface SaveClinicInput {
  editingId: string | null;
  name: string;
  slug: string;
  technicalResponsibleName: string;
  technicalResponsibleCro: string;
  emergencyPhone: string;
  timezone: string;
  businessHoursRange: string;
  metaPhoneNumberId: string;
  metaWabaId: string;
}

export function useClinicsAdmin(onClinicsChanged: (preferredActiveId?: string) => Promise<void>) {
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const handleError = useCallback((text: string) => {
    setFeedback({ kind: 'err', text });
  }, []);

  const clinicsFetcher = useCallback(async (page: number, pageSize: number) => {
    const res = await apiRequest<{
      clinics: ClinicItem[];
      pagination?: PaginationMeta;
    }>(`/api/admin/clinics?page=${page}&pageSize=${pageSize}`);
    return { items: res.clinics ?? [], pagination: res.pagination };
  }, []);

  const clinicsPagination = useBackendPagination<ClinicItem>({
    fetcher: clinicsFetcher,
    onError: handleError,
    defaultErrorMessage: 'Erro ao carregar clínicas.'
  });

  const saveClinic = useCallback(
    async (input: SaveClinicInput): Promise<void> => {
      setFeedback(null);
      const [startRaw, endRaw] = input.businessHoursRange.split('-').map((s) => s.trim());
      const hoursRange =
        startRaw && endRaw ? { start: startRaw, end: endRaw } : { start: '08:30', end: '18:30' };

      const payload = {
        name: input.name.trim(),
        slug: input.slug.trim() || undefined,
        technicalResponsibleName: input.technicalResponsibleName.trim(),
        technicalResponsibleCro: input.technicalResponsibleCro.trim(),
        emergencyPhone: input.emergencyPhone.trim() || null,
        timezone: input.timezone.trim() || DEFAULT_TIMEZONE,
        businessHoursJson: {
          monday: hoursRange,
          tuesday: hoursRange,
          wednesday: hoursRange,
          thursday: hoursRange,
          friday: hoursRange,
          saturday: { start: '08:30', end: '12:30' }
        },
        metaPhoneNumberId: input.metaPhoneNumberId.trim() || null,
        metaWabaId: input.metaWabaId.trim() || null
      };

      setSaving(true);
      try {
        if (input.editingId) {
          await apiRequest(`/api/admin/clinics/${input.editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          await onClinicsChanged(input.editingId);
          await clinicsPagination.reload();
          setFeedback({ kind: 'ok', text: 'Clínica atualizada com sucesso!' });
        } else {
          const res = await apiRequest<{ clinic: ClinicItem }>('/api/admin/clinics', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          await onClinicsChanged(res.clinic.id);
          await clinicsPagination.reload();
          setFeedback({
            kind: 'ok',
            text: `Clínica "${res.clinic.name}" criada com sucesso!`
          });
        }
      } finally {
        setSaving(false);
      }
    },
    [onClinicsChanged, clinicsPagination]
  );

  const deleteClinic = useCallback(
    async (clinicId: string): Promise<void> => {
      setFeedback(null);
      setDeleting(true);
      try {
        const res = await apiRequest<{ message: string }>(`/api/admin/clinics/${clinicId}`, {
          method: 'DELETE'
        });
        await onClinicsChanged();
        await clinicsPagination.refreshAfterDelete();
        setFeedback({ kind: 'ok', text: res.message });
      } catch (err) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Erro ao excluir clínica.'
        });
      } finally {
        setDeleting(false);
      }
    },
    [onClinicsChanged, clinicsPagination]
  );

  return {
    clinicsPagination,
    saving,
    deleting,
    feedback,
    saveClinic,
    deleteClinic
  };
}
