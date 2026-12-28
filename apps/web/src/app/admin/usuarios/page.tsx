'use client';

import { UsersAdminView } from '@/components/Admin/UsersAdminView';
import { useAuthWorkspace } from '@/context/AuthWorkspaceContext';

export default function AdminUsuariosPage() {
  const { clinics, user } = useAuthWorkspace();

  if (!user) return null;

  return <UsersAdminView clinics={clinics} currentUserId={user.userId} />;
}
