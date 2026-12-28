import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { MetaInboundMessageJob } from '../../src/Interfaces/WebhookQueuePublisher.js';
import { buildServer } from '../../src/server.js';

describe('MetaWebhookRoutes & CalendarFeedRoutes', () => {
  const appSecret = 'test-meta-secret';
  const verifyToken = 'test-verify-token';

  function signPayload(body: unknown): { payload: string; signature: string } {
    const payload = JSON.stringify(body);
    const signature = `sha256=${crypto
      .createHmac('sha256', appSecret)
      .update(Buffer.from(payload, 'utf8'))
      .digest('hex')}`;
    return { payload, signature };
  }

  it('responde challenge na verificação GET /webhooks/meta', async () => {
    const app = await buildServer({
      metaVerifyToken: verifyToken,
      metaAppSecret: appSecret,
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      loggerLevel: 'silent'
    });

    const response = await app.inject({
      method: 'GET',
      url: `/webhooks/meta?hub.mode=subscribe&hub.verify_token=${verifyToken}&hub.challenge=12345`
    });

    expect(response.statusCode).toBe(200);
    expect(response.body).toBe('12345');
    await app.close();
  });

  it('filtra eventos de status e enfileira apenas mensagens reais no BullMQ', async () => {
    const enqueued: MetaInboundMessageJob[] = [];
    const app = await buildServer({
      metaVerifyToken: verifyToken,
      metaAppSecret: appSecret,
      webhookPublisher: {
        enqueueInboundMessage: async (job) => {
          enqueued.push(job);
        }
      },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      loggerLevel: 'silent'
    });

    const statusBody = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'phone-123' },
                statuses: [{ id: 'wamid.status.1', status: 'delivered' }]
              }
            }
          ]
        }
      ]
    };
    const signedStatus = signPayload(statusBody);
    const statusRes = await app.inject({
      method: 'POST',
      url: '/webhooks/meta',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': signedStatus.signature
      },
      payload: signedStatus.payload
    });

    expect(statusRes.statusCode).toBe(200);
    expect(statusRes.json()).toEqual({ received: true, enqueued: 0, ignoredStatuses: 1 });
    expect(enqueued).toHaveLength(0);

    const msgBody = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'phone-123' },
                messages: [
                  {
                    id: 'wamid.msg.1',
                    from: '5511999998888',
                    type: 'text',
                    timestamp: '1766700000',
                    text: { body: 'Quero agendar implante' }
                  }
                ]
              }
            }
          ]
        }
      ]
    };
    const signedMsg = signPayload(msgBody);
    const msgRes = await app.inject({
      method: 'POST',
      url: '/webhooks/meta',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': signedMsg.signature
      },
      payload: signedMsg.payload
    });

    expect(msgRes.statusCode).toBe(200);
    expect(msgRes.json()).toEqual({ received: true, enqueued: 1, ignoredStatuses: 0 });
    expect(enqueued).toHaveLength(1);
    expect(enqueued[0].wamid).toBe('wamid.msg.1');

    await app.close();
  });

  it('rejeita POST /webhooks/meta com assinatura HMAC inválida', async () => {
    const app = await buildServer({
      metaVerifyToken: verifyToken,
      metaAppSecret: appSecret,
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      loggerLevel: 'silent'
    });

    const res = await app.inject({
      method: 'POST',
      url: '/webhooks/meta',
      headers: {
        'content-type': 'application/json',
        'x-hub-signature-256': 'sha256=invalida'
      },
      payload: JSON.stringify({ object: 'whatsapp_business_account' })
    });

    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('retorna feed .ics quando token do profissional é válido', async () => {
    const app = await buildServer({
      metaVerifyToken: verifyToken,
      metaAppSecret: appSecret,
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: {
        findByCalendarToken: vi.fn().mockResolvedValue({
          clinicName: 'Clínica Sorlivia Demo',
          professionalName: 'Dra. Ana Beatriz Silva',
          appointments: [
            {
              id: 'appt-99',
              clinicId: 'clinic-1',
              professionalId: 'prof-2',
              professionalName: 'Dra. Ana Beatriz Silva',
              patientDisplayName: 'Carla M.',
              specialty: 'Avaliação Lentes',
              startsAtIso: '2026-12-27T13:00:00.000Z',
              endsAtIso: '2026-12-27T13:45:00.000Z',
              status: 'CONFIRMADO'
            }
          ]
        })
      },
      loggerLevel: 'silent'
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/calendar-feed/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.ics'
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/calendar');
    expect(res.body).toContain('SUMMARY:Avaliação Lentes - Carla M.');
    await app.close();
  });
});
