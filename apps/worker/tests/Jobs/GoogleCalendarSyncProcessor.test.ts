import type { SorliviaDb } from '@sorlivia/db';
import { describe, expect, it, vi } from 'vitest';
import { GoogleCalendarSyncProcessor } from '../../src/Jobs/GoogleCalendarSyncProcessor.js';

describe('GoogleCalendarSyncProcessor', () => {
  it('reconcilia todas as clínicas com syncEnabled=true e isola falhas por clínica', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const fakeDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([
            { clinicId: 'clinic-1' },
            { clinicId: 'clinic-2' },
            { clinicId: 'clinic-3' }
          ])
        })
      })
    } as unknown as SorliviaDb;

    const reconcileAppointmentsFromGoogle = vi
      .fn()
      .mockResolvedValueOnce({ checked: 3, cancelled: 1, rescheduled: 0 })
      .mockRejectedValueOnce(new Error('Falha transitória'))
      .mockResolvedValueOnce({ checked: 2, cancelled: 0, rescheduled: 1 });

    const processor = new GoogleCalendarSyncProcessor(fakeDb, {
      reconcileAppointmentsFromGoogle
    });

    const result = await processor.handle();

    expect(reconcileAppointmentsFromGoogle).toHaveBeenCalledTimes(3);
    expect(reconcileAppointmentsFromGoogle).toHaveBeenNthCalledWith(1, 'clinic-1');
    expect(reconcileAppointmentsFromGoogle).toHaveBeenNthCalledWith(2, 'clinic-2');
    expect(reconcileAppointmentsFromGoogle).toHaveBeenNthCalledWith(3, 'clinic-3');

    expect(result).toEqual({
      clinicsProcessed: 2,
      checked: 5,
      cancelled: 1,
      rescheduled: 1,
      failedClinics: 1
    });

    expect(warnSpy).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
    logSpy.mockRestore();
  });

  it('retorna zeros quando db ou googleCalendar não estão configurados', async () => {
    const processor = new GoogleCalendarSyncProcessor(null, null);
    const result = await processor.handle();
    expect(result).toEqual({
      clinicsProcessed: 0,
      checked: 0,
      cancelled: 0,
      rescheduled: 0,
      failedClinics: 0
    });
  });
});
