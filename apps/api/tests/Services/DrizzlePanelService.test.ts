import { ClinicNotFoundError, PhoneCryptoService, type SorliviaRuntime } from '@sorlivia/adapters';
import { appointments, clinics, conversations, messages, patients, type SorliviaDb } from '@sorlivia/db';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PanelError } from '../../src/Errors/PanelError.js';
import { DrizzlePanelService } from '../../src/Services/DrizzlePanelService.js';

describe('DrizzlePanelService', () => {
  const originalProvider = process.env.WHATSAPP_PROVIDER;

  afterEach(() => {
    if (originalProvider === undefined) {
      delete process.env.WHATSAPP_PROVIDER;
    } else {
      process.env.WHATSAPP_PROVIDER = originalProvider;
    }
  });

  it('replyAsHuman descriptografa telefone do paciente e usa clinic.metaPhoneNumberId', async () => {
    process.env.WHATSAPP_PROVIDER = 'meta';
    const phoneCrypto = new PhoneCryptoService('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');
    const encryptedPhone = phoneCrypto.encryptPhone('5511988887777');
    const sendTextMessage = vi.fn().mockResolvedValue({ wamid: 'wamid-human-1' });

    const convRow = {
      id: '11111111-1111-4111-8111-111111111111',
      clinicId: '22222222-2222-4222-8222-222222222222',
      patientId: '33333333-3333-4333-8333-333333333333'
    };
    const clinicRow = {
      id: convRow.clinicId,
      name: 'Clínica Demo',
      metaPhoneNumberId: '987654321098765'
    };
    const patientRow = {
      id: convRow.patientId,
      phoneEncrypted: encryptedPhone
    };

    const fakeDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn((table: unknown) => ({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockImplementation(async () => {
              if (table === conversations) return [convRow];
              if (table === clinics) return [clinicRow];
              if (table === patients) return [patientRow];
              return [];
            })
          })
        }))
      }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([])
        })
      }),
      insert: vi.fn((table: unknown) => ({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue(
            table === messages ? [{ id: '44444444-4444-4444-8444-444444444444' }] : []
          )
        })
      }))
    } as unknown as SorliviaDb;

    const runtime = {
      phoneCrypto,
      whatsapp: { sendTextMessage }
    } as unknown as SorliviaRuntime;

    const service = new DrizzlePanelService(fakeDb, runtime);
    const res = await service.replyAsHuman(convRow.id, 'Olá, sou da recepção!');

    expect(res).toEqual({
      messageId: '44444444-4444-4444-8444-444444444444',
      aiPaused: true
    });
    expect(sendTextMessage).toHaveBeenCalledWith({
      clinicId: convRow.clinicId,
      phoneNumberId: '987654321098765',
      recipientPhone: '5511988887777',
      text: 'Olá, sou da recepção!'
    });
  });

  it('replyAsHuman rejeita com erro 422 quando WHATSAPP_PROVIDER=meta e clínica não tem metaPhoneNumberId', async () => {
    process.env.WHATSAPP_PROVIDER = 'meta';
    const phoneCrypto = new PhoneCryptoService('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');
    const sendTextMessage = vi.fn();

    const fakeDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn((table: unknown) => ({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockImplementation(async () => {
              if (table === conversations) {
                return [{ id: 'c1', clinicId: 'cl1', patientId: 'p1' }];
              }
              if (table === clinics) {
                return [{ id: 'cl1', name: 'Demo', metaPhoneNumberId: null }];
              }
              if (table === patients) {
                return [{ id: 'p1', phoneEncrypted: phoneCrypto.encryptPhone('5511999990000') }];
              }
              return [];
            })
          })
        }))
      })
    } as unknown as SorliviaDb;

    const runtime = {
      phoneCrypto,
      whatsapp: { sendTextMessage }
    } as unknown as SorliviaRuntime;

    const service = new DrizzlePanelService(fakeDb, runtime);
    await expect(service.replyAsHuman('c1', 'Teste')).rejects.toMatchObject({
      name: 'PanelError',
      statusCode: 422
    });
    await expect(service.replyAsHuman('c1', 'Teste')).rejects.toBeInstanceOf(PanelError);
    expect(sendTextMessage).not.toHaveBeenCalled();
  });

  it('lança ClinicNotFoundError quando clinicId explícito não existe em getInbox', async () => {
    const fakeDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([])
          })
        })
      })
    } as unknown as SorliviaDb;

    const service = new DrizzlePanelService(fakeDb, {} as SorliviaRuntime);
    await expect(
      service.getInbox('00000000-0000-4000-8000-000000000000')
    ).rejects.toBeInstanceOf(ClinicNotFoundError);
  });

  it('getAppointments inclui googleEventId em cada agendamento retornado', async () => {
    const clinicRow = {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Clínica Demo',
      timezone: 'America/Sao_Paulo'
    };
    const apptRows = [
      {
        id: 'appt-1',
        professionalId: 'prof-1',
        professionalName: 'Dr. Carlos Mendes',
        patientName: 'James Oito',
        specialty: 'Avaliação Geral',
        startsAt: new Date('2026-12-28T13:00:00.000Z'),
        endsAt: new Date('2026-12-28T13:45:00.000Z'),
        status: 'CONFIRMADO',
        holdExpiresAt: null,
        reminder24hSentAt: null,
        reminder2hSentAt: null,
        googleEventId: 'g-evt-999'
      },
      {
        id: 'appt-2',
        professionalId: 'prof-1',
        professionalName: 'Dr. Carlos Mendes',
        patientName: 'Maria',
        specialty: 'Implantes',
        startsAt: new Date('2026-12-28T15:00:00.000Z'),
        endsAt: new Date('2026-12-28T15:45:00.000Z'),
        status: 'HOLD',
        holdExpiresAt: new Date('2026-12-28T14:00:00.000Z'),
        reminder24hSentAt: null,
        reminder2hSentAt: null,
        googleEventId: null
      }
    ];

    const fakeDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn((table: unknown) => {
          if (table === clinics) {
            return {
              where: vi.fn().mockReturnValue({
                limit: vi.fn().mockResolvedValue([clinicRow])
              })
            };
          }
          if (table === appointments) {
            return {
              leftJoin: vi.fn().mockReturnValue({
                leftJoin: vi.fn().mockReturnValue({
                  where: vi.fn().mockReturnValue({
                    orderBy: vi.fn().mockResolvedValue(apptRows)
                  })
                })
              })
            };
          }
          return {};
        })
      })
    } as unknown as SorliviaDb;

    const service = new DrizzlePanelService(fakeDb, {} as SorliviaRuntime);
    const res = await service.getAppointments(clinicRow.id);

    expect(res.timezone).toBe('America/Sao_Paulo');
    expect(res.appointments).toHaveLength(2);
    expect(res.appointments[0].googleEventId).toBe('g-evt-999');
    expect(res.appointments[1].googleEventId).toBeNull();
  });
});
