'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function ClinicIndexPage() {
  const router = useRouter();
  const params = useParams<{ clinicId: string }>();
  const clinicId = typeof params?.clinicId === 'string' ? params.clinicId : '';

  useEffect(() => {
    if (clinicId) {
      router.replace(`/clinica/${encodeURIComponent(clinicId)}/inbox`);
    }
  }, [clinicId, router]);

  return null;
}
