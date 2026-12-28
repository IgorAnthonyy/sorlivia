import type { BusyIntervalMs } from '../Calendar/SlotAvailabilityCalculator.js';

export interface ExternalCalendarCreateEventInput {
  clinicId: string;
  specialty: string;
  patientDisplayName: string;
  professionalName: string;
  startsAtIso: string;
  endsAtIso: string;
}

export interface ExternalCalendarUpdateEventInput {
  clinicId: string;
  googleEventId: string;
  specialty: string;
  patientDisplayName: string;
  professionalName: string;
  startsAtIso: string;
  endsAtIso: string;
}

export interface ExternalCalendarSyncPort {
  listBusyIntervals(clinicId: string, fromIso: string, toIso: string): Promise<BusyIntervalMs[]>;
  createEventForAppointment(params: ExternalCalendarCreateEventInput): Promise<string | null>;
  updateEventForAppointment(params: ExternalCalendarUpdateEventInput): Promise<boolean>;
  deleteEventForAppointment(clinicId: string, googleEventId: string): Promise<void>;
}
