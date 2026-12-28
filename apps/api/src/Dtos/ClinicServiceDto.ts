export interface ClinicServiceRecord {
  id: string;
  clinicId: string;
  name: string;
  description: string | null;
  minPriceCents: number;
  durationMinutes: number;
  active: boolean;
}

export interface CreateClinicServiceInput {
  name: string;
  description?: string | null;
  minPriceCents: number;
  durationMinutes?: number;
  active?: boolean;
}

export interface UpdateClinicServiceInput {
  name?: string;
  description?: string | null;
  minPriceCents?: number;
  durationMinutes?: number;
  active?: boolean;
}
