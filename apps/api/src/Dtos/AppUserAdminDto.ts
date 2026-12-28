import type { AppUserRole } from '@sorlivia/core';

export interface AppUserAdminRecord {
  id: string;
  email: string;
  fullName: string;
  role: AppUserRole;
  clinicId: string | null;
  clinicName: string | null;
  active: boolean;
  createdAt: string;
}

export interface CreateAppUserInput {
  email: string;
  fullName: string;
  password: string;
  role: AppUserRole;
  clinicId?: string | null;
  active?: boolean;
}

export interface UpdateAppUserInput {
  fullName?: string;
  password?: string;
  role?: AppUserRole;
  clinicId?: string | null;
  active?: boolean;
}
