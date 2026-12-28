import type { GoogleCalendarService } from '@sorlivia/adapters';
import { clinicGoogleIntegrations, eq, type SorliviaDb } from '@sorlivia/db';
import type { Job } from 'bullmq';

export interface GoogleCalendarSyncResult {
  clinicsProcessed: number;
  checked: number;
  cancelled: number;
  rescheduled: number;
  failedClinics: number;
}

export class GoogleCalendarSyncProcessor {
  constructor(
    private readonly db: SorliviaDb | null = null,
    private readonly googleCalendar: Pick<
      GoogleCalendarService,
      'reconcileAppointmentsFromGoogle'
    > | null = null
  ) {}

  public async handle(_job?: Job): Promise<GoogleCalendarSyncResult> {
    if (!this.db || !this.googleCalendar) {
      return {
        clinicsProcessed: 0,
        checked: 0,
        cancelled: 0,
        rescheduled: 0,
        failedClinics: 0
      };
    }

    const integrations = await this.db
      .select({ clinicId: clinicGoogleIntegrations.clinicId })
      .from(clinicGoogleIntegrations)
      .where(eq(clinicGoogleIntegrations.syncEnabled, true));

    let clinicsProcessed = 0;
    let checked = 0;
    let cancelled = 0;
    let rescheduled = 0;
    let failedClinics = 0;

    for (const integration of integrations) {
      try {
        const result = await this.googleCalendar.reconcileAppointmentsFromGoogle(
          integration.clinicId
        );
        clinicsProcessed += 1;
        checked += result.checked;
        cancelled += result.cancelled;
        rescheduled += result.rescheduled;
      } catch {
        failedClinics += 1;
        console.warn('[GoogleCalendarSync] Falha isolada ao reconciliar clínica com o Google Agenda.');
      }
    }

    if (cancelled > 0 || rescheduled > 0) {
      console.log(
        `[GoogleCalendarSync] Reconciliação concluída: ${cancelled} cancelado(s), ${rescheduled} reagendado(s) em ${clinicsProcessed} clínica(s).`
      );
    }

    return {
      clinicsProcessed,
      checked,
      cancelled,
      rescheduled,
      failedClinics
    };
  }
}
