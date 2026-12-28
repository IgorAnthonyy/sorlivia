import { describe, expect, it } from 'vitest';
import {
  ClinicSlug,
  DEFAULT_TIMEZONE,
  PgErrorCodes,
  PhoneNumber,
  TimeHHMM,
  computeAvailableSlots,
  evaluateReminderEligibility,
  extractPgErrorCode,
  isSlotWithinScheduleAndFree,
  matchesSpecialty,
  resolveAutoReleaseNextState,
  resolveFutureLocalDate,
  resolveFutureLocalInterval,
  resolveStateAfterAppointmentCancellation
} from '../../src/index.js';
import { DateTime } from 'luxon';

describe('Core Value Objects, Constants and Lifecycle Policies', () => {
  it('normalizes clinic slugs, HH:MM times and phone numbers', () => {
    expect(ClinicSlug.slugify('Clínica Sorriso & Saúde!')).toBe('clinica-sorriso-saude');
    expect(TimeHHMM.isValid('09:30')).toBe(true);
    expect(TimeHHMM.isValid('25:00')).toBe(false);
    expect(TimeHHMM.parse('09:30:00')?.toMinutes()).toBe(570);
    expect(PhoneNumber.normalize('+55 (11) 99999-1234')).toBe('5511999991234');
  });

  it('extracts PostgreSQL error codes from top-level or nested cause', () => {
    expect(extractPgErrorCode({ code: PgErrorCodes.UNIQUE_VIOLATION })).toBe('23505');
    expect(extractPgErrorCode({ cause: { code: PgErrorCodes.EXCLUSION_VIOLATION } })).toBe('23P01');
    expect(extractPgErrorCode(new Error('generic'))).toBeUndefined();
  });

  it('matches specialties with Portuguese normalization and plurals', () => {
    expect(matchesSpecialty('Implantodontia', 'implantes')).toBe(true);
    expect(matchesSpecialty('Lentes de Contato Dental', 'lente')).toBe(true);
    expect(matchesSpecialty('Endodontia', 'implantes')).toBe(false);
  });

  it('computes available slots and validates schedule windows', () => {
    const nowUtc = DateTime.fromISO('2026-12-28T10:00:00.000Z', { zone: 'utc' });
    const slots = computeAvailableSlots({
      professionals: [{ id: 'p1', name: 'Dr. Carlos', defaultEvaluationMinutes: 60 }],
      rules: [{ professionalId: 'p1', dayOfWeek: 2, startTimeLocal: '09:00', endTimeLocal: '11:00' }],
      blocks: [],
      busyAppointments: [],
      externalBusyIntervals: [],
      fromIso: '2026-12-29T00:00:00.000Z',
      toIso: '2026-12-29T23:59:59.000Z',
      timezone: DEFAULT_TIMEZONE,
      nowUtc
    });

    expect(slots).toHaveLength(2);
    expect(
      isSlotWithinScheduleAndFree({
        startsAt: new Date('2026-12-29T12:00:00.000Z'),
        endsAt: new Date('2026-12-29T13:00:00.000Z'),
        timezone: DEFAULT_TIMEZONE,
        rules: [{ dayOfWeek: 2, startTimeLocal: '09:00', endTimeLocal: '11:00' }],
        blocks: [],
        externalBusyIntervals: [],
        nowMs: nowUtc.toMillis()
      })
    ).toBe(true);

    expect(
      isSlotWithinScheduleAndFree({
        startsAt: new Date('2026-12-29T23:00:00.000Z'),
        endsAt: new Date('2026-12-30T00:00:00.000Z'),
        timezone: DEFAULT_TIMEZONE,
        rules: [{ dayOfWeek: 2, startTimeLocal: '09:00', endTimeLocal: '11:00' }],
        blocks: [],
        externalBusyIntervals: [],
        nowMs: nowUtc.toMillis()
      })
    ).toBe(false);
  });

  it('resolves lifecycle policies for cancellation, auto-release and reminders', () => {
    expect(resolveStateAfterAppointmentCancellation(0)).toBe('QUALIFICACAO');
    expect(resolveStateAfterAppointmentCancellation(2)).toBe('AGENDADO');

    expect(resolveAutoReleaseNextState('TRANSBORDO_HUMANO')).toBe('ENCERRADO_INATIVIDADE');
    expect(resolveAutoReleaseNextState('AGENDADO')).toBe('AGENDADO');

    expect(
      evaluateReminderEligibility({
        kind: 'REMINDER_24H',
        appointmentStatus: 'CONFIRMADO',
        clinicPresent: true,
        patientPresent: true,
        patientOptOut: false
      })
    ).toEqual({ eligible: true });

    expect(
      evaluateReminderEligibility({
        kind: 'NO_CONFIRMATION_ALERT_1H',
        appointmentStatus: 'CONFIRMADO',
        clinicPresent: true,
        patientPresent: true
      })
    ).toEqual({ eligible: false, reason: 'unsupported_kind' });
  });

  it('resolves past month/year rollover dates and intervals into future dates', () => {
    const nowLocal = DateTime.fromISO('2026-12-28T17:45:00', { zone: DEFAULT_TIMEZONE });

    expect(resolveFutureLocalDate('2026-01-04', nowLocal)?.toFormat('yyyy-MM-dd')).toBe('2027-01-04');
    expect(resolveFutureLocalDate('2026-12-04', nowLocal)?.toFormat('yyyy-MM-dd')).toBe('2027-01-04');
    expect(resolveFutureLocalDate('2026-12-30', nowLocal)?.toFormat('yyyy-MM-dd')).toBe('2026-12-30');
    expect(resolveFutureLocalDate('2027-01-04', nowLocal)?.toFormat('yyyy-MM-dd')).toBe('2027-01-04');
    expect(resolveFutureLocalDate('invalid', nowLocal)).toBeNull();

    const yearRolloverInterval = resolveFutureLocalInterval(
      '2026-01-04T09:45:00-03:00',
      '2026-01-04T10:30:00-03:00',
      DEFAULT_TIMEZONE,
      nowLocal
    );
    expect(yearRolloverInterval.startsAtIso).toBe('2027-01-04T09:45:00.000-03:00');
    expect(yearRolloverInterval.endsAtIso).toBe('2027-01-04T10:30:00.000-03:00');

    const monthRolloverInterval = resolveFutureLocalInterval(
      '2026-12-04T09:45:00-03:00',
      '2026-12-04T10:30:00-03:00',
      DEFAULT_TIMEZONE,
      nowLocal
    );
    expect(monthRolloverInterval.startsAtIso).toBe('2027-01-04T09:45:00.000-03:00');
    expect(monthRolloverInterval.endsAtIso).toBe('2027-01-04T10:30:00.000-03:00');
  });
});
