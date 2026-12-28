'use client';

import { useParams } from 'next/navigation';
import { ProfessionalsAdminTab } from '@/components/Admin/ProfessionalsAdminTab';

export default function ClinicDoutoresPage() {
  const params = useParams<{ clinicId: string }>();
  const clinicId = typeof params?.clinicId === 'string' ? params.clinicId : '';

  return <ProfessionalsAdminTab clinicId={clinicId} />;
}
