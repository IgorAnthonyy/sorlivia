import type { AppointmentStatus } from '../Domain/AppointmentStatus.js';

export interface HoldResultDto {
  appointmentId: string;
  status: AppointmentStatus;
  holdExpiresAtIso: string;
}
