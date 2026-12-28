import type { AppUserRole } from '@sorlivia/core';

export interface AuthUserClaims {
  userId: string;
  email: string;
  fullName: string;
  role: AppUserRole;
  clinicId: string | null;
}

export interface AuthUserRecord extends AuthUserClaims {
  clinicName: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResult {
  token: string;
  user: AuthUserRecord;
}
