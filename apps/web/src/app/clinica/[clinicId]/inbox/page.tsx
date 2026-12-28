'use client';

import { useParams } from 'next/navigation';
import { InboxView } from '@/components/InboxView';
import { useAuthWorkspace } from '@/context/AuthWorkspaceContext';

export default function ClinicInboxPage() {
  const params = useParams<{ clinicId: string }>();
  const clinicId = typeof params?.clinicId === 'string' ? params.clinicId : '';
  const { setP0Count } = useAuthWorkspace();

  return <InboxView clinicId={clinicId} onP0CountChange={setP0Count} />;
}
