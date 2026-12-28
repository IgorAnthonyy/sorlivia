export interface TimeSlotDto {
  professionalId: string;
  professionalName: string;
  specialty: string;
  startsAtIso: string;
  endsAtIso: string;
  periodLabel: 'manha' | 'tarde' | 'noite';
}
