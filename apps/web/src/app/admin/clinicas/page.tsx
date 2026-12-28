'use client';

import { useRouter } from 'next/navigation';
import { ClinicsAdminTab } from '@/components/Admin/ClinicsAdminTab';
import { useAuthWorkspace } from '@/context/AuthWorkspaceContext';

export default function AdminClinicasPage() {
  const router = useRouter();
  const { clinics, refreshClinics } = useAuthWorkspace();

  return (
    <ClinicsAdminTab
      clinics={clinics}
      activeClinicId=""
      onSelectActiveClinic={(clinicId) =>
        router.push(`/clinica/${encodeURIComponent(clinicId)}/inbox`)
      }
      onClinicsChanged={async () => {
        await refreshClinics();
      }}
    />
  );
}
