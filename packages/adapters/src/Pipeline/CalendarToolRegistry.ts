import { DateTime } from 'luxon';
import {
  DAY_SLOT_SEARCH_LIMIT,
  DEFAULT_SLOT_SEARCH_LIMIT,
  HOLD_DURATION_MINUTES,
  resolveFutureLocalDate,
  resolveFutureLocalInterval,
  type CalendarPort
} from '@sorlivia/core';
import {
  and,
  appointments,
  desc,
  eq,
  gt,
  patients,
  professionals,
  type SorliviaDb
} from '@sorlivia/db';
import { SlotConflictError } from '../Errors/SlotConflictError.js';

export interface CalendarToolContext {
  clinicId: string;
  patientId: string;
  timezone: string;
  professionalsList: Array<typeof professionals.$inferSelect>;
  onAppointmentCancelled?: () => void;
}

export type CalendarToolHandler = (
  args: Record<string, unknown>,
  ctx: CalendarToolContext
) => Promise<string>;

export class CalendarToolRegistry {
  private readonly handlers: Map<string, CalendarToolHandler>;

  constructor(
    private readonly db: SorliviaDb,
    private readonly calendar: CalendarPort,
    private readonly nowProvider: () => DateTime = () => DateTime.utc()
  ) {
    this.handlers = new Map<string, CalendarToolHandler>([
      ['list_available_slots', (args, ctx) => this.handleListAvailableSlots(args, ctx)],
      ['create_hold', (args, ctx) => this.handleCreateHold(args, ctx)],
      ['confirm_hold', (args, ctx) => this.handleConfirmHold(args, ctx)],
      ['cancel_appointment', (args, ctx) => this.handleCancelAppointment(args, ctx)],
      ['request_human_handoff', async () => JSON.stringify({ ok: true, handoffQueued: true })]
    ]);
  }

  public register(toolName: string, handler: CalendarToolHandler): void {
    this.handlers.set(toolName, handler);
  }

  public async execute(
    toolName: string,
    args: Record<string, unknown>,
    ctx: CalendarToolContext
  ): Promise<string> {
    const handler = this.handlers.get(toolName);
    if (!handler) {
      return JSON.stringify({ ok: false, error: `Ferramenta desconhecida: ${toolName}` });
    }

    try {
      return await handler(args, ctx);
    } catch (error) {
      if (error instanceof SlotConflictError) {
        return JSON.stringify({
          ok: false,
          conflict: true,
          message:
            error.message ||
            'Esse horário acabou de ser ocupado ou a pré-reserva expirou. Consulte list_available_slots novamente e ofereça novas opções ao paciente.'
        });
      }
      return JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : 'Erro interno ao consultar agenda.'
      });
    }
  }

  private async handleListAvailableSlots(
    args: Record<string, unknown>,
    ctx: CalendarToolContext
  ): Promise<string> {
    const daysAhead = Number(args.daysAhead ?? 7);
    const profName =
      typeof args.professionalName === 'string' ? args.professionalName.toLowerCase() : undefined;
    const matchedProf = profName
      ? ctx.professionalsList.find((p) => p.name.toLowerCase().includes(profName))
      : undefined;

    const nowUtc = this.nowProvider();
    const nowLocal = nowUtc.setZone(ctx.timezone);
    const rawDate = typeof args.date === 'string' ? args.date.trim() : '';
    const parsedTargetDay = rawDate ? resolveFutureLocalDate(rawDate, nowLocal) : null;

    let fromIso = nowUtc.toISO()!;
    let toIso = nowUtc.plus({ days: Math.min(Math.max(daysAhead, 1), 21) }).toISO()!;
    let limit = DEFAULT_SLOT_SEARCH_LIMIT;
    let queriedDate: string | undefined;

    if (parsedTargetDay && parsedTargetDay.isValid) {
      const dayStartUtc = parsedTargetDay.startOf('day').toUTC();
      const dayEndUtc = parsedTargetDay.endOf('day').toUTC();
      fromIso = (dayStartUtc > nowUtc ? dayStartUtc : nowUtc).toISO()!;
      toIso = dayEndUtc.toISO()!;
      limit = DAY_SLOT_SEARCH_LIMIT;
      queriedDate = parsedTargetDay.toFormat('yyyy-MM-dd');
    }

    const slots = await this.calendar.listAvailableSlots({
      clinicId: ctx.clinicId,
      specialty: typeof args.specialty === 'string' ? args.specialty : undefined,
      professionalId: matchedProf?.id,
      fromIso,
      toIso,
      timezone: ctx.timezone,
      limit
    });

    return JSON.stringify({
      timezone: ctx.timezone,
      ...(queriedDate ? { queriedDate } : {}),
      slots: slots.map((s) => {
        const startLocal = DateTime.fromISO(s.startsAtIso, { zone: 'utc' }).setZone(ctx.timezone);
        const endLocal = DateTime.fromISO(s.endsAtIso, { zone: 'utc' }).setZone(ctx.timezone);
        const labelFormat =
          startLocal.year !== nowLocal.year ? "ccc dd/MM/yyyy 'às' HH:mm" : "ccc dd/MM 'às' HH:mm";
        return {
          ...s,
          startsAtIso: startLocal.toISO() ?? s.startsAtIso,
          endsAtIso: endLocal.toISO() ?? s.endsAtIso,
          localLabel: startLocal.setLocale('pt-BR').toFormat(labelFormat)
        };
      })
    });
  }

  private async handleCreateHold(
    args: Record<string, unknown>,
    ctx: CalendarToolContext
  ): Promise<string> {
    const professionalId = String(args.professionalId);
    const nowLocal = this.nowProvider().setZone(ctx.timezone);
    const { startsAtIso, endsAtIso } = resolveFutureLocalInterval(
      String(args.startsAtIso),
      String(args.endsAtIso),
      ctx.timezone,
      nowLocal
    );
    const specialty =
      typeof args.specialty === 'string' && args.specialty.trim().length > 0
        ? args.specialty.trim()
        : 'Avaliação Geral';
    const requestedStartsAtMs = new Date(startsAtIso).getTime();

    const activeHolds = await this.findActivePatientHolds(ctx.clinicId, ctx.patientId);

    const existingSameSlot = activeHolds.find(
      (h) =>
        h.professionalId === professionalId &&
        !Number.isNaN(requestedStartsAtMs) &&
        h.startsAt.getTime() === requestedStartsAtMs
    );
    if (existingSameSlot) {
      const formatted = this.formatSlotInClinicTimezone(
        existingSameSlot.startsAt.toISOString(),
        existingSameSlot.endsAt.toISOString(),
        ctx.timezone
      );
      return JSON.stringify({
        ok: true,
        idempotent: true,
        hold: {
          appointmentId: existingSameSlot.id,
          status: existingSameSlot.status,
          holdExpiresAtIso: (existingSameSlot.holdExpiresAt ?? new Date()).toISOString(),
          startsAtIso: formatted.startsAtIso,
          endsAtIso: formatted.endsAtIso,
          localDateTime: formatted.localDateTime
        }
      });
    }

    for (const previousHold of activeHolds) {
      await this.calendar.cancelAppointment({
        clinicId: ctx.clinicId,
        appointmentId: previousHold.id,
        patientId: ctx.patientId,
        reason: 'Substituído por nova pré-reserva do mesmo paciente'
      });
    }

    const hold = await this.calendar.createHold({
      clinicId: ctx.clinicId,
      professionalId,
      patientId: ctx.patientId,
      specialty,
      startsAtIso,
      endsAtIso,
      holdMinutes: HOLD_DURATION_MINUTES
    });
    const formatted = this.formatSlotInClinicTimezone(startsAtIso, endsAtIso, ctx.timezone);
    return JSON.stringify({
      ok: true,
      hold: {
        ...hold,
        startsAtIso: formatted.startsAtIso,
        endsAtIso: formatted.endsAtIso,
        localDateTime: formatted.localDateTime
      }
    });
  }

  private async handleConfirmHold(
    args: Record<string, unknown>,
    ctx: CalendarToolContext
  ): Promise<string> {
    const fullName = typeof args.patientFullName === 'string' ? args.patientFullName.trim() : '';
    if (fullName) {
      await this.db
        .update(patients)
        .set({ fullName, updatedAt: new Date() })
        .where(eq(patients.id, ctx.patientId));
    }

    const activeHolds = await this.findActivePatientHolds(ctx.clinicId, ctx.patientId);
    const requestedId = typeof args.appointmentId === 'string' ? args.appointmentId.trim() : '';
    const matchedHold = requestedId ? activeHolds.find((h) => h.id === requestedId) : undefined;
    const resolvedAppointmentId = matchedHold?.id ?? activeHolds[0]?.id ?? requestedId;

    if (!resolvedAppointmentId) {
      return JSON.stringify({
        ok: false,
        conflict: true,
        message:
          'Nenhuma pré-reserva ativa encontrada para confirmar. Consulte list_available_slots novamente.'
      });
    }

    const confirmed = await this.calendar.confirmHold({
      clinicId: ctx.clinicId,
      appointmentId: resolvedAppointmentId,
      patientId: ctx.patientId
    });
    const formatted = this.formatSlotInClinicTimezone(
      confirmed.startsAtIso,
      confirmed.endsAtIso,
      ctx.timezone
    );
    return JSON.stringify({
      ok: true,
      appointment: {
        ...confirmed,
        startsAtIso: formatted.startsAtIso,
        endsAtIso: formatted.endsAtIso,
        localDateTime: formatted.localDateTime
      }
    });
  }

  private async handleCancelAppointment(
    args: Record<string, unknown>,
    ctx: CalendarToolContext
  ): Promise<string> {
    const appointmentId = typeof args.appointmentId === 'string' ? args.appointmentId.trim() : '';
    if (!appointmentId) {
      return JSON.stringify({
        ok: false,
        error: 'Identificador do agendamento é obrigatório para cancelar.'
      });
    }

    await this.calendar.cancelAppointment({
      clinicId: ctx.clinicId,
      appointmentId,
      patientId: ctx.patientId,
      reason: typeof args.reason === 'string' ? args.reason : undefined
    });
    ctx.onAppointmentCancelled?.();
    return JSON.stringify({ ok: true });
  }

  private formatSlotInClinicTimezone(
    startsAtIso: string,
    endsAtIso: string,
    timezone: string
  ): { startsAtIso: string; endsAtIso: string; localDateTime: string } {
    const startLocal = DateTime.fromISO(startsAtIso, { zone: 'utc' }).setZone(timezone);
    const endLocal = DateTime.fromISO(endsAtIso, { zone: 'utc' }).setZone(timezone);
    const nowYear = this.nowProvider().setZone(timezone).year;
    const labelFormat =
      startLocal.year !== nowYear ? "ccc dd/MM/yyyy 'às' HH:mm" : "ccc dd/MM 'às' HH:mm";
    return {
      startsAtIso: startLocal.isValid ? (startLocal.toISO() ?? startsAtIso) : startsAtIso,
      endsAtIso: endLocal.isValid ? (endLocal.toISO() ?? endsAtIso) : endsAtIso,
      localDateTime: startLocal.isValid ? startLocal.setLocale('pt-BR').toFormat(labelFormat) : startsAtIso
    };
  }

  private async findActivePatientHolds(clinicId: string, patientId: string) {
    return this.db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.clinicId, clinicId),
          eq(appointments.patientId, patientId),
          eq(appointments.status, 'HOLD'),
          gt(appointments.holdExpiresAt, new Date())
        )
      )
      .orderBy(desc(appointments.createdAt));
  }
}
