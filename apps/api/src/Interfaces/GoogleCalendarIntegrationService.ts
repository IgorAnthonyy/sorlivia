import type {
  GoogleCalendarEventDto,
  GoogleCalendarListItemDto,
  GoogleCalendarStatusDto,
  GoogleReconcileResultDto
} from '@sorlivia/adapters';

export interface GoogleCalendarIntegrationService {
  isConfigured(): boolean;
  getStatus(clinicId: string): Promise<GoogleCalendarStatusDto>;
  getAuthUrl(clinicId: string): string;
  handleOAuthCallback(
    code: string,
    state: string
  ): Promise<{ clinicId: string; googleAccountEmail: string | null }>;
  listCalendars(clinicId: string): Promise<GoogleCalendarListItemDto[]>;
  selectCalendar(
    clinicId: string,
    calendarId: string,
    calendarSummary?: string
  ): Promise<GoogleCalendarStatusDto>;
  disconnect(clinicId: string): Promise<void>;
  listEvents(clinicId: string, fromIso: string, toIso: string): Promise<GoogleCalendarEventDto[]>;
  reconcileAppointmentsFromGoogle(clinicId: string): Promise<GoogleReconcileResultDto>;
}
