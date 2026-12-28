import type { AppointmentStatus } from '../Domain/AppointmentStatus.js';

export interface AppointmentDto {
  id: string;
  clinicId: string;
  professionalId: string;
  professionalName: string;
  patientDisplayName: string;
  specialty: string;
  startsAtIso: string;
  endsAtIso: string;
  status: AppointmentStatus;
}
