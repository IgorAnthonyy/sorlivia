import type { CalendarPort, HoldRequestDto } from '@sorlivia/core';
import type { SorliviaDb } from '@sorlivia/db';
import { DateTime } from 'luxon';
import { describe, expect, it, vi } from 'vitest';
import { CalendarToolRegistry, type CalendarToolContext } from '../../src/Pipeline/CalendarToolRegistry.js';

function createEmptyDbMock(): SorliviaDb {
  return {
    select: () => ({
      from: () => ({
        where: () => ({
          orderBy: async () => []
        })
      })
    })
  } as unknown as SorliviaDb;
}

describe('CalendarToolRegistry month and year rollover resolution', () => {
  const fixedNowUtc = DateTime.fromISO('2026-12-28T20:45:00.000Z', { zone: 'utc' });
  const ctx: CalendarToolContext = {
    clinicId: 'clinic-1',
    patientId: 'patient-1',
    timezone: 'America/Sao_Paulo',
    professionalsList: []
  };

  it('resolves 2026-01-04 and 2026-12-04 on 2026-12-28 to 2027-01-04 and includes year in localLabel', async () => {
    const listAvailableSlots = vi.fn().mockResolvedValue([
      {
        professionalId: 'prof-ana',
        professionalName: 'Dra. Ana Beatriz Silva',
        specialty: 'Clareamento',
        startsAtIso: '2027-01-04T12:45:00.000Z',
        endsAtIso: '2027-01-04T13:30:00.000Z',
        periodLabel: 'manha'
      }
    ]);

    const calendarMock = {
      listAvailableSlots
    } as unknown as CalendarPort;

    const registry = new CalendarToolRegistry(createEmptyDbMock(), calendarMock, () => fixedNowUtc);

    const yearRolloverRaw = await registry.execute(
      'list_available_slots',
      { specialty: 'Clareamento', date: '2026-01-04' },
      ctx
    );
    const yearRolloverRes = JSON.parse(yearRolloverRaw) as {
      queriedDate: string;
      slots: Array<{ localLabel: string; startsAtIso: string }>;
    };

    expect(yearRolloverRes.queriedDate).toBe('2027-01-04');
    expect(yearRolloverRes.slots).toHaveLength(1);
    expect(yearRolloverRes.slots[0].localLabel).toContain('04/01/2027');
    expect(yearRolloverRes.slots[0].localLabel).toContain('09:45');
    expect(listAvailableSlots).toHaveBeenCalledWith(
      expect.objectContaining({
        fromIso: '2027-01-04T03:00:00.000Z',
        toIso: '2027-01-05T02:59:59.999Z'
      })
    );

    const monthRolloverRaw = await registry.execute(
      'list_available_slots',
      { specialty: 'Clareamento', date: '2026-12-04' },
      ctx
    );
    const monthRolloverRes = JSON.parse(monthRolloverRaw) as {
      queriedDate: string;
      slots: Array<{ localLabel: string }>;
    };

    expect(monthRolloverRes.queriedDate).toBe('2027-01-04');
    expect(monthRolloverRes.slots).toHaveLength(1);
  });

  it('adjusts past year rollover interval in create_hold to 2027-01-04 preserving exact duration', async () => {
    const createHold = vi.fn().mockImplementation(async (req: HoldRequestDto) => ({
      appointmentId: 'appt-1',
      status: 'HOLD' as const,
      holdExpiresAtIso: '2026-12-28T21:00:00.000Z',
      startsAtIso: req.startsAtIso,
      endsAtIso: req.endsAtIso
    }));

    const calendarMock = {
      createHold,
      cancelAppointment: vi.fn()
    } as unknown as CalendarPort;

    const registry = new CalendarToolRegistry(createEmptyDbMock(), calendarMock, () => fixedNowUtc);

    const rawResult = await registry.execute(
      'create_hold',
      {
        professionalId: 'prof-ana',
        specialty: 'Clareamento',
        startsAtIso: '2026-01-04T09:45:00-03:00',
        endsAtIso: '2026-01-04T10:30:00-03:00'
      },
      ctx
    );

    const parsed = JSON.parse(rawResult) as {
      ok: boolean;
      hold: { startsAtIso: string; endsAtIso: string; localDateTime: string };
    };

    expect(parsed.ok).toBe(true);
    expect(createHold).toHaveBeenCalledWith(
      expect.objectContaining({
        startsAtIso: '2027-01-04T09:45:00.000-03:00',
        endsAtIso: '2027-01-04T10:30:00.000-03:00'
      })
    );
    expect(parsed.hold.startsAtIso).toBe('2027-01-04T09:45:00.000-03:00');
    expect(parsed.hold.endsAtIso).toBe('2027-01-04T10:30:00.000-03:00');
    expect(parsed.hold.localDateTime).toContain('04/01/2027');
  });
});
