import { DateTime } from 'luxon';
import { DEFAULT_SLOT_SEARCH_LIMIT, HOLD_DURATION_MINUTES } from '../Constants/Defaults.js';
import type { TimeSlotDto } from '../Dtos/TimeSlotDto.js';

export interface SchedulableProfessional {
  id: string;
  name: string;
  defaultEvaluationMinutes: number;
}

export interface AvailabilityRuleWindow {
  professionalId: string;
  dayOfWeek: number;
  startTimeLocal: string;
  endTimeLocal: string;
}

export interface BusyIntervalMs {
  startsAtMs: number;
  endsAtMs: number;
}

export interface ProfessionalBusyIntervalMs extends BusyIntervalMs {
  professionalId: string;
}

export interface ComputeAvailableSlotsInput {
  professionals: SchedulableProfessional[];
  rules: AvailabilityRuleWindow[];
  blocks: ProfessionalBusyIntervalMs[];
  busyAppointments: ProfessionalBusyIntervalMs[];
  externalBusyIntervals: BusyIntervalMs[];
  fromIso: string;
  toIso: string;
  timezone: string;
  specialty?: string;
  limit?: number;
  nowUtc?: DateTime;
}

export interface ValidateSlotWindowInput {
  startsAt: Date;
  endsAt: Date;
  timezone: string;
  rules: Array<{
    dayOfWeek: number;
    startTimeLocal: string;
    endTimeLocal: string;
  }>;
  blocks: BusyIntervalMs[];
  externalBusyIntervals: BusyIntervalMs[];
  nowMs?: number;
}

export function selectBalancedSlots(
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

export function computeAvailableSlots(input: ComputeAvailableSlotsInput): TimeSlotDto[] {
  const limit = input.limit ?? DEFAULT_SLOT_SEARCH_LIMIT;
  const maxCandidates = Math.max(limit * 8, 80);
  const fromUtc = DateTime.fromISO(input.fromIso, { zone: 'utc' });
  const toUtc = DateTime.fromISO(input.toIso, { zone: 'utc' });
  const nowUtc = input.nowUtc ?? DateTime.utc();

  const slots: TimeSlotDto[] = [];
  const startDayLocal = fromUtc.setZone(input.timezone).startOf('day');
  const endDayLocal = toUtc.setZone(input.timezone).endOf('day');

  for (
    let cursorDay = startDayLocal;
    cursorDay <= endDayLocal && slots.length < maxCandidates;
    cursorDay = cursorDay.plus({ days: 1 })
  ) {
    const schemaDow = cursorDay.weekday === 7 ? 0 : cursorDay.weekday;

    for (const prof of input.professionals) {
      if (slots.length >= maxCandidates) break;

      const profRules = input.rules.filter(
        (r) => r.professionalId === prof.id && r.dayOfWeek === schemaDow
      );

      for (const rule of profRules) {
        if (slots.length >= maxCandidates) break;

        const [startH, startM] = rule.startTimeLocal.split(':').map(Number);
        const [endH, endM] = rule.endTimeLocal.split(':').map(Number);

        let slotStartLocal = cursorDay.set({
          hour: startH,
          minute: startM,
          second: 0,
          millisecond: 0
        });
        const ruleEndLocal = cursorDay.set({
          hour: endH,
          minute: endM,
          second: 0,
          millisecond: 0
        });

        while (
          slotStartLocal.plus({ minutes: prof.defaultEvaluationMinutes }) <= ruleEndLocal &&
          slots.length < maxCandidates
        ) {
          const slotEndLocal = slotStartLocal.plus({ minutes: prof.defaultEvaluationMinutes });
          const slotStartUtc = slotStartLocal.toUTC();
          const slotEndUtc = slotEndLocal.toUTC();

          const isFuture =
            slotStartUtc >= fromUtc && slotStartUtc > nowUtc.plus({ minutes: HOLD_DURATION_MINUTES });

          const overlapsBlock = input.blocks.some(
            (b) =>
              b.professionalId === prof.id &&
              b.startsAtMs < slotEndUtc.toMillis() &&
              b.endsAtMs > slotStartUtc.toMillis()
          );

          const overlapsAppt = input.busyAppointments.some(
            (a) =>
              a.professionalId === prof.id &&
              a.startsAtMs < slotEndUtc.toMillis() &&
              a.endsAtMs > slotStartUtc.toMillis()
          );

          const overlapsExternal = input.externalBusyIntervals.some(
            (g) => g.startsAtMs < slotEndUtc.toMillis() && g.endsAtMs > slotStartUtc.toMillis()
          );

          if (isFuture && !overlapsBlock && !overlapsAppt && !overlapsExternal) {
            const hour = slotStartLocal.hour;
            const periodLabel = hour < 12 ? 'manha' : hour < 18 ? 'tarde' : 'noite';

            slots.push({
              professionalId: prof.id,
              professionalName: prof.name,
              specialty: input.specialty?.trim() || 'Avaliação Geral',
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

  return selectBalancedSlots(slots, limit, input.timezone);
}

export function isSlotWithinScheduleAndFree(input: ValidateSlotWindowInput): boolean {
  const nowMs = input.nowMs ?? Date.now();
  if (
    Number.isNaN(input.startsAt.getTime()) ||
    Number.isNaN(input.endsAt.getTime()) ||
    input.endsAt <= input.startsAt ||
    input.startsAt.getTime() <= nowMs
  ) {
    return false;
  }

  const startLocal = DateTime.fromJSDate(input.startsAt, { zone: 'utc' }).setZone(input.timezone);
  const endLocal = DateTime.fromJSDate(input.endsAt, { zone: 'utc' }).setZone(input.timezone);
  const sameLocalDay = startLocal.hasSame(endLocal, 'day');
  const schemaDow = startLocal.weekday === 7 ? 0 : startLocal.weekday;
  const startMinutes = startLocal.hour * 60 + startLocal.minute;
  const endMinutes = endLocal.hour * 60 + endLocal.minute;

  const withinAvailability =
    sameLocalDay &&
    input.rules.some((rule) => {
      if (rule.dayOfWeek !== schemaDow) return false;
      const [ruleStartH, ruleStartM] = rule.startTimeLocal.split(':').map(Number);
      const [ruleEndH, ruleEndM] = rule.endTimeLocal.split(':').map(Number);
      const ruleStartMinutes = ruleStartH * 60 + ruleStartM;
      const ruleEndMinutes = ruleEndH * 60 + ruleEndM;
      return startMinutes >= ruleStartMinutes && endMinutes <= ruleEndMinutes;
    });

  if (!withinAvailability) {
    return false;
  }

  const startsAtMs = input.startsAt.getTime();
  const endsAtMs = input.endsAt.getTime();

  const overlapsBlock = input.blocks.some(
    (b) => b.startsAtMs < endsAtMs && b.endsAtMs > startsAtMs
  );
  if (overlapsBlock) {
    return false;
  }

  const overlapsExternal = input.externalBusyIntervals.some(
    (g) => g.startsAtMs < endsAtMs && g.endsAtMs > startsAtMs
  );

  return !overlapsExternal;
}

export function resolveFutureLocalDate(rawDate: string, nowLocal: DateTime): DateTime | null {
  const trimmed = rawDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return null;
  }

  const parsed = DateTime.fromISO(trimmed, { zone: nowLocal.zoneName || undefined });
  if (!parsed.isValid) {
    return null;
  }

  const todayStart = nowLocal.startOf('day');
  if (parsed >= todayStart) {
    return parsed;
  }

  if (parsed.year === nowLocal.year && parsed.month === nowLocal.month && parsed.day < nowLocal.day) {
    const nextMonth = parsed.plus({ months: 1 });
    if (nextMonth.isValid && nextMonth >= todayStart) {
      return nextMonth;
    }
  }

  const nextYear = parsed.plus({ years: 1 });
  if (nextYear.isValid && nextYear >= todayStart) {
    return nextYear;
  }

  return parsed;
}

function parseIsoInTimezone(rawIso: string, timezone: string): DateTime {
  const trimmed = rawIso.trim();
  const hasExplicitOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const parsed = hasExplicitOffset
    ? DateTime.fromISO(trimmed)
    : DateTime.fromISO(trimmed, { zone: timezone });
  return parsed.isValid ? parsed.setZone(timezone) : parsed;
}

export function resolveFutureLocalInterval(
  startsAtIso: string,
  endsAtIso: string,
  timezone: string,
  nowLocal?: DateTime
): { startsAtIso: string; endsAtIso: string } {
  const startLocal = parseIsoInTimezone(startsAtIso, timezone);
  const endLocal = parseIsoInTimezone(endsAtIso, timezone);

  if (!startLocal.isValid || !endLocal.isValid) {
    return {
      startsAtIso: startLocal.isValid ? (startLocal.toISO() ?? startsAtIso.trim()) : startsAtIso.trim(),
      endsAtIso: endLocal.isValid ? (endLocal.toISO() ?? endsAtIso.trim()) : endsAtIso.trim()
    };
  }

  const referenceNow = (nowLocal ?? DateTime.now()).setZone(timezone);
  if (startLocal < referenceNow.startOf('day')) {
    const resolvedDay = resolveFutureLocalDate(startLocal.toFormat('yyyy-MM-dd'), referenceNow);
    if (resolvedDay && !resolvedDay.hasSame(startLocal, 'day')) {
      const durationMs = endLocal.toMillis() - startLocal.toMillis();
      const adjustedStart = resolvedDay.set({
        hour: startLocal.hour,
        minute: startLocal.minute,
        second: startLocal.second,
        millisecond: startLocal.millisecond
      });
      const adjustedEnd =
        durationMs > 0 ? adjustedStart.plus({ milliseconds: durationMs }) : adjustedStart;
      return {
        startsAtIso: adjustedStart.toISO() ?? startsAtIso.trim(),
        endsAtIso: adjustedEnd.toISO() ?? endsAtIso.trim()
      };
    }
  }

  return {
    startsAtIso: startLocal.toISO() ?? startsAtIso.trim(),
    endsAtIso: endLocal.toISO() ?? endsAtIso.trim()
  };
}
