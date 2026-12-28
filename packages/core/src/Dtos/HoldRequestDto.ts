export interface HoldRequestDto {
  clinicId: string;
  professionalId: string;
  patientId: string;
  specialty: string;
  startsAtIso: string;
  endsAtIso: string;
  holdMinutes?: number;
}
