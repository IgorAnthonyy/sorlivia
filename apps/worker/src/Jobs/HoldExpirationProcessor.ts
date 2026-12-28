import type { Job } from 'bullmq';
import { and, appointments, eq, lt, type SorliviaDb } from '@sorlivia/db';

export interface HoldExpirationJobData {
  clinicId: string;
  appointmentId: string;
}

export class HoldExpirationProcessor {
  constructor(private readonly db: SorliviaDb | null = null) {}

  public async handle(job: Job<HoldExpirationJobData>): Promise<void> {
    const { clinicId, appointmentId } = job.data;

    if (!this.db) {
      console.log(
        `[HoldExpiration] Banco não configurado; ignorando appointment=${appointmentId} clinic=${clinicId}`
      );
      return;
    }

    const updated = await this.db
      .update(appointments)
      .set({
        status: 'CANCELADO',
        notes: 'Pré-reserva (HOLD 15 min) expirada automaticamente',
        updatedAt: new Date()
      })
      .where(
        and(
          eq(appointments.id, appointmentId),
          eq(appointments.clinicId, clinicId),
          eq(appointments.status, 'HOLD'),
          lt(appointments.holdExpiresAt, new Date())
        )
      )
      .returning({ id: appointments.id });

    console.log(
      `[HoldExpiration] appointment=${appointmentId} clinic=${clinicId} expirado=${updated.length > 0}`
    );
  }
}
