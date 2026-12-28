export interface ProfessionalAdminRecord {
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
  createdAt: string;
  updatedAt: string;
}

export interface CreateProfessionalInput {
  name: string;
  cro: string;
  specialties: string[];
  defaultEvaluationMinutes?: number;
  active?: boolean;
  calendarMirrorEnabled?: boolean;
}

export type UpdateProfessionalInput = Partial<CreateProfessionalInput>;
