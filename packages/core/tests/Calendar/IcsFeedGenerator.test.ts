import { describe, expect, it } from 'vitest';
import { IcsFeedGenerator } from '../../src/Calendar/IcsFeedGenerator.js';

describe('IcsFeedGenerator', () => {
  it('gera feed iCal válido com privacidade mínima e ignora cancelados', () => {
    const generator = new IcsFeedGenerator();
    const ics = generator.generate({
      clinicName: 'Clínica Sorlivia Demo',
      professionalName: 'Dr. Carlos Mendes',
      appointments: [
        {
          id: 'appt-1',
          clinicId: 'clinic-1',
          professionalId: 'prof-1',
          professionalName: 'Dr. Carlos Mendes',
          patientDisplayName: 'João S.',
          specialty: 'Avaliação Implante',
          startsAtIso: '2026-12-26T12:00:00.000Z',
          endsAtIso: '2026-12-26T12:45:00.000Z',
          status: 'CONFIRMADO'
        },
        {
          id: 'appt-2',
          clinicId: 'clinic-1',
          professionalId: 'prof-1',
          professionalName: 'Dr. Carlos Mendes',
          patientDisplayName: 'Maria P.',
          specialty: 'Avaliação Implante',
          startsAtIso: '2026-12-26T14:00:00.000Z',
          endsAtIso: '2026-12-26T14:45:00.000Z',
          status: 'CANCELADO'
        }
      ]
    });

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Avaliação Implante - João S.');
    expect(ics).toContain('STATUS:CONFIRMED');
    expect(ics).not.toContain('Maria P.');
    expect(ics).toContain('END:VCALENDAR');
  });
});
