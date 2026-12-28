import {
  availabilityRules,
  clinics,
  scheduleBlocks,
  type SorliviaDb
} from '@sorlivia/db';
import { DateTime } from 'luxon';
import { describe, expect, it, vi } from 'vitest';
import {
  InternalCalendarAdapter,
  matchesSpecialty
} from '../../src/Calendar/InternalCalendarAdapter.js';
import { SlotConflictError } from '../../src/Errors/SlotConflictError.js';

function createListSlotsDbMock(params: {
  professionals: Array<{
    id: string;
    clinicId: string;
    name: string;
    specialties: string[];
    defaultEvaluationMinutes: number;
    active: boolean;
  }>;
  rules: Array<{
    professionalId: string;
    dayOfWeek: number;
    startTimeLocal: string;
    endTimeLocal: string;
    active: boolean;
  }>;
}) {
  let selectCall = 0;
  return {
    select: vi.fn().mockImplementation(() => ({
      from: vi.fn().mockImplementation(() => ({
        where: vi.fn().mockImplementation(async () => {
          selectCall += 1;
          if (selectCall === 1) return params.professionals;
          if (selectCall === 2) return params.rules;
          return [];
        })
      }))
    }))
  } as unknown as SorliviaDb;
}

describe('InternalCalendarAdapter', () => {
  it('converte erro 23P01 (Exclusion Constraint double booking) em SlotConflictError', async () => {
    const targetLocal = DateTime.now()
      .setZone('America/Sao_Paulo')
      .plus({ days: 2 })
      .set({ hour: 15, minute: 0, second: 0, millisecond: 0 });
    const targetDow = targetLocal.weekday === 7 ? 0 : targetLocal.weekday;

    const fakeDb = {
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => ({
          where: vi.fn().mockImplementation(() => {
            if (table === clinics) {
              return { limit: vi.fn().mockResolvedValue([{ timezone: 'America/Sao_Paulo' }]) };
            }
            if (table === availabilityRules) {
              return Promise.resolve([
                {
                  professionalId: 'prof-1',
                  dayOfWeek: targetDow,
                  startTimeLocal: '14:00',
                  endTimeLocal: '18:00',
                  active: true
                }
              ]);
            }
            if (table === scheduleBlocks) {
              return Promise.resolve([]);
            }
            return Promise.resolve([]);
          })
        }))
      })),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([])
        })
      }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockRejectedValue({
            code: '23P01',
            constraint_name: 'appointments_no_overlap_active'
          })
        })
      })
    } as unknown as SorliviaDb;

    const adapter = new InternalCalendarAdapter(fakeDb);

    await expect(
      adapter.createHold({
        clinicId: 'clinic-1',
        professionalId: 'prof-1',
        patientId: 'pat-1',
        specialty: 'Implantes',
        startsAtIso: targetLocal.toUTC().toISO()!,
        endsAtIso: targetLocal.plus({ minutes: 45 }).toUTC().toISO()!
      })
    ).rejects.toBeInstanceOf(SlotConflictError);
  });

  it('createHold rejeita horário fora do expediente (20:00 BRT) e aceita horário válido dentro da grade (17:00 BRT)', async () => {
    const targetDay = DateTime.now()
      .setZone('America/Sao_Paulo')
      .plus({ days: 3 })
      .startOf('day');
    const targetDow = targetDay.weekday === 7 ? 0 : targetDay.weekday;

    const insertReturning = vi.fn().mockResolvedValue([
      {
        id: 'hold-valid-1',
        status: 'HOLD',
        holdExpiresAt: new Date(Date.now() + 15 * 60_000)
      }
    ]);

    const fakeDb = {
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => ({
          where: vi.fn().mockImplementation(() => {
            if (table === clinics) {
              return { limit: vi.fn().mockResolvedValue([{ timezone: 'America/Sao_Paulo' }]) };
            }
            if (table === availabilityRules) {
              return Promise.resolve([
                {
                  professionalId: 'prof-carlos',
                  dayOfWeek: targetDow,
                  startTimeLocal: '09:00',
                  endTimeLocal: '12:00',
                  active: true
                },
                {
                  professionalId: 'prof-carlos',
                  dayOfWeek: targetDow,
                  startTimeLocal: '14:00',
                  endTimeLocal: '18:00',
                  active: true
                }
              ]);
            }
            if (table === scheduleBlocks) {
              return Promise.resolve([]);
            }
            return Promise.resolve([]);
          })
        }))
      })),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([])
        })
      }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: insertReturning
        })
      })
    } as unknown as SorliviaDb;

    const adapter = new InternalCalendarAdapter(fakeDb);

    const invalidStart = targetDay.set({ hour: 20, minute: 0 });
    const invalidEnd = invalidStart.plus({ minutes: 45 });

    await expect(
      adapter.createHold({
        clinicId: 'clinic-1',
        professionalId: 'prof-carlos',
        patientId: 'pat-1',
        specialty: 'Implantes',
        startsAtIso: invalidStart.toUTC().toISO()!,
        endsAtIso: invalidEnd.toUTC().toISO()!
      })
    ).rejects.toThrow('Horário fora do expediente do profissional ou bloqueado');
    expect(insertReturning).not.toHaveBeenCalled();

    const validStart = targetDay.set({ hour: 17, minute: 0 });
    const validEnd = validStart.plus({ minutes: 45 });

    const hold = await adapter.createHold({
      clinicId: 'clinic-1',
      professionalId: 'prof-carlos',
      patientId: 'pat-1',
      specialty: 'Implantes',
      startsAtIso: validStart.toISO()!,
      endsAtIso: validEnd.toISO()!
    });

    expect(hold.appointmentId).toBe('hold-valid-1');
    expect(hold.status).toBe('HOLD');
    expect(insertReturning).toHaveBeenCalledTimes(1);
  });

  it('createHold agenda hold-expiration, confirmHold cancela hold-expiration e agenda lembretes, e cancelAppointment limpa ambos', async () => {
    const targetDay = DateTime.now()
      .setZone('America/Sao_Paulo')
      .plus({ days: 4 })
      .startOf('day');
    const targetDow = targetDay.weekday === 7 ? 0 : targetDay.weekday;
    const validStart = targetDay.set({ hour: 15, minute: 0 });
    const validEnd = validStart.plus({ minutes: 45 });

    const jobScheduler = {
      scheduleHoldExpiration: vi.fn().mockResolvedValue(undefined),
      cancelHoldExpiration: vi.fn().mockResolvedValue(undefined),
      scheduleAppointmentReminders: vi.fn().mockResolvedValue(undefined),
      cancelAppointmentReminders: vi.fn().mockResolvedValue(undefined)
    };

    const confirmedRow = {
      id: 'hold-sched-1',
      clinicId: 'clinic-1',
      professionalId: 'prof-carlos',
      patientId: 'pat-1',
      specialty: 'Implantes',
      startsAt: validStart.toUTC().toJSDate(),
      endsAt: validEnd.toUTC().toJSDate(),
      status: 'CONFIRMADO' as const,
      googleEventId: null
    };

    let updateCount = 0;
    const fakeDb = {
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockImplementation((table: unknown) => ({
          where: vi.fn().mockImplementation(() => {
            if (table === clinics) {
              return { limit: vi.fn().mockResolvedValue([{ timezone: 'America/Sao_Paulo' }]) };
            }
            if (table === availabilityRules) {
              return Promise.resolve([
                {
                  professionalId: 'prof-carlos',
                  dayOfWeek: targetDow,
                  startTimeLocal: '14:00',
                  endTimeLocal: '18:00',
                  active: true
                }
              ]);
            }
            if (table === scheduleBlocks) {
              return Promise.resolve([]);
            }
            return {
              limit: vi.fn().mockResolvedValue([{ name: 'Dr. Carlos Mendes', fullName: 'João' }])
            };
          })
        }))
      })),
      update: vi.fn().mockImplementation(() => ({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockImplementation(() => {
            updateCount += 1;
            if (updateCount === 1) {
              return Promise.resolve([]);
            }
            if (updateCount === 2) {
              return { returning: vi.fn().mockResolvedValue([confirmedRow]) };
            }
            return { returning: vi.fn().mockResolvedValue([{ googleEventId: null }]) };
          })
        })
      })),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([
            {
              id: 'hold-sched-1',
              status: 'HOLD',
              holdExpiresAt: new Date(Date.now() + 15 * 60_000)
            }
          ])
        })
      })
    } as unknown as SorliviaDb;

    const adapter = new InternalCalendarAdapter(fakeDb, undefined, jobScheduler);

    await adapter.createHold({
      clinicId: 'clinic-1',
      professionalId: 'prof-carlos',
      patientId: 'pat-1',
      specialty: 'Implantes',
      startsAtIso: validStart.toISO()!,
      endsAtIso: validEnd.toISO()!,
      holdMinutes: 15
    });

    expect(jobScheduler.scheduleHoldExpiration).toHaveBeenCalledWith({
      clinicId: 'clinic-1',
      appointmentId: 'hold-sched-1',
      delayMs: 15 * 60 * 1000
    });

    await adapter.confirmHold({
      clinicId: 'clinic-1',
      appointmentId: 'hold-sched-1',
      patientId: 'pat-1'
    });

    expect(jobScheduler.cancelHoldExpiration).toHaveBeenCalledWith('hold-sched-1');
    expect(jobScheduler.scheduleAppointmentReminders).toHaveBeenCalledWith({
      clinicId: 'clinic-1',
      appointmentId: 'hold-sched-1',
      startsAtIso: validStart.toUTC().toISO()
    });

    await adapter.cancelAppointment({
      clinicId: 'clinic-1',
      appointmentId: 'hold-sched-1',
      patientId: 'pat-1'
    });

    expect(jobScheduler.cancelAppointmentReminders).toHaveBeenCalledWith('hold-sched-1');
  });

  it('faz matching semântico flexível entre nomes de serviços e especialidades dos doutores', () => {
    expect(matchesSpecialty('Implantes', 'Implante Dentário')).toBe(true);
    expect(matchesSpecialty('Implantes', 'Avaliação de Implante')).toBe(true);
    expect(matchesSpecialty('Avaliação Geral', 'Avaliação de Implante')).toBe(false);
    expect(matchesSpecialty('Estética Dental', 'Implante Dentário')).toBe(false);
    expect(matchesSpecialty('Clareamento', 'Clareamento Dental')).toBe(true);
    expect(matchesSpecialty('Lentes de Contato Dental', 'Lentes')).toBe(true);
  });

  it('filtra apenas o profissional de Implantes para "Implante Dentário" e equilibra manhã e tarde', async () => {
    const baseLocal = DateTime.now().setZone('America/Sao_Paulo').plus({ days: 2 }).startOf('day');
    const anaDow = baseLocal.weekday === 7 ? 0 : baseLocal.weekday;
    const carlosDay = baseLocal.plus({ days: 1 });
    const carlosDow = carlosDay.weekday === 7 ? 0 : carlosDay.weekday;

    const db = createListSlotsDbMock({
      professionals: [
        {
          id: 'prof-ana',
          clinicId: 'clinic-1',
          name: 'Dra. Ana Paula',
          specialties: ['Estética Dental', 'Avaliação Geral'],
          defaultEvaluationMinutes: 45,
          active: true
        },
        {
          id: 'prof-carlos',
          clinicId: 'clinic-1',
          name: 'Dr. Carlos Mendes',
          specialties: ['Implantes', 'Reabilitação Oral', 'Avaliação Geral'],
          defaultEvaluationMinutes: 45,
          active: true
        }
      ],
      rules: [
        {
          professionalId: 'prof-ana',
          dayOfWeek: anaDow,
          startTimeLocal: '08:00',
          endTimeLocal: '17:00',
          active: true
        },
        {
          professionalId: 'prof-carlos',
          dayOfWeek: carlosDow,
          startTimeLocal: '09:00',
          endTimeLocal: '12:00',
          active: true
        },
        {
          professionalId: 'prof-carlos',
          dayOfWeek: carlosDow,
          startTimeLocal: '14:00',
          endTimeLocal: '17:00',
          active: true
        }
      ]
    });

    const adapter = new InternalCalendarAdapter(db);
    const slots = await adapter.listAvailableSlots({
      clinicId: 'clinic-1',
      specialty: 'Implante Dentário',
      fromIso: baseLocal.toUTC().toISO()!,
      toIso: baseLocal.plus({ days: 4 }).endOf('day').toUTC().toISO()!,
      timezone: 'America/Sao_Paulo',
      limit: 6
    });

    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((s) => s.professionalId === 'prof-carlos')).toBe(true);
    expect(slots.some((s) => s.periodLabel === 'manha')).toBe(true);
    expect(slots.some((s) => s.periodLabel === 'tarde')).toBe(true);
  });

  it('filtra apenas o profissional de Implantes para "Avaliação de Implante"', async () => {
    const baseLocal = DateTime.now().setZone('America/Sao_Paulo').plus({ days: 2 }).startOf('day');
    const anaDow = baseLocal.weekday === 7 ? 0 : baseLocal.weekday;
    const carlosDay = baseLocal.plus({ days: 1 });
    const carlosDow = carlosDay.weekday === 7 ? 0 : carlosDay.weekday;

    const db = createListSlotsDbMock({
      professionals: [
        {
          id: 'prof-ana',
          clinicId: 'clinic-1',
          name: 'Dra. Ana Paula',
          specialties: ['Estética Dental', 'Avaliação Geral'],
          defaultEvaluationMinutes: 45,
          active: true
        },
        {
          id: 'prof-carlos',
          clinicId: 'clinic-1',
          name: 'Dr. Carlos Mendes',
          specialties: ['Implantes', 'Reabilitação Oral', 'Avaliação Geral'],
          defaultEvaluationMinutes: 45,
          active: true
        }
      ],
      rules: [
        {
          professionalId: 'prof-ana',
          dayOfWeek: anaDow,
          startTimeLocal: '08:00',
          endTimeLocal: '17:00',
          active: true
        },
        {
          professionalId: 'prof-carlos',
          dayOfWeek: carlosDow,
          startTimeLocal: '09:00',
          endTimeLocal: '12:00',
          active: true
        }
      ]
    });

    const adapter = new InternalCalendarAdapter(db);
    const slots = await adapter.listAvailableSlots({
      clinicId: 'clinic-1',
      specialty: 'Avaliação de Implante',
      fromIso: baseLocal.toUTC().toISO()!,
      toIso: baseLocal.plus({ days: 4 }).endOf('day').toUTC().toISO()!,
      timezone: 'America/Sao_Paulo',
      limit: 6
    });

    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((s) => s.professionalId === 'prof-carlos')).toBe(true);
  });

  it('cancelAppointment bloqueia cancelamento quando patientId não corresponde ao agendamento', async () => {
    const deleteEventForAppointment = vi.fn();
    const fakeDb = {
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([])
          })
        })
      })
    } as unknown as SorliviaDb;

    const adapter = new InternalCalendarAdapter(fakeDb, {
      deleteEventForAppointment
    } as never);

    await expect(
      adapter.cancelAppointment({
        clinicId: 'clinic-1',
        appointmentId: 'appt-other-patient',
        patientId: 'patient-1',
        reason: 'Tentativa indevida'
      })
    ).rejects.toThrow('Agendamento não encontrado para este paciente.');

    expect(deleteEventForAppointment).not.toHaveBeenCalled();
  });

  it('confirmHold bloqueia confirmação quando patientId não corresponde à pré-reserva', async () => {
    const createEventForAppointment = vi.fn();
    const fakeDb = {
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([])
          })
        })
      })
    } as unknown as SorliviaDb;

    const adapter = new InternalCalendarAdapter(fakeDb, {
      createEventForAppointment
    } as never);

    await expect(
      adapter.confirmHold({
        clinicId: 'clinic-1',
        appointmentId: 'hold-other-patient',
        patientId: 'patient-1'
      })
    ).rejects.toBeInstanceOf(SlotConflictError);

    expect(createEventForAppointment).not.toHaveBeenCalled();
  });

  it('rescheduleAppointment atualiza o evento correspondente na Google Agenda quando googleEventId existe', async () => {
    const updateEventForAppointment = vi.fn().mockResolvedValue(true);
    const createEventForAppointment = vi.fn();
    const updatedRow = {
      id: 'appt-1',
      clinicId: 'clinic-1',
      professionalId: 'prof-carlos',
      patientId: 'patient-1',
      specialty: 'Implantes',
      startsAt: new Date('2026-12-30T14:00:00.000Z'),
      endsAt: new Date('2026-12-30T14:45:00.000Z'),
      status: 'CONFIRMADO' as const,
      googleEventId: 'google-evt-123'
    };

    let selectCount = 0;
    const fakeDb = {
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updatedRow])
          })
        })
      }),
      select: vi.fn().mockImplementation(() => ({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockImplementation(async () => {
              selectCount += 1;
              if (selectCount === 1) return [{ name: 'Dr. Carlos Mendes' }];
              return [{ fullName: 'Maria Silva' }];
            })
          })
        })
      }))
    } as unknown as SorliviaDb;

    const adapter = new InternalCalendarAdapter(fakeDb, {
      updateEventForAppointment,
      createEventForAppointment
    } as never);

    const dto = await adapter.rescheduleAppointment({
      clinicId: 'clinic-1',
      appointmentId: 'appt-1',
      newStartsAtIso: '2026-12-30T14:00:00.000Z',
      newEndsAtIso: '2026-12-30T14:45:00.000Z'
    });

    expect(dto.id).toBe('appt-1');
    expect(updateEventForAppointment).toHaveBeenCalledWith({
      clinicId: 'clinic-1',
      googleEventId: 'google-evt-123',
      specialty: 'Implantes',
      patientDisplayName: 'Maria Silva',
      professionalName: 'Dr. Carlos Mendes',
      startsAtIso: '2026-12-30T14:00:00.000Z',
      endsAtIso: '2026-12-30T14:45:00.000Z'
    });
    expect(createEventForAppointment).not.toHaveBeenCalled();
  });
});
