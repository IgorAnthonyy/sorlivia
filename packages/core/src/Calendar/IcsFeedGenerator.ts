import { DateTime } from 'luxon';
import type { AppointmentDto } from '../Dtos/AppointmentDto.js';

export class IcsFeedGenerator {
  public generate(params: {
    clinicName: string;
    professionalName: string;
    appointments: AppointmentDto[];
  }): string {
    const lines: string[] = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Sorlivia//Agenda Clinica Independente//PT-BR',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      `X-WR-CALNAME:${this.escapeIcsText(`${params.clinicName} - ${params.professionalName}`)}`
    ];

    const dtStamp = DateTime.utc().toFormat("yyyyMMdd'T'HHmmss'Z'");

    for (const appt of params.appointments) {
      if (appt.status === 'CANCELADO') {
        continue;
      }

      const startUtc = DateTime.fromISO(appt.startsAtIso, { zone: 'utc' }).toFormat(
        "yyyyMMdd'T'HHmmss'Z'"
      );
      const endUtc = DateTime.fromISO(appt.endsAtIso, { zone: 'utc' }).toFormat(
        "yyyyMMdd'T'HHmmss'Z'"
      );

      const summary = `${appt.specialty} - ${appt.patientDisplayName}`;
      const statusTag = appt.status === 'HOLD' ? 'TENTATIVE' : 'CONFIRMED';

      lines.push(
        'BEGIN:VEVENT',
        `UID:${appt.id}@sorlivia.com.br`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART:${startUtc}`,
        `DTEND:${endUtc}`,
        `SUMMARY:${this.escapeIcsText(summary)}`,
        `STATUS:${statusTag}`,
        'END:VEVENT'
      );
    }

    lines.push('END:VCALENDAR');
    return `${lines.join('\r\n')}\r\n`;
  }

  private escapeIcsText(value: string): string {
    return value
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');
  }
}
