import type { FastifyInstance } from 'fastify';
import type { WebhookQueuePublisher } from '../Interfaces/WebhookQueuePublisher.js';
import { MetaSignatureVerifier } from '../Security/MetaSignatureVerifier.js';

interface MetaWebhookQuery {
  'hub.mode'?: string;
  'hub.verify_token'?: string;
  'hub.challenge'?: string;
}

interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    changes?: Array<{
      field?: string;
      value?: {
        metadata?: { phone_number_id?: string };
        statuses?: unknown[];
        messages?: Array<{
          id?: string;
          from?: string;
          type?: string;
          timestamp?: string;
          text?: { body?: string };
          audio?: { id?: string };
          image?: { id?: string };
          document?: { id?: string };
        }>;
      };
    }>;
  }>;
}

export interface MetaWebhookRoutesDeps {
  verifyToken: string;
  appSecret: string;
  publisher: WebhookQueuePublisher;
  signatureVerifier?: MetaSignatureVerifier;
}

export async function registerMetaWebhookRoutes(
  app: FastifyInstance,
  deps: MetaWebhookRoutesDeps
): Promise<void> {
  const verifier = deps.signatureVerifier ?? new MetaSignatureVerifier();

  app.get<{ Querystring: MetaWebhookQuery }>('/webhooks/meta', async (request, reply) => {
    const mode = request.query['hub.mode'];
    const token = request.query['hub.verify_token'];
    const challenge = request.query['hub.challenge'];

    if (mode === 'subscribe' && token === deps.verifyToken && challenge) {
      return reply.code(200).type('text/plain').send(challenge);
    }

    return reply.code(403).send({ error: 'Forbidden' });
  });

  app.post('/webhooks/meta', async (request, reply) => {
    const rawBody = request.rawBodyBuffer;
    const signature = request.headers['x-hub-signature-256'];
    const signatureHeader = Array.isArray(signature) ? signature[0] : signature;

    if (!rawBody || !verifier.verify(rawBody, signatureHeader, deps.appSecret)) {
      request.log.warn('Assinatura X-Hub-Signature-256 inválida no webhook da Meta.');
      return reply.code(401).send({ error: 'Invalid signature' });
    }

    const payload = request.body as MetaWebhookPayload;
    let enqueuedCount = 0;
    let ignoredStatusesCount = 0;

    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        if (!value) {
          continue;
        }

        if (Array.isArray(value.statuses) && value.statuses.length > 0 && !value.messages?.length) {
          ignoredStatusesCount += value.statuses.length;
          continue;
        }

        const phoneNumberId = value.metadata?.phone_number_id;
        if (!phoneNumberId || !Array.isArray(value.messages)) {
          continue;
        }

        for (const msg of value.messages) {
          if (!msg.id || !msg.from || !msg.type) {
            continue;
          }

          await deps.publisher.enqueueInboundMessage({
            phoneNumberId,
            wamid: msg.id,
            fromPhone: msg.from,
            messageType: msg.type,
            textBody: msg.text?.body,
            mediaId: msg.audio?.id ?? msg.image?.id ?? msg.document?.id,
            timestamp: msg.timestamp ?? String(Math.floor(Date.now() / 1000)),
            rawMessage: msg as unknown as Record<string, unknown>
          });
          enqueuedCount += 1;
        }
      }
    }

    return reply.code(200).send({
      received: true,
      enqueued: enqueuedCount,
      ignoredStatuses: ignoredStatusesCount
    });
  });
}
