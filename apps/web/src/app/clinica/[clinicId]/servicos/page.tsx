'use client';

import { useParams } from 'next/navigation';
import { ServicesAdminView } from '@/components/Admin/ServicesAdminView';

export default function ClinicServicosPage() {
  const params = useParams<{ clinicId: string }>();
  const clinicId = typeof params?.clinicId === 'string' ? params.clinicId : '';

  return <ServicesAdminView clinicId={clinicId} />;
}
