export interface AvailabilityRuleRecord {
  id: string;
  clinicId: string;
  professionalId: string;
  dayOfWeek: number;
  startTimeLocal: string;
  endTimeLocal: string;
  active: boolean;
}

export interface CreateAvailabilityRuleInput {
  dayOfWeek: number;
  startTimeLocal: string;
  endTimeLocal: string;
}
