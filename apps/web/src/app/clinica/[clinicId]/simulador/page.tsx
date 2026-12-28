'use client';

import { useParams } from 'next/navigation';
import { SimulatorView } from '@/components/SimulatorView';

export default function ClinicSimuladorPage() {
  const params = useParams<{ clinicId: string }>();
  const clinicId = typeof params?.clinicId === 'string' ? params.clinicId : '';

  return <SimulatorView clinicId={clinicId} />;
}
