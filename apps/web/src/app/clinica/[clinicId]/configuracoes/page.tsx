'use client';

import { useParams } from 'next/navigation';
import { ClinicSettingsAndGoogleView } from '@/components/Admin/ClinicSettingsAndGoogleView';
import { useAuthWorkspace } from '@/context/AuthWorkspaceContext';

export default function ClinicConfiguracoesPage() {
  const params = useParams<{ clinicId: string }>();
  const clinicId = typeof params?.clinicId === 'string' ? params.clinicId : '';
  const { clinics, refreshClinics } = useAuthWorkspace();

  const activeClinic = clinics.find((c) => c.id === clinicId) ?? null;

  return (
    <ClinicSettingsAndGoogleView
      clinic={activeClinic}
      onClinicUpdated={async () => {
        await refreshClinics();
      }}
    />
  );
}
