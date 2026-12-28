export interface ScheduleBlockRecord {
  id: string;
  clinicId: string;
  professionalId: string;
  professionalName: string;
  startsAt: string;
  endsAt: string;
  reason: string;
}

export interface CreateScheduleBlockInput {
  professionalId?: string | null;
  applyToAllProfessionals?: boolean;
  startsAt: string;
  endsAt: string;
  reason: string;
}
