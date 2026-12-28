import { DateTime } from 'luxon';
import {
  DEFAULT_SLOT_SEARCH_LIMIT,
  DEFAULT_TIMEZONE,
  HOLD_DURATION_MINUTES,
  PgErrorCodes,
  computeAvailableSlots,
  extractPgErrorCode,
  isSlotWithinScheduleAndFree,
  matchesSpecialty,
  type AppointmentDto,
  type AppointmentJobSchedulerPort,
  type CalendarPort,
  type ExternalCalendarSyncPort,
  type HoldRequestDto,
  type HoldResultDto,
  type TimeSlotDto
} from '@sorlivia/core';
import {
  and,
  appointments,
  availabilityRules,
  clinics,
  eq,
  gt,
  inArray,
  lt,
  patients,
  professionals,
  scheduleBlocks,
  type SorliviaDb
} from '@sorlivia/db';
import { SlotConflictError } from '../Errors/SlotConflictError.js';

export { matchesSpecialty } from '@sorlivia/core';

const INVALID_SLOT_MESSAGE =
  'Horário fora do expediente do profissional ou bloqueado. Copie exatamente startsAtIso e endsAtIso retornados por list_available_slots sem alterar o fuso horário.';

export class InternalCalendarAdapter implements CalendarPort {
  constructor(
    private readonly db: SorliviaDb,
    private readonly externalCalendar?: ExternalCalendarSyncPort,
    private readonly jobScheduler?: AppointmentJobSchedulerPort
  ) {}

  public async listAvailableSlots(params: {
    clinicId: string;
    specialty?: string;
    professionalId?: string;
    fromIso: string;
    toIso: string;
    timezone: string;
    limit?: number;
  }): Promise<TimeSlotDto[]> {
    const fromUtc = DateTime.fromISO(params.fromIso, { zone: 'utc' });
    const toUtc = DateTime.fromISO(params.toIso, { zone: 'utc' });
    const nowUtc = DateTime.utc();

    const profConditions = [
      eq(professionals.clinicId, params.clinicId),
      eq(professionals.active, true)
    ];
    if (params.professionalId) {
      profConditions.push(eq(professionals.id, params.professionalId));
    }

    const activeProfessionals = await this.db
      .select()
      .from(professionals)
      .where(and(...profConditions));

    const matchingProfessionals = params.specialty
      ? activeProfessionals.filter((p) =>
          p.specialties.some((s) => matchesSpecialty(s, params.specialty!))
        )
      : activeProfessionals;

    const candidateProfessionals =
      matchingProfessionals.length > 0 ? matchingProfessionals : activeProfessionals;

    if (candidateProfessionals.length === 0) {
      return [];
    }

    const profIds = candidateProfessionals.map((p) => p.id);

    const [rules, blocks, existingAppointments, externalBusyIntervals] = await Promise.all([
      this.db
        .select()
        .from(availabilityRules)
        .where(
          and(
            eq(availabilityRules.clinicId, params.clinicId),
            eq(availabilityRules.active, true),
            inArray(availabilityRules.professionalId, profIds)
          )
        ),
      this.db
        .select()
        .from(scheduleBlocks)
        .where(
          and(
            eq(scheduleBlocks.clinicId, params.clinicId),
            inArray(scheduleBlocks.professionalId, profIds),
            lt(scheduleBlocks.startsAt, toUtc.toJSDate()),
            gt(scheduleBlocks.endsAt, fromUtc.toJSDate())
          )
        ),
      this.db
        .select()
        .from(appointments)
        .where(
          and(
            eq(appointments.clinicId, params.clinicId),
            inArray(appointments.professionalId, profIds),
            inArray(appointments.status, ['HOLD', 'CONFIRMADO']),
            lt(appointments.startsAt, toUtc.toJSDate()),
            gt(appointments.endsAt, fromUtc.toJSDate())
          )
        ),
      this.externalCalendar
        ? this.externalCalendar
            .listBusyIntervals(params.clinicId, fromUtc.toISO()!, toUtc.toISO()!)
            .catch(() => [])
        : Promise.resolve([])
    ]);

    const activeBusyAppointments = existingAppointments
      .filter((appt) => {
        if (appt.status === 'CONFIRMADO') {
          return true;
        }
        return appt.holdExpiresAt ? appt.holdExpiresAt.getTime() > nowUtc.toMillis() : true;
      })
      .map((appt) => ({
        professionalId: appt.professionalId,
        startsAtMs: appt.startsAt.getTime(),
        endsAtMs: appt.endsAt.getTime()
      }));

    return computeAvailableSlots({
      professionals: candidateProfessionals.map((p) => ({
        id: p.id,
        name: p.name,
        defaultEvaluationMinutes: p.defaultEvaluationMinutes
      })),
      rules: rules.map((r) => ({
        professionalId: r.professionalId,
        dayOfWeek: r.dayOfWeek,
        startTimeLocal: r.startTimeLocal,
        endTimeLocal: r.endTimeLocal
      })),
      blocks: blocks.map((b) => ({
        professionalId: b.professionalId,
        startsAtMs: b.startsAt.getTime(),
        endsAtMs: b.endsAt.getTime()
      })),
      busyAppointments: activeBusyAppointments,
      externalBusyIntervals,
      fromIso: params.fromIso,
      toIso: params.toIso,
      timezone: params.timezone,
      specialty: params.specialty,
      limit: params.limit ?? DEFAULT_SLOT_SEARCH_LIMIT,
      nowUtc
    });
  }

  public async createHold(request: HoldRequestDto): Promise<HoldResultDto> {
    const holdMinutes = request.holdMinutes ?? HOLD_DURATION_MINUTES;
    const startsAt = new Date(request.startsAtIso);
    const endsAt = new Date(request.endsAtIso);

    if (
      Number.isNaN(startsAt.getTime()) ||
      Number.isNaN(endsAt.getTime()) ||
      endsAt <= startsAt ||
      startsAt.getTime() <= Date.now()
    ) {
      throw new SlotConflictError(INVALID_SLOT_MESSAGE);
    }

    const [[clinic], rules, blocks, externalBusyIntervals] = await Promise.all([
      this.db
        .select({ timezone: clinics.timezone })
        .from(clinics)
        .where(eq(clinics.id, request.clinicId))
        .limit(1),
      this.db
        .select()
        .from(availabilityRules)
        .where(
          and(
            eq(availabilityRules.clinicId, request.clinicId),
            eq(availabilityRules.professionalId, request.professionalId),
            eq(availabilityRules.active, true)
          )
        ),
      this.db
        .select()
        .from(scheduleBlocks)
        .where(
          and(
            eq(scheduleBlocks.clinicId, request.clinicId),
            eq(scheduleBlocks.professionalId, request.professionalId),
            lt(scheduleBlocks.startsAt, endsAt),
            gt(scheduleBlocks.endsAt, startsAt)
          )
        ),
      this.externalCalendar
        ? this.externalCalendar
            .listBusyIntervals(request.clinicId, startsAt.toISOString(), endsAt.toISOString())
            .catch(() => [])
        : Promise.resolve([])
    ]);

    const timezone = clinic?.timezone ?? DEFAULT_TIMEZONE;
    const valid = isSlotWithinScheduleAndFree({
      startsAt,
      endsAt,
      timezone,
      rules: rules.map((r) => ({
        dayOfWeek: r.dayOfWeek,
        startTimeLocal: r.startTimeLocal,
        endTimeLocal: r.endTimeLocal
      })),
      blocks: blocks.map((b) => ({
        startsAtMs: b.startsAt.getTime(),
        endsAtMs: b.endsAt.getTime()
      })),
      externalBusyIntervals
    });

    if (!valid) {
      throw new SlotConflictError(INVALID_SLOT_MESSAGE);
    }

    const holdExpiresAt = DateTime.utc().plus({ minutes: holdMinutes }).toJSDate();

    await this.db
      .update(appointments)
      .set({
        status: 'CANCELADO',
        notes: 'Hold de 15 min expirado automaticamente',
        updatedAt: new Date()
      })
      .where(
        and(
          eq(appointments.clinicId, request.clinicId),
          eq(appointments.professionalId, request.professionalId),
          eq(appointments.status, 'HOLD'),
          lt(appointments.holdExpiresAt, new Date())
        )
      );

    try {
      const [created] = await this.db
        .insert(appointments)
        .values({
          clinicId: request.clinicId,
          professionalId: request.professionalId,
          patientId: request.patientId,
          specialty: request.specialty,
          startsAt,
          endsAt,
          status: 'HOLD',
          holdExpiresAt
        })
        .returning();

      await this.jobScheduler?.scheduleHoldExpiration({
        clinicId: request.clinicId,
        appointmentId: created.id,
        delayMs: holdMinutes * 60 * 1000
      });

      return {
        appointmentId: created.id,
        status: created.status,
        holdExpiresAtIso: (created.holdExpiresAt ?? holdExpiresAt).toISOString()
      };
    } catch (error) {
      if (this.isExclusionConstraintError(error)) {
        throw new SlotConflictError();
      }
      throw error;
    }
  }

  public async confirmHold(params: {
    clinicId: string;
    appointmentId: string;
    patientId?: string;
  }): Promise<AppointmentDto> {
    const now = new Date();
    const conditions = [
      eq(appointments.id, params.appointmentId),
      eq(appointments.clinicId, params.clinicId),
      eq(appointments.status, 'HOLD'),
      gt(appointments.holdExpiresAt, now)
    ];

    if (params.patientId) {
      conditions.push(eq(appointments.patientId, params.patientId));
    }

    const updated = await this.db
      .update(appointments)
      .set({
        status: 'CONFIRMADO',
        holdExpiresAt: null,
        updatedAt: now
      })
      .where(and(...conditions))
      .returning();

    if (updated.length === 0) {
      throw new SlotConflictError('Pré-reserva expirada ou já alterada.');
    }

    const dto = await this.toAppointmentDto(updated[0]);

    if (this.externalCalendar) {
      const googleEventId = await this.externalCalendar.createEventForAppointment({
        clinicId: dto.clinicId,
        specialty: dto.specialty,
        patientDisplayName: dto.patientDisplayName,
        professionalName: dto.professionalName,
        startsAtIso: dto.startsAtIso,
        endsAtIso: dto.endsAtIso
      });
      if (googleEventId) {
        await this.db
          .update(appointments)
          .set({ googleEventId, updatedAt: new Date() })
          .where(eq(appointments.id, dto.id));
      }
    }

    await this.jobScheduler?.cancelHoldExpiration(dto.id);
    await this.jobScheduler?.scheduleAppointmentReminders({
      clinicId: dto.clinicId,
      appointmentId: dto.id,
      startsAtIso: dto.startsAtIso
    });

    return dto;
  }

  public async rescheduleAppointment(params: {
    clinicId: string;
    appointmentId: string;
    newStartsAtIso: string;
    newEndsAtIso: string;
  }): Promise<AppointmentDto> {
    try {
      const updated = await this.db
        .update(appointments)
        .set({
          startsAt: new Date(params.newStartsAtIso),
          endsAt: new Date(params.newEndsAtIso),
          status: 'CONFIRMADO',
          holdExpiresAt: null,
          updatedAt: new Date()
        })
        .where(
          and(
            eq(appointments.id, params.appointmentId),
            eq(appointments.clinicId, params.clinicId)
          )
        )
        .returning();

      if (updated.length === 0) {
        throw new SlotConflictError('Agendamento não encontrado para reagendamento.');
      }

      const dto = await this.toAppointmentDto(updated[0]);

      if (this.externalCalendar) {
        const existingGoogleEventId = updated[0].googleEventId;
        let synced = false;

        if (existingGoogleEventId) {
          synced = await this.externalCalendar.updateEventForAppointment({
            clinicId: dto.clinicId,
            googleEventId: existingGoogleEventId,
            specialty: dto.specialty,
            patientDisplayName: dto.patientDisplayName,
            professionalName: dto.professionalName,
            startsAtIso: dto.startsAtIso,
            endsAtIso: dto.endsAtIso
          });
        }

        if (!synced) {
          const createdGoogleEventId = await this.externalCalendar.createEventForAppointment({
            clinicId: dto.clinicId,
            specialty: dto.specialty,
            patientDisplayName: dto.patientDisplayName,
            professionalName: dto.professionalName,
            startsAtIso: dto.startsAtIso,
            endsAtIso: dto.endsAtIso
          });
          if (createdGoogleEventId) {
            await this.db
              .update(appointments)
              .set({ googleEventId: createdGoogleEventId, updatedAt: new Date() })
              .where(eq(appointments.id, dto.id));
          }
        }
      }

      await this.jobScheduler?.scheduleAppointmentReminders({
        clinicId: dto.clinicId,
        appointmentId: dto.id,
        startsAtIso: dto.startsAtIso
      });

      return dto;
    } catch (error) {
      if (this.isExclusionConstraintError(error)) {
        throw new SlotConflictError('Novo horário já ocupado para este profissional.');
      }
      throw error;
    }
  }

  public async cancelAppointment(params: {
    clinicId: string;
    appointmentId: string;
    patientId?: string;
    reason?: string;
  }): Promise<void> {
    const conditions = [
      eq(appointments.id, params.appointmentId),
      eq(appointments.clinicId, params.clinicId)
    ];

    if (params.patientId) {
      conditions.push(eq(appointments.patientId, params.patientId));
    }

    const updated = await this.db
      .update(appointments)
      .set({
        status: 'CANCELADO',
        notes: params.reason ?? 'Cancelado pelo paciente',
        updatedAt: new Date()
      })
      .where(and(...conditions))
      .returning({ googleEventId: appointments.googleEventId });

    if (params.patientId && updated.length === 0) {
      throw new Error('Agendamento não encontrado para este paciente.');
    }

    const googleEventId = updated[0]?.googleEventId;
    if (googleEventId && this.externalCalendar) {
      await this.externalCalendar.deleteEventForAppointment(params.clinicId, googleEventId);
    }

    await this.jobScheduler?.cancelHoldExpiration(params.appointmentId);
    await this.jobScheduler?.cancelAppointmentReminders(params.appointmentId);
  }

  private async toAppointmentDto(
    row: typeof appointments.$inferSelect
  ): Promise<AppointmentDto> {
    const [prof] = await this.db
      .select({ name: professionals.name })
      .from(professionals)
      .where(eq(professionals.id, row.professionalId))
      .limit(1);

    const [pat] = await this.db
      .select({ fullName: patients.fullName })
      .from(patients)
      .where(eq(patients.id, row.patientId))
      .limit(1);

    return {
      id: row.id,
      clinicId: row.clinicId,
      professionalId: row.professionalId,
      professionalName: prof?.name ?? 'Profissional',
      patientDisplayName: pat?.fullName ?? 'Paciente',
      specialty: row.specialty,
      startsAtIso: row.startsAt.toISOString(),
      endsAtIso: row.endsAt.toISOString(),
      status: row.status
    };
  }

  private isExclusionConstraintError(error: unknown): boolean {
    const err = error as { constraint_name?: string };
    return (
      extractPgErrorCode(error) === PgErrorCodes.EXCLUSION_VIOLATION ||
      err?.constraint_name === 'appointments_no_overlap_active'
    );
  }
}
