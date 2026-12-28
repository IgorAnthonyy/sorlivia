import {
  RESCHEDULE_DRIFT_TOLERANCE_SECONDS,
  extractPgErrorCode,
  resolveStateAfterAppointmentCancellation,
  type AppointmentJobSchedulerPort
} from '@sorlivia/core';
import {
  and,
  appointments,
  auditEvents,
  clinicGoogleIntegrations,
  conversations,
  eq,
  gt,
  isNotNull,
  type SorliviaDb
} from '@sorlivia/db';
import type { GoogleCalendarApiClient } from './GoogleCalendarApiClient.js';
import type { GoogleReconcileResultDto } from './GoogleCalendarDtos.js';

export interface GoogleCalendarAuthContext {
  integrationId: string;
  calendarId: string;
  syncEnabled: boolean;
  accessToken: string;
}

export class GoogleAppointmentReconciler {
  constructor(
    private readonly db: SorliviaDb,
    private readonly apiClient: GoogleCalendarApiClient,
    private readonly jobScheduler?: AppointmentJobSchedulerPort
  ) {}

  public async reconcile(
    clinicId: string,
    auth: GoogleCalendarAuthContext
  ): Promise<GoogleReconcileResultDto> {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const driftThresholdMs = RESCHEDULE_DRIFT_TOLERANCE_SECONDS * 1000;
    const confirmedAppointments = await this.db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.clinicId, clinicId),
          eq(appointments.status, 'CONFIRMADO'),
          isNotNull(appointments.googleEventId),
          gt(appointments.endsAt, cutoff)
        )
      );

    let checked = 0;
    let cancelled = 0;
    let rescheduled = 0;

    for (const appt of confirmedAppointments) {
      const googleEventId = appt.googleEventId;
      if (!googleEventId) continue;
      checked += 1;

      let res: Response;
      try {
        res = await this.apiClient.getEvent(auth.accessToken, auth.calendarId, googleEventId);
      } catch {
        console.warn('[GoogleCalendarService] Erro de rede ao reconciliar evento no Google Agenda.');
        continue;
      }

      if (res.status === 404 || res.status === 410) {
        await this.cancelAppointmentFromGoogle(
          clinicId,
          appt.id,
          appt.patientId,
          googleEventId,
          res.status
        );
        cancelled += 1;
        continue;
      }

      if (!res.ok) {
        console.warn(
          `[GoogleCalendarService] Falha transitória ao reconciliar evento no Google Agenda (status ${res.status}).`
        );
        continue;
      }

      const eventData = (await res.json().catch(() => null)) as {
        status?: string;
        start?: { dateTime?: string };
        end?: { dateTime?: string };
      } | null;

      if (!eventData) continue;

      if (eventData.status === 'cancelled') {
        await this.cancelAppointmentFromGoogle(clinicId, appt.id, appt.patientId, googleEventId, 200);
        cancelled += 1;
        continue;
      }

      const startIso = eventData.start?.dateTime;
      const endIso = eventData.end?.dateTime;
      if (!startIso || !endIso) continue;

      const newStartMs = Date.parse(startIso);
      const newEndMs = Date.parse(endIso);
      if (Number.isNaN(newStartMs) || Number.isNaN(newEndMs) || newEndMs <= newStartMs) {
        continue;
      }

      const startDiffMs = Math.abs(newStartMs - appt.startsAt.getTime());
      const endDiffMs = Math.abs(newEndMs - appt.endsAt.getTime());

      if (startDiffMs > driftThresholdMs || endDiffMs > driftThresholdMs) {
        try {
          await this.db
            .update(appointments)
            .set({
              startsAt: new Date(newStartMs),
              endsAt: new Date(newEndMs),
              notes: 'Horário atualizado via Google Agenda',
              updatedAt: new Date()
            })
            .where(and(eq(appointments.id, appt.id), eq(appointments.clinicId, clinicId)));

          await this.db.insert(auditEvents).values({
            clinicId,
            actorType: 'SYSTEM',
            actorId: 'google-calendar-sync',
            action: 'APPOINTMENT_RESCHEDULED_FROM_GOOGLE',
            targetType: 'appointment',
            targetId: appt.id,
            metadata: {
              googleEventId,
              previousStartsAt: appt.startsAt.toISOString(),
              previousEndsAt: appt.endsAt.toISOString(),
              newStartsAt: new Date(newStartMs).toISOString(),
              newEndsAt: new Date(newEndMs).toISOString()
            }
          });
          await this.jobScheduler?.scheduleAppointmentReminders({
            clinicId,
            appointmentId: appt.id,
            startsAtIso: new Date(newStartMs).toISOString()
          });
          rescheduled += 1;
        } catch (error) {
          const pgCode = extractPgErrorCode(error);
          console.warn(
            `[GoogleCalendarService] Não foi possível reagendar agendamento via Google Agenda (${pgCode ?? 'erro'}).`
          );
        }
      }
    }

    await this.db
      .update(clinicGoogleIntegrations)
      .set({ lastSyncedAt: new Date(), updatedAt: new Date() })
      .where(eq(clinicGoogleIntegrations.id, auth.integrationId));

    return { checked, cancelled, rescheduled };
  }

  private async cancelAppointmentFromGoogle(
    clinicId: string,
    appointmentId: string,
    patientId: string,
    googleEventId: string,
    httpStatus: number
  ): Promise<void> {
    const now = new Date();
    await this.db
      .update(appointments)
      .set({
        status: 'CANCELADO',
        notes: 'Cancelado via Google Agenda',
        updatedAt: now
      })
      .where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, clinicId)));

    await this.db.insert(auditEvents).values({
      clinicId,
      actorType: 'SYSTEM',
      actorId: 'google-calendar-sync',
      action: 'APPOINTMENT_CANCELLED_FROM_GOOGLE',
      targetType: 'appointment',
      targetId: appointmentId,
      metadata: { googleEventId, httpStatus }
    });

    const remainingConfirmed = await this.db
      .select({ id: appointments.id })
      .from(appointments)
      .where(
        and(
          eq(appointments.clinicId, clinicId),
          eq(appointments.patientId, patientId),
          eq(appointments.status, 'CONFIRMADO'),
          gt(appointments.endsAt, now)
        )
      )
      .limit(1);

    const nextState = resolveStateAfterAppointmentCancellation(remainingConfirmed.length);
    if (nextState !== 'AGENDADO') {
      await this.db
        .update(conversations)
        .set({
          state: nextState,
          updatedAt: now
        })
        .where(
          and(
            eq(conversations.clinicId, clinicId),
            eq(conversations.patientId, patientId),
            eq(conversations.state, 'AGENDADO')
          )
        );
    }

    await this.jobScheduler?.cancelAppointmentReminders(appointmentId);
  }
}
