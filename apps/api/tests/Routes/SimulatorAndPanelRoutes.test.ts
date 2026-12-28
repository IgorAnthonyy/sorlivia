import { ClinicNotFoundError } from '@sorlivia/adapters';
import { describe, expect, it, vi } from 'vitest';
import { AuthTokenService } from '../../src/Security/AuthTokenService.js';
import { buildServer } from '../../src/server.js';

const CLINIC_1_ID = '11111111-1111-4111-8111-111111111111';
const CLINIC_OTHER_ID = '22222222-2222-4222-8222-222222222222';
const CONV_1_ID = '33333333-3333-4333-8333-333333333333';
const CONV_OTHER_ID = '44444444-4444-4444-8444-444444444444';

const tokenService = new AuthTokenService('test-sim-secret');
const adminToken = tokenService.signToken({
  userId: '55555555-5555-4555-8555-555555555555',
  email: 'admin@sorlivia.com',
  fullName: 'Gestor Sorlivia',
  role: 'SORLIVIA_ADMIN',
  clinicId: null
});
const managerToken = tokenService.signToken({
  userId: '66666666-6666-4666-8666-666666666666',
  email: 'gestor@sorlivia.com',
  fullName: 'Gestor Demo',
  role: 'CLINIC_MANAGER',
  clinicId: CLINIC_1_ID
});

describe('SimulatorRoutes & PanelRoutes', () => {
  it('processa mensagem no simulador, bloqueia cross-tenant 403 e permite resetar conversa', async () => {
    const sendMessage = vi.fn().mockResolvedValue({
      snapshot: {
        phone: '5511999990001',
        patientName: 'Teste',
        conversationId: CONV_1_ID,
        state: 'TRANSBORDO_HUMANO',
        aiPaused: true,
        handoffPriority: 'P0',
        handoffReason: 'Urgência clínica',
        summary: 'Dor forte',
        messages: [],
        appointments: []
      }
    });
    const resetConversation = vi.fn().mockResolvedValue({ reset: true });

    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      authTokenService: tokenService,
      simulatorService: {
        sendMessage,
        getConversationByPhone: vi.fn(),
        resetConversation
      },
      loggerLevel: 'silent'
    });

    const headers = { authorization: `Bearer ${managerToken}` };

    const forbiddenRes = await app.inject({
      method: 'POST',
      url: '/api/simulator/messages',
      headers,
      payload: {
        clinicId: CLINIC_OTHER_ID,
        phone: '5511999990001',
        kind: 'text',
        text: 'Olá'
      }
    });
    expect(forbiddenRes.statusCode).toBe(403);

    const msgRes = await app.inject({
      method: 'POST',
      url: '/api/simulator/messages',
      headers,
      payload: {
        phone: '5511999990001',
        kind: 'text',
        text: 'Dor forte e inchaço'
      }
    });

    expect(msgRes.statusCode).toBe(200);
    expect(msgRes.json().snapshot.handoffPriority).toBe('P0');
    expect(sendMessage).toHaveBeenCalledTimes(1);

    const resetRes = await app.inject({
      method: 'POST',
      url: '/api/simulator/reset',
      headers,
      payload: { phone: '5511999990001' }
    });

    expect(resetRes.statusCode).toBe(200);
    expect(resetRes.json()).toEqual({ reset: true });
    await app.close();
  });

  it('permite assumir, responder como humano e devolver conversa à IA no painel', async () => {
    const takeoverConversation = vi
      .fn()
      .mockResolvedValue({ id: CONV_1_ID, aiPaused: true, state: 'EM_ATENDIMENTO_HUMANO' });
    const replyAsHuman = vi.fn().mockResolvedValue({ messageId: 'msg-99', aiPaused: true });
    const releaseConversation = vi
      .fn()
      .mockResolvedValue({ id: CONV_1_ID, aiPaused: false, state: 'QUALIFICACAO' });

    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      authTokenService: tokenService,
      panelService: {
        getInbox: vi
          .fn()
          .mockResolvedValue({ clinicId: CLINIC_1_ID, clinicName: 'Demo', seeded: true, conversations: [] }),
        takeoverConversation,
        releaseConversation,
        replyAsHuman,
        getAppointments: vi.fn().mockResolvedValue({ timezone: 'America/Sao_Paulo', appointments: [] }),
        getProfessionals: vi.fn().mockResolvedValue(null),
        getConversationClinicId: vi.fn().mockResolvedValue(CLINIC_1_ID)
      },
      loggerLevel: 'silent'
    });

    const headers = { authorization: `Bearer ${managerToken}` };

    const takeRes = await app.inject({
      method: 'POST',
      url: `/api/panel/conversations/${CONV_1_ID}/takeover`,
      headers
    });
    expect(takeRes.statusCode).toBe(200);
    expect(takeRes.json().aiPaused).toBe(true);

    const replyRes = await app.inject({
      method: 'POST',
      url: `/api/panel/conversations/${CONV_1_ID}/reply`,
      headers,
      payload: { text: 'Olá, aqui é a recepção! Já vou te encaixar hoje.' }
    });
    expect(replyRes.statusCode).toBe(200);
    expect(replyRes.json()).toEqual({ messageId: 'msg-99', aiPaused: true });

    const relRes = await app.inject({
      method: 'POST',
      url: `/api/panel/conversations/${CONV_1_ID}/release`,
      headers
    });
    expect(relRes.statusCode).toBe(200);
    expect(relRes.json().aiPaused).toBe(false);

    await app.close();
  });

  it('bloqueia anti-IDOR (403) quando CLINIC_MANAGER tenta takeover, release ou reply em conversa de outra clínica', async () => {
    const takeoverConversation = vi.fn();
    const releaseConversation = vi.fn();
    const replyAsHuman = vi.fn();

    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      authTokenService: tokenService,
      panelService: {
        getInbox: vi.fn(),
        takeoverConversation,
        releaseConversation,
        replyAsHuman,
        getAppointments: vi.fn(),
        getProfessionals: vi.fn(),
        getConversationClinicId: vi.fn().mockResolvedValue(CLINIC_OTHER_ID)
      },
      loggerLevel: 'silent'
    });

    const headers = { authorization: `Bearer ${managerToken}` };

    const [takeRes, relRes, replyRes] = await Promise.all([
      app.inject({ method: 'POST', url: `/api/panel/conversations/${CONV_OTHER_ID}/takeover`, headers }),
      app.inject({ method: 'POST', url: `/api/panel/conversations/${CONV_OTHER_ID}/release`, headers }),
      app.inject({
        method: 'POST',
        url: `/api/panel/conversations/${CONV_OTHER_ID}/reply`,
        headers,
        payload: { text: 'Tentativa cross-tenant' }
      })
    ]);

    expect(takeRes.statusCode).toBe(403);
    expect(relRes.statusCode).toBe(403);
    expect(replyRes.statusCode).toBe(403);
    expect(takeoverConversation).not.toHaveBeenCalled();
    expect(releaseConversation).not.toHaveBeenCalled();
    expect(replyAsHuman).not.toHaveBeenCalled();

    await app.close();
  });

  it('retorna 400 para UUIDs inválidos, 404 para token .ics inválido e 404 quando clinicId não existe', async () => {
    const findByCalendarToken = vi.fn();
    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken },
      authTokenService: tokenService,
      panelService: {
        getInbox: vi.fn().mockRejectedValue(new ClinicNotFoundError()),
        takeoverConversation: vi.fn(),
        releaseConversation: vi.fn(),
        replyAsHuman: vi.fn(),
        getAppointments: vi.fn(),
        getProfessionals: vi.fn(),
        getConversationClinicId: vi.fn()
      },
      simulatorService: {
        sendMessage: vi.fn().mockRejectedValue(new ClinicNotFoundError()),
        getConversationByPhone: vi.fn(),
        resetConversation: vi.fn()
      },
      loggerLevel: 'silent'
    });

    const icsRes = await app.inject({
      method: 'GET',
      url: '/api/calendar-feed/not-a-uuid.ics'
    });
    expect(icsRes.statusCode).toBe(404);
    expect(icsRes.json()).toEqual({ error: 'Calendar feed not found or revoked' });
    expect(findByCalendarToken).not.toHaveBeenCalled();

    const adminHeaders = { authorization: `Bearer ${adminToken}` };

    const invalidConvRes = await app.inject({
      method: 'POST',
      url: '/api/panel/conversations/not-a-uuid/takeover',
      headers: adminHeaders
    });
    expect(invalidConvRes.statusCode).toBe(400);

    const notFoundInboxRes = await app.inject({
      method: 'GET',
      url: `/api/panel/inbox?clinicId=${CLINIC_OTHER_ID}`,
      headers: adminHeaders
    });
    expect(notFoundInboxRes.statusCode).toBe(404);

    const notFoundSimRes = await app.inject({
      method: 'POST',
      url: '/api/simulator/messages',
      headers: adminHeaders,
      payload: {
        clinicId: CLINIC_OTHER_ID,
        phone: '5511999990001',
        kind: 'text',
        text: 'Olá'
      }
    });
    expect(notFoundSimRes.statusCode).toBe(404);

    await app.close();
  });
});
