import { DateTime } from 'luxon';
import type {
  AppointmentDto,
  AppointmentJobSchedulerPort,
  CalendarPort,
  HoldRequestDto,
  HoldResultDto,
  TimeSlotDto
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
import type { GoogleCalendarService } from './GoogleCalendarService.js';

const SPECIALTY_STOPWORDS = new Set([
  'a',
  'as',
  'avaliacao',
  'clinica',
  'clinico',
  'com',
  'consulta',
  'da',
  'das',
  'de',
  'dental',
  'dentaria',
  'dentarias',
  'dentario',
  'dentarios',
  'do',
  'dos',
  'e',
  'em',
  'geral',
  'o',
  'odontologica',
  'odontologico',
  'os',
  'para',
  'por',
  'procedimento',
  'tratamento'
]);

function normalizeSpecialtyText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractSignificantTokens(normalized: string): string[] {
  if (!normalized) return [];
  return normalized
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !SPECIALTY_STOPWORDS.has(token));
}

function buildTokenForms(token: string): string[] {
  const forms = new Set<string>([token]);
  if (token.length >= 4 && token.endsWith('s')) {
    forms.add(token.slice(0, -1));
  }
  if (token.length >= 5 && token.endsWith('es')) {
    forms.add(token.slice(0, -2));
  }
  if (token.length >= 6 && token.endsWith('oes')) {
    forms.add(`${token.slice(0, -3)}ao`);
  }
  return Array.from(forms);
}

function tokensMatch(tokenA: string, tokenB: string): boolean {
  const formsA = buildTokenForms(tokenA);
  const formsB = buildTokenForms(tokenB);
  for (const a of formsA) {
    for (const b of formsB) {
      if (a === b) return true;
      if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) {
        return true;
      }
    }
  }
  return false;
}

export function matchesSpecialty(professionalSpecialty: string, requestedSpecialty: string): boolean {
  const normProf = normalizeSpecialtyText(professionalSpecialty);
  const normReq = normalizeSpecialtyText(requestedSpecialty);
  if (!normProf || !normReq) return false;
  if (normProf === normReq) return true;

  const reqTokens = extractSignificantTokens(normReq);
  const profTokens = extractSignificantTokens(normProf);

  if (reqTokens.length > 0 && profTokens.length > 0) {
    return reqTokens.some((rt) => profTokens.some((pt) => tokensMatch(rt, pt)));
  }

  if (reqTokens.length === 0) {
    return normProf.includes(normReq) || normReq.includes(normProf);
  }

  return false;
}

function selectBalancedSlots(
  candidates: TimeSlotDto[],
  limit: number,
  timezone: string
): TimeSlotDto[] {
  if (candidates.length <= limit) {
    return candidates;
  }

  const buckets = new Map<string, TimeSlotDto[]>();
  for (const slot of candidates) {
    const dayKey = DateTime.fromISO(slot.startsAtIso, { zone: 'utc' })
      .setZone(timezone)
      .toFormat('yyyy-MM-dd');
    const bucketKey = `${dayKey}|${slot.periodLabel}|${slot.professionalId}`;
    const list = buckets.get(bucketKey);
    if (list) {
      list.push(slot);
    } else {
      buckets.set(bucketKey, [slot]);
    }
  }

  const bucketLists = Array.from(buckets.values());
  const selected: TimeSlotDto[] = [];
  let round = 0;

  while (selected.length < limit) {
    let addedInRound = false;
    for (const list of bucketLists) {
      if (round < list.length) {
        selected.push(list[round]);
        addedInRound = true;
        if (selected.length >= limit) break;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  return selected.sort((a, b) => Date.parse(a.startsAtIso) - Date.parse(b.startsAtIso));
}

export class InternalCalendarAdapter implements CalendarPort {
  constructor(
    private readonly db: SorliviaDb,
    private readonly googleCalendar?: GoogleCalendarService,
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
    const limit = params.limit ?? 12;
    const maxCandidates = Math.max(limit * 8, 80);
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

    const [rules, blocks, existingAppointments, googleBusyIntervals] = await Promise.all([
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
      this.googleCalendar
        ? this.googleCalendar
            .listBusyIntervals(params.clinicId, fromUtc.toISO()!, toUtc.toISO()!)
            .catch(() => [])
        : Promise.resolve([])
    ]);

    const activeBusyAppointments = existingAppointments.filter((appt) => {
      if (appt.status === 'CONFIRMADO') {
        return true;
      }
      return appt.holdExpiresAt ? appt.holdExpiresAt.getTime() > nowUtc.toMillis() : true;
    });

    const slots: TimeSlotDto[] = [];
    const startDayLocal = fromUtc.setZone(params.timezone).startOf('day');
    const endDayLocal = toUtc.setZone(params.timezone).endOf('day');

    for (
      let cursorDay = startDayLocal;
      cursorDay <= endDayLocal && slots.length < maxCandidates;
      cursorDay = cursorDay.plus({ days: 1 })
    ) {
      const schemaDow = cursorDay.weekday === 7 ? 0 : cursorDay.weekday;

      for (const prof of candidateProfessionals) {
        if (slots.length >= maxCandidates) break;

        const profRules = rules.filter(
          (r) => r.professionalId === prof.id && r.dayOfWeek === schemaDow
        );

        for (const rule of profRules) {
          if (slots.length >= maxCandidates) break;

          const [startH, startM] = rule.startTimeLocal.split(':').map(Number);
          const [endH, endM] = rule.endTimeLocal.split(':').map(Number);

          let slotStartLocal = cursorDay.set({ hour: startH, minute: startM, second: 0, millisecond: 0 });
          const ruleEndLocal = cursorDay.set({ hour: endH, minute: endM, second: 0, millisecond: 0 });

          while (
            slotStartLocal.plus({ minutes: prof.defaultEvaluationMinutes }) <= ruleEndLocal &&
            slots.length < maxCandidates
          ) {
            const slotEndLocal = slotStartLocal.plus({ minutes: prof.defaultEvaluationMinutes });
            const slotStartUtc = slotStartLocal.toUTC();
            const slotEndUtc = slotEndLocal.toUTC();

            const isFuture = slotStartUtc >= fromUtc && slotStartUtc > nowUtc.plus({ minutes: 15 });

            const overlapsBlock = blocks.some(
              (b) =>
                b.professionalId === prof.id &&
                b.startsAt.getTime() < slotEndUtc.toMillis() &&
                b.endsAt.getTime() > slotStartUtc.toMillis()
            );

            const overlapsAppt = activeBusyAppointments.some(
              (a) =>
                a.professionalId === prof.id &&
                a.startsAt.getTime() < slotEndUtc.toMillis() &&
                a.endsAt.getTime() > slotStartUtc.toMillis()
            );

            const overlapsGoogle = googleBusyIntervals.some(
              (g) => g.startsAtMs < slotEndUtc.toMillis() && g.endsAtMs > slotStartUtc.toMillis()
            );

            if (isFuture && !overlapsBlock && !overlapsAppt && !overlapsGoogle) {
              const hour = slotStartLocal.hour;
              const periodLabel = hour < 12 ? 'manha' : hour < 18 ? 'tarde' : 'noite';

              slots.push({
                professionalId: prof.id,
                professionalName: prof.name,
                specialty: params.specialty?.trim() || 'Avaliação Geral',
                startsAtIso: slotStartUtc.toISO()!,
                endsAtIso: slotEndUtc.toISO()!,
                periodLabel
              });
            }

            slotStartLocal = slotEndLocal;
          }
        }
      }
    }

    return selectBalancedSlots(slots, limit, params.timezone);
  }

  public async createHold(request: HoldRequestDto): Promise<HoldResultDto> {
    const holdMinutes = request.holdMinutes ?? 15;
    const startsAt = new Date(request.startsAtIso);
    const endsAt = new Date(request.endsAtIso);

    if (
      Number.isNaN(startsAt.getTime()) ||
      Number.isNaN(endsAt.getTime()) ||
      endsAt <= startsAt ||
      startsAt.getTime() <= Date.now()
    ) {
      throw new SlotConflictError(
        'Horário fora do expediente do profissional ou bloqueado. Copie exatamente startsAtIso e endsAtIso retornados por list_available_slots sem alterar o fuso horário.'
      );
    }

    const [[clinic], rules, blocks, googleBusyIntervals] = await Promise.all([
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
      this.googleCalendar
        ? this.googleCalendar
            .listBusyIntervals(request.clinicId, startsAt.toISOString(), endsAt.toISOString())
            .catch(() => [])
        : Promise.resolve([])
    ]);

    const timezone = clinic?.timezone ?? 'America/Sao_Paulo';
    const startLocal = DateTime.fromJSDate(startsAt, { zone: 'utc' }).setZone(timezone);
    const endLocal = DateTime.fromJSDate(endsAt, { zone: 'utc' }).setZone(timezone);
    const sameLocalDay = startLocal.hasSame(endLocal, 'day');
    const schemaDow = startLocal.weekday === 7 ? 0 : startLocal.weekday;
    const startMinutes = startLocal.hour * 60 + startLocal.minute;
    const endMinutes = endLocal.hour * 60 + endLocal.minute;

    const withinAvailability =
      sameLocalDay &&
      rules.some((rule) => {
        if (rule.dayOfWeek !== schemaDow) return false;
        const [ruleStartH, ruleStartM] = rule.startTimeLocal.split(':').map(Number);
        const [ruleEndH, ruleEndM] = rule.endTimeLocal.split(':').map(Number);
        const ruleStartMinutes = ruleStartH * 60 + ruleStartM;
        const ruleEndMinutes = ruleEndH * 60 + ruleEndM;
        return startMinutes >= ruleStartMinutes && endMinutes <= ruleEndMinutes;
      });

    const overlapsBlock = blocks.some(
      (b) => b.startsAt.getTime() < endsAt.getTime() && b.endsAt.getTime() > startsAt.getTime()
    );

    const overlapsGoogle = googleBusyIntervals.some(
      (g) => g.startsAtMs < endsAt.getTime() && g.endsAtMs > startsAt.getTime()
    );

    if (!withinAvailability || overlapsBlock || overlapsGoogle) {
      throw new SlotConflictError(
        'Horário fora do expediente do profissional ou bloqueado. Copie exatamente startsAtIso e endsAtIso retornados por list_available_slots sem alterar o fuso horário.'
      );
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

    if (this.googleCalendar) {
      const googleEventId = await this.googleCalendar.createEventForAppointment({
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

      if (this.googleCalendar) {
        const existingGoogleEventId = updated[0].googleEventId;
        let synced = false;

        if (existingGoogleEventId) {
          synced = await this.googleCalendar.updateEventForAppointment({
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
          const createdGoogleEventId = await this.googleCalendar.createEventForAppointment({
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
    if (googleEventId && this.googleCalendar) {
      await this.googleCalendar.deleteEventForAppointment(params.clinicId, googleEventId);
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
    const err = error as { code?: string; cause?: { code?: string }; constraint_name?: string };
    const pgCode = err?.code ?? err?.cause?.code;
    return pgCode === '23P01' || err?.constraint_name === 'appointments_no_overlap_active';
  }
}
