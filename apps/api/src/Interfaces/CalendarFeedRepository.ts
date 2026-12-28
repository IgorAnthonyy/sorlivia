import type { AppointmentDto } from '@sorlivia/core';

export interface CalendarFeedData {
  clinicName: string;
  professionalName: string;
  appointments: AppointmentDto[];
}

export interface CalendarFeedRepository {
  findByCalendarToken(token: string): Promise<CalendarFeedData | null>;
}
