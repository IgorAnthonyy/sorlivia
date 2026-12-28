export interface BusinessHoursMap {
  [dayKey: string]: { start: string; end: string } | null;
}

export interface ClinicAdminRecord {
  id: string;
  name: string;
  slug: string;
  technicalResponsibleName: string;
  technicalResponsibleCro: string;
  evaluationPriceCents: number;
  evaluationPolicyText: string;
  timezone: string;
  businessHoursJson: BusinessHoursMap;
  emergencyPhone: string | null;
  metaPhoneNumberId: string | null;
  metaWabaId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateClinicInput {
  name: string;
  slug?: string;
  technicalResponsibleName: string;
  technicalResponsibleCro: string;
  evaluationPriceCents?: number;
  evaluationPolicyText?: string;
  timezone?: string;
  businessHoursJson?: BusinessHoursMap;
  emergencyPhone?: string | null;
  metaPhoneNumberId?: string | null;
  metaWabaId?: string | null;
}

export type UpdateClinicInput = Partial<CreateClinicInput>;
