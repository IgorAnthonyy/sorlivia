import type { AppointmentDto } from '../Dtos/AppointmentDto.js';
import type { HoldRequestDto } from '../Dtos/HoldRequestDto.js';
import type { HoldResultDto } from '../Dtos/HoldResultDto.js';
import type { TimeSlotDto } from '../Dtos/TimeSlotDto.js';

export interface CalendarPort {
  listAvailableSlots(params: {
    clinicId: string;
    specialty?: string;
    professionalId?: string;
    fromIso: string;
    toIso: string;
    timezone: string;
    limit?: number;
  }): Promise<TimeSlotDto[]>;

  createHold(request: HoldRequestDto): Promise<HoldResultDto>;

  confirmHold(params: {
    clinicId: string;
    appointmentId: string;
    patientId?: string;
  }): Promise<AppointmentDto>;

  rescheduleAppointment(params: {
    clinicId: string;
    appointmentId: string;
    newStartsAtIso: string;
    newEndsAtIso: string;
  }): Promise<AppointmentDto>;

  cancelAppointment(params: {
    clinicId: string;
    appointmentId: string;
    patientId?: string;
    reason?: string;
  }): Promise<void>;
}
