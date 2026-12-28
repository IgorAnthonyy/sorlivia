export type AppUserRole = 'SORLIVIA_ADMIN' | 'CLINIC_MANAGER';

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AuthUser {
  userId: string;
  email: string;
  fullName: string;
  role: AppUserRole;
  clinicId: string | null;
  clinicName: string | null;
}

export interface ClinicItem {
  id: string;
  name: string;
  slug: string;
  technicalResponsibleName: string;
  technicalResponsibleCro: string;
  evaluationPriceCents: number;
  evaluationPolicyText: string;
  timezone: string;
  businessHoursJson: Record<string, { start: string; end: string } | null>;
  emergencyPhone: string | null;
  metaPhoneNumberId: string | null;
  metaWabaId: string | null;
}

export interface ClinicServiceItem {
  id: string;
  clinicId: string;
  name: string;
  description: string | null;
  minPriceCents: number;
  durationMinutes: number;
  active: boolean;
}

export interface AppUserAdminItem {
  id: string;
  email: string;
  fullName: string;
  role: AppUserRole;
  clinicId: string | null;
  clinicName: string | null;
  active: boolean;
  createdAt: string;
}

export interface ProfessionalAdminItem {
  id: string;
  clinicId: string;
  name: string;
  cro: string;
  specialties: string[];
  defaultEvaluationMinutes: number;
  calendarToken: string;
  icsUrl: string;
  calendarMirrorEnabled: boolean;
  active: boolean;
}

export interface AvailabilityRuleItem {
  id: string;
  clinicId: string;
  professionalId: string;
  dayOfWeek: number;
  startTimeLocal: string;
  endTimeLocal: string;
  active: boolean;
}

export interface ScheduleBlockItem {
  id: string;
  clinicId: string;
  professionalId: string;
  professionalName: string;
  startsAt: string;
  endsAt: string;
  reason: string;
}

export interface GoogleCalendarStatus {
  configured: boolean;
  connected: boolean;
  googleAccountEmail: string | null;
  calendarId: string | null;
  calendarSummary: string | null;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
}

export interface GoogleCalendarOption {
  id: string;
  summary: string;
  primary: boolean;
  timeZone: string | null;
}

export interface GoogleCalendarEventItem {
  id: string;
  summary: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  htmlLink: string | null;
  status: string;
  source: 'GOOGLE_CALENDAR';
}
