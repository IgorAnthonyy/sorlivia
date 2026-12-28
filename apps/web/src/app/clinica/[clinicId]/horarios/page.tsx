'use client';

import { useParams } from 'next/navigation';
import { SchedulesAndBlocksTab } from '@/components/Admin/SchedulesAndBlocksTab';

export default function ClinicHorariosPage() {
  const params = useParams<{ clinicId: string }>();
  const clinicId = typeof params?.clinicId === 'string' ? params.clinicId : '';

  return <SchedulesAndBlocksTab clinicId={clinicId} />;
}
