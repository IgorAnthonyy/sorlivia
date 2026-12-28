'use client';

import { useParams, useRouter } from 'next/navigation';
import { ScheduleView } from '@/components/ScheduleView';

export default function ClinicAgendaPage() {
  const router = useRouter();
  const params = useParams<{ clinicId: string }>();
  const clinicId = typeof params?.clinicId === 'string' ? params.clinicId : '';

  return (
    <ScheduleView
      clinicId={clinicId}
      onOpenGoogleSettings={() =>
        router.push(`/clinica/${encodeURIComponent(clinicId)}/configuracoes`)
      }
    />
  );
}
