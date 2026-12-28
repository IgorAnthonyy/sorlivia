import { ClinicNotFoundError } from '@sorlivia/adapters';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { getPgErrorCode, isValidUuid } from '../Http/UuidValidator.js';
import type { SimulatorService } from '../Interfaces/SimulatorService.js';
import { requireAuthUser, resolveAuthorizedClinicId } from '../Security/AuthMiddleware.js';
import type { AuthTokenService } from '../Security/AuthTokenService.js';

interface SendSimulatorMessageBody {
  clinicId?: string;
  phone?: string;
  patientName?: string;
  kind?: 'text' | 'audio' | 'image';
  text?: string;
  mediaBase64?: string;
  mimeType?: string;
}

interface ResetSimulatorBody {
  clinicId?: string;
  phone?: string;
}

function resolveClinicIdHeader(header: string | string[] | undefined): string | undefined {
  if (typeof header === 'string' && header.trim()) return header.trim();
  if (Array.isArray(header) && header[0]?.trim()) return header[0].trim();
  return undefined;
}

function handleSimulatorError(reply: FastifyReply, error: unknown, fallbackMessage: string) {
  if (error instanceof ClinicNotFoundError) {
    return reply.code(404).send({ error: error.message });
  }
  if (getPgErrorCode(error) === '22P02') {
    return reply.code(400).send({ error: 'Identificador inválido.' });
  }
  return reply.code(500).send({ error: fallbackMessage });
}

export async function registerSimulatorRoutes(
  app: FastifyInstance,
  service: SimulatorService,
  tokenService: AuthTokenService
): Promise<void> {
  app.post<{ Body: SendSimulatorMessageBody }>('/api/simulator/messages', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user) return;

    const body = request.body ?? {};
    const phone = (body.phone ?? '').trim();
    const kind = body.kind ?? 'text';
    const requestedClinicId =
      body.clinicId?.trim() || resolveClinicIdHeader(request.headers['x-clinic-id']);
    if (requestedClinicId && !isValidUuid(requestedClinicId)) {
      return reply.code(400).send({ error: 'Identificador de clínica inválido.' });
    }
    const scope = resolveAuthorizedClinicId(user, requestedClinicId, reply);
    if (!scope.ok) return;

    if (!phone) {
      return reply.code(400).send({ error: 'Campo "phone" é obrigatório.' });
    }

    if (kind === 'text' && !(body.text ?? '').trim()) {
      return reply.code(400).send({ error: 'Campo "text" é obrigatório para mensagens de texto.' });
    }

    if ((kind === 'audio' || kind === 'image') && !body.mediaBase64) {
      return reply
        .code(400)
        .send({ error: `Campo "mediaBase64" é obrigatório para mensagens do tipo "${kind}".` });
    }

    try {
      const result = await service.sendMessage({
        clinicId: scope.clinicId,
        phone,
        patientName: body.patientName,
        kind,
        text: body.text,
        mediaBase64: body.mediaBase64,
        mimeType: body.mimeType
      });
      return reply.code(200).send(result);
    } catch (error) {
      request.log.error(error, 'Erro ao processar mensagem no Simulador WhatsApp');
      return handleSimulatorError(reply, error, 'Erro interno ao processar mensagem.');
    }
  });

  app.get<{ Params: { phone: string }; Querystring: { clinicId?: string } }>(
    '/api/simulator/conversations/:phone',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user) return;

      const requestedClinicId =
        request.query.clinicId?.trim() || resolveClinicIdHeader(request.headers['x-clinic-id']);
      if (requestedClinicId && !isValidUuid(requestedClinicId)) {
        return reply.code(400).send({ error: 'Identificador de clínica inválido.' });
      }
      const scope = resolveAuthorizedClinicId(user, requestedClinicId, reply);
      if (!scope.ok) return;

      try {
        const snapshot = await service.getConversationByPhone(
          request.params.phone,
          scope.clinicId
        );
        return reply.code(200).send(snapshot);
      } catch (error) {
        request.log.error(error, 'Erro ao buscar conversa no Simulador');
        return handleSimulatorError(reply, error, 'Erro interno ao buscar conversa.');
      }
    }
  );

  app.post<{ Body: ResetSimulatorBody }>('/api/simulator/reset', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user) return;

    const phone = (request.body?.phone ?? '').trim();
    const requestedClinicId =
      request.body?.clinicId?.trim() || resolveClinicIdHeader(request.headers['x-clinic-id']);
    if (requestedClinicId && !isValidUuid(requestedClinicId)) {
      return reply.code(400).send({ error: 'Identificador de clínica inválido.' });
    }
    const scope = resolveAuthorizedClinicId(user, requestedClinicId, reply);
    if (!scope.ok) return;

    if (!phone) {
      return reply.code(400).send({ error: 'Campo "phone" é obrigatório.' });
    }

    try {
      const result = await service.resetConversation(phone, scope.clinicId);
      return reply.code(200).send(result);
    } catch (error) {
      request.log.error(error, 'Erro ao resetar conversa no Simulador');
      return handleSimulatorError(reply, error, 'Erro interno ao resetar conversa.');
    }
  });
}
