import { and, appointments, clinics, eq, inArray, patients, professionals, type SorliviaDb } from '@sorlivia/db';
import type {
  CalendarFeedData,
  CalendarFeedRepository
} from '../Interfaces/CalendarFeedRepository.js';

export class DrizzleCalendarFeedRepository implements CalendarFeedRepository {
  constructor(private readonly db: SorliviaDb) {}

  public async findByCalendarToken(token: string): Promise<CalendarFeedData | null> {
    const [prof] = await this.db
      .select({
        professionalId: professionals.id,
        professionalName: professionals.name,
        clinicId: professionals.clinicId,
        clinicName: clinics.name,
        mirrorEnabled: professionals.calendarMirrorEnabled,
        active: professionals.active
      })
      .from(professionals)
      .innerJoin(clinics, eq(professionals.clinicId, clinics.id))
      .where(eq(professionals.calendarToken, token))
      .limit(1);

    if (!prof || !prof.active || !prof.mirrorEnabled) {
      return null;
    }

    const rows = await this.db
      .select({
        id: appointments.id,
        specialty: appointments.specialty,
        startsAt: appointments.startsAt,
        endsAt: appointments.endsAt,
        status: appointments.status,
        patientName: patients.fullName
      })
      .from(appointments)
      .innerJoin(patients, eq(appointments.patientId, patients.id))
      .where(
        and(
          eq(appointments.clinicId, prof.clinicId),
          eq(appointments.professionalId, prof.professionalId),
          inArray(appointments.status, ['HOLD', 'CONFIRMADO'])
        )
      );

    return {
      clinicName: prof.clinicName,
      professionalName: prof.professionalName,
      appointments: rows.map((row) => ({
        id: row.id,
        clinicId: prof.clinicId,
        professionalId: prof.professionalId,
        professionalName: prof.professionalName,
        patientDisplayName: this.abbreviateName(row.patientName),
        specialty: row.specialty,
        startsAtIso: row.startsAt.toISOString(),
        endsAtIso: row.endsAt.toISOString(),
        status: row.status
      }))
    };
  }

  private abbreviateName(fullName: string | null): string {
    if (!fullName || !fullName.trim()) {
      return 'Paciente';
    }
    const parts = fullName.trim().split(/\s+/);
    if (parts.length === 1) {
      return parts[0];
    }
    return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
  }
}
