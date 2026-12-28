import {
  appointments,
  auditEvents,
  clinicGoogleIntegrations,
  clinics,
  conversations,
  type SorliviaDb
} from '@sorlivia/db';
import { describe, expect, it, vi } from 'vitest';
import { ClinicNotFoundError } from '../../src/Errors/ClinicNotFoundError.js';
import { GoogleCalendarService } from '../../src/Calendar/GoogleCalendarService.js';

describe('GoogleCalendarService', () => {
  it('gera URL OAuth2 com state assinado, conclui callback salvando tokens criptografados e lista intervalos ocupados', async () => {
    const storedRows: Array<Record<string, unknown>> = [];

    const fakeDb = {
      select() {
        return {
          from(table: unknown) {
            return {
              where() {
                return {
                  limit() {
                    if (table === clinicGoogleIntegrations) {
                      return Promise.resolve(storedRows.slice(0, 1));
                    }
                    return Promise.resolve([]);
                  }
                };
              }
            };
          }
        };
      },
      insert() {
        return {
          values(vals: Record<string, unknown>) {
            storedRows.push({
              id: 'int-1',
              ...vals
            });
            return Promise.resolve([storedRows[0]]);
          }
        };
      },
      update() {
        return {
          set(vals: Record<string, unknown>) {
            return {
              where() {
                if (storedRows[0]) {
                  Object.assign(storedRows[0], vals);
                }
                return Promise.resolve([storedRows[0]]);
              }
            };
          }
        };
      },
      delete() {
        return {
          where() {
            storedRows.length = 0;
            return Promise.resolve([]);
          }
        };
      }
    } as unknown as SorliviaDb;

    const fakeFetch = vi
      .fn()
      // 1. Troca de code por access_token + refresh_token
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          access_token: 'ya29.test-access-token',
          refresh_token: '1//test-refresh-token',
          expires_in: 3600,
          scope:
            'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/userinfo.email'
        })
      })
      // 2. Userinfo email
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ email: 'agenda@clinica.com.br' })
      })
      // 3. Listagem de eventos Google Calendar v3
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            {
              id: 'evt-google-1',
              summary: 'Reunião Equipe',
              status: 'confirmed',
              start: { dateTime: '2026-12-28T13:00:00.000Z' },
              end: { dateTime: '2026-12-28T14:00:00.000Z' },
              htmlLink: 'https://calendar.google.com/event?eid=1'
            }
          ]
        })
      });

    const service = new GoogleCalendarService(fakeDb, {
      clientId: 'google-client-id',
      clientSecret: 'google-client-secret',
      redirectUri: 'http://localhost:3001/api/integrations/google/callback',
      stateSecret: 'test-state-secret',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    const authUrl = service.getAuthUrl('clinic-1');
    expect(authUrl).toContain('accounts.google.com/o/oauth2/v2/auth');
    expect(authUrl).toContain('access_type=offline');
    const state = new URL(authUrl).searchParams.get('state');
    expect(state).toBeTruthy();

    const cbResult = await service.handleOAuthCallback('auth-code-123', state!);
    expect(cbResult.clinicId).toBe('clinic-1');
    expect(cbResult.googleAccountEmail).toBe('agenda@clinica.com.br');
    expect(storedRows).toHaveLength(1);
    expect(String(storedRows[0].accessTokenEncrypted)).not.toContain('ya29.test-access-token');
    expect(service.decryptSecret(String(storedRows[0].accessTokenEncrypted))).toBe(
      'ya29.test-access-token'
    );

    const busy = await service.listBusyIntervals(
      'clinic-1',
      '2026-12-28T00:00:00.000Z',
      '2026-12-29T00:00:00.000Z'
    );
    expect(busy).toHaveLength(1);
    expect(busy[0]).toEqual({
      startsAtMs: Date.parse('2026-12-28T13:00:00.000Z'),
      endsAtMs: Date.parse('2026-12-28T14:00:00.000Z')
    });
  });

  it('rejeita handleOAuthCallback quando tokenJson.scope não inclui calendar.events e não salva conexão', async () => {
    const insertSpy = vi.fn();
    const fakeDb = {
      select() {
        return {
          from() {
            return {
              where() {
                return {
                  limit() {
                    return Promise.resolve([]);
                  }
                };
              }
            };
          }
        };
      },
      insert: insertSpy
    } as unknown as SorliviaDb;

    const fakeFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        access_token: 'ya29.partial-token',
        refresh_token: '1//partial-refresh',
        expires_in: 3600,
        scope: 'openid email https://www.googleapis.com/auth/userinfo.email'
      })
    });

    const service = new GoogleCalendarService(fakeDb, {
      clientId: 'google-client-id',
      clientSecret: 'google-client-secret',
      redirectUri: 'http://localhost:3001/api/integrations/google/callback',
      stateSecret: 'test-state-secret',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    const state = new URL(service.getAuthUrl('clinic-1')).searchParams.get('state')!;

    await expect(service.handleOAuthCallback('auth-code-partial', state)).rejects.toThrow(
      'Você precisa marcar as caixas de permissão do Google Agenda na tela do Google para permitir a sincronização. Tente conectar novamente e clique em Selecionar tudo.'
    );
    expect(insertSpy).not.toHaveBeenCalled();
  });

  it('registra console.warn sem vazar tokens quando listEvents ou createEventForAppointment recebem 403', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const serviceForCrypto = new GoogleCalendarService({} as unknown as SorliviaDb, {
      clientId: 'google-client-id',
      clientSecret: 'google-client-secret',
      stateSecret: 'test-state-secret'
    });

    const storedRow = {
      id: 'int-403',
      clinicId: 'clinic-1',
      calendarId: 'primary',
      syncEnabled: true,
      accessTokenEncrypted: serviceForCrypto.encryptSecret('ya29.secret-token-never-log'),
      refreshTokenEncrypted: serviceForCrypto.encryptSecret('1//secret-refresh'),
      tokenExpiresAt: new Date(Date.now() + 3600_000)
    };

    const fakeDb = {
      select() {
        return {
          from() {
            return {
              where() {
                return {
                  limit() {
                    return Promise.resolve([storedRow]);
                  }
                };
              }
            };
          }
        };
      }
    } as unknown as SorliviaDb;

    const fakeFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: { message: 'Insufficient Permission' } })
    });

    const service = new GoogleCalendarService(fakeDb, {
      clientId: 'google-client-id',
      clientSecret: 'google-client-secret',
      stateSecret: 'test-state-secret',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    const events = await service.listEvents(
      'clinic-1',
      '2026-12-28T00:00:00.000Z',
      '2026-12-29T00:00:00.000Z'
    );
    expect(events).toEqual([]);

    const createdId = await service.createEventForAppointment({
      clinicId: 'clinic-1',
      specialty: 'Avaliação Geral',
      patientDisplayName: 'Igor Anthony',
      professionalName: 'Dra. Ana Paula',
      startsAtIso: '2026-12-28T13:00:00.000Z',
      endsAtIso: '2026-12-28T13:45:00.000Z'
    });
    expect(createdId).toBeNull();

    expect(warnSpy).toHaveBeenCalledTimes(2);
    const loggedMessages = warnSpy.mock.calls.map((c) => String(c[0])).join('\n');
    expect(loggedMessages).toContain('403');
    expect(loggedMessages).not.toContain('ya29.secret-token-never-log');
    expect(loggedMessages).not.toContain('Igor Anthony');

    warnSpy.mockRestore();
  });

  it('reconcileAppointmentsFromGoogle cancela eventos 404/410/cancelled, reagenda mudanças > 60s e ignora erro 500 transitório', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const serviceForCrypto = new GoogleCalendarService({} as unknown as SorliviaDb, {
      clientId: 'google-client-id',
      clientSecret: 'google-client-secret',
      stateSecret: 'test-state-secret'
    });

    const integrationRow = {
      id: 'int-sync-1',
      clinicId: 'clinic-1',
      calendarId: 'primary',
      syncEnabled: true,
      accessTokenEncrypted: serviceForCrypto.encryptSecret('ya29.sync-token'),
      refreshTokenEncrypted: serviceForCrypto.encryptSecret('1//sync-refresh'),
      tokenExpiresAt: new Date(Date.now() + 3600_000)
    };

    const confirmedRows = [
      {
        id: 'appt-404',
        clinicId: 'clinic-1',
        patientId: 'patient-1',
        status: 'CONFIRMADO',
        googleEventId: 'evt-404',
        startsAt: new Date('2026-12-30T13:00:00.000Z'),
        endsAt: new Date('2026-12-30T13:45:00.000Z')
      },
      {
        id: 'appt-cancelled-json',
        clinicId: 'clinic-1',
        patientId: 'patient-2',
        status: 'CONFIRMADO',
        googleEventId: 'evt-cancelled',
        startsAt: new Date('2026-12-30T14:00:00.000Z'),
        endsAt: new Date('2026-12-30T14:45:00.000Z')
      },
      {
        id: 'appt-rescheduled',
        clinicId: 'clinic-1',
        patientId: 'patient-3',
        status: 'CONFIRMADO',
        googleEventId: 'evt-moved',
        startsAt: new Date('2026-12-30T15:00:00.000Z'),
        endsAt: new Date('2026-12-30T15:45:00.000Z')
      },
      {
        id: 'appt-500',
        clinicId: 'clinic-1',
        patientId: 'patient-4',
        status: 'CONFIRMADO',
        googleEventId: 'evt-500',
        startsAt: new Date('2026-12-30T16:00:00.000Z'),
        endsAt: new Date('2026-12-30T16:45:00.000Z')
      }
    ];

    const appointmentUpdates: Array<Record<string, unknown>> = [];
    const conversationUpdates: Array<Record<string, unknown>> = [];
    const integrationUpdates: Array<Record<string, unknown>> = [];
    const insertedAudits: Array<Record<string, unknown>> = [];
    let remainingConfirmedChecks = 0;

    const fakeDb = {
      select() {
        return {
          from(table: unknown) {
            return {
              where() {
                if (table === clinics) {
                  return {
                    limit: () => Promise.resolve([{ id: 'clinic-1' }])
                  };
                }
                if (table === clinicGoogleIntegrations) {
                  return {
                    limit: () => Promise.resolve([integrationRow])
                  };
                }
                if (table === appointments) {
                  return {
                    limit: () => {
                      remainingConfirmedChecks += 1;
                      if (remainingConfirmedChecks === 1) {
                        return Promise.resolve([]);
                      }
                      return Promise.resolve([{ id: 'appt-still-confirmed' }]);
                    },
                    then: (
                      onfulfilled?: (value: unknown[]) => unknown,
                      onrejected?: (reason: unknown) => unknown
                    ) => Promise.resolve(confirmedRows).then(onfulfilled, onrejected)
                  };
                }
                return Promise.resolve([]);
              }
            };
          }
        };
      },
      update(table: unknown) {
        return {
          set(vals: Record<string, unknown>) {
            return {
              where() {
                if (table === appointments) {
                  appointmentUpdates.push(vals);
                } else if (table === conversations) {
                  conversationUpdates.push(vals);
                } else if (table === clinicGoogleIntegrations) {
                  integrationUpdates.push(vals);
                }
                return Promise.resolve([]);
              }
            };
          }
        };
      },
      insert(table: unknown) {
        return {
          values(vals: Record<string, unknown>) {
            if (table === auditEvents) {
              insertedAudits.push(vals);
            }
            return Promise.resolve([]);
          }
        };
      }
    } as unknown as SorliviaDb;

    const fakeFetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({}) })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ status: 'cancelled' })
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'confirmed',
          start: { dateTime: '2026-12-30T17:00:00.000Z' },
          end: { dateTime: '2026-12-30T17:45:00.000Z' }
        })
      })
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });

    const service = new GoogleCalendarService(fakeDb, {
      clientId: 'google-client-id',
      clientSecret: 'google-client-secret',
      stateSecret: 'test-state-secret',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    const result = await service.reconcileAppointmentsFromGoogle('clinic-1');

    expect(result).toEqual({
      checked: 4,
      cancelled: 2,
      rescheduled: 1
    });

    expect(appointmentUpdates).toHaveLength(3);
    expect(appointmentUpdates[0]).toMatchObject({
      status: 'CANCELADO',
      notes: 'Cancelado via Google Agenda'
    });
    expect(appointmentUpdates[1]).toMatchObject({
      status: 'CANCELADO',
      notes: 'Cancelado via Google Agenda'
    });
    expect(appointmentUpdates[2]).toMatchObject({
      startsAt: new Date('2026-12-30T17:00:00.000Z'),
      endsAt: new Date('2026-12-30T17:45:00.000Z'),
      notes: 'Horário atualizado via Google Agenda'
    });

    expect(insertedAudits).toHaveLength(3);
    expect(insertedAudits[0]).toMatchObject({
      clinicId: 'clinic-1',
      actorType: 'SYSTEM',
      actorId: 'google-calendar-sync',
      action: 'APPOINTMENT_CANCELLED_FROM_GOOGLE',
      targetType: 'appointment',
      targetId: 'appt-404'
    });
    expect(insertedAudits[1]).toMatchObject({
      action: 'APPOINTMENT_CANCELLED_FROM_GOOGLE',
      targetId: 'appt-cancelled-json'
    });
    expect(insertedAudits[2]).toMatchObject({
      action: 'APPOINTMENT_RESCHEDULED_FROM_GOOGLE',
      targetId: 'appt-rescheduled'
    });

    expect(conversationUpdates).toHaveLength(1);
    expect(conversationUpdates[0]).toMatchObject({ state: 'QUALIFICACAO' });

    expect(integrationUpdates).toHaveLength(1);
    expect(integrationUpdates[0].lastSyncedAt).toBeInstanceOf(Date);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0][0])).toContain('500');

    warnSpy.mockRestore();
  });

  it('reconcileAppointmentsFromGoogle lança ClinicNotFoundError quando clinicId não existe', async () => {
    const fakeDb = {
      select() {
        return {
          from() {
            return {
              where() {
                return {
                  limit: () => Promise.resolve([])
                };
              }
            };
          }
        };
      }
    } as unknown as SorliviaDb;

    const service = new GoogleCalendarService(fakeDb, {
      clientId: 'google-client-id',
      clientSecret: 'google-client-secret',
      stateSecret: 'test-state-secret'
    });

    await expect(
      service.reconcileAppointmentsFromGoogle('00000000-0000-4000-8000-000000000000')
    ).rejects.toBeInstanceOf(ClinicNotFoundError);
  });
});
