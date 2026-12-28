import type { AppointmentJobSchedulerPort } from '@sorlivia/core';

export interface GoogleCalendarConfig {
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
  encryptionKeyHex?: string;
  stateSecret?: string;
  fetchFn?: typeof fetch;
  jobScheduler?: AppointmentJobSchedulerPort;
}

export interface GoogleCalendarStatusDto {
  configured: boolean;
  connected: boolean;
  googleAccountEmail: string | null;
  calendarId: string | null;
  calendarSummary: string | null;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
}

export interface GoogleCalendarListItemDto {
  id: string;
  summary: string;
  primary: boolean;
  timeZone: string | null;
}

export interface GoogleCalendarEventDto {
  id: string;
  summary: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  htmlLink: string | null;
  status: string;
  source: 'GOOGLE_CALENDAR';
}

export interface GoogleBusyIntervalDto {
  startsAtMs: number;
  endsAtMs: number;
}

export interface GoogleReconcileResultDto {
  checked: number;
  cancelled: number;
  rescheduled: number;
}
