import { ClinicNotFoundError } from '@sorlivia/adapters';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { PanelError } from '../Errors/PanelError.js';
import { getPgErrorCode, isValidUuid } from '../Http/UuidValidator.js';
import type { PanelService } from '../Interfaces/PanelService.js';
import {
  assertClinicAccess,
  requireAuthUser,
  resolveAuthorizedClinicId
} from '../Security/AuthMiddleware.js';
import type { AuthTokenService } from '../Security/AuthTokenService.js';

export interface PanelRoutesOptions {
  publicApiUrl: string;
  tokenService: AuthTokenService;
}

function resolveClinicIdHeader(
  queryClinicId?: string,
  headerClinicId?: string | string[]
): string | undefined {
  if (queryClinicId?.trim()) return queryClinicId.trim();
  if (typeof headerClinicId === 'string' && headerClinicId.trim()) return headerClinicId.trim();
  if (Array.isArray(headerClinicId) && headerClinicId[0]?.trim()) return headerClinicId[0].trim();
  return undefined;
}

function handlePanelError(reply: FastifyReply, error: unknown, fallbackMessage: string) {
  if (error instanceof PanelError) {
    return reply.code(error.statusCode).send({ error: error.message });
  }
  if (error instanceof ClinicNotFoundError) {
    return reply.code(404).send({ error: error.message });
  }
  if (getPgErrorCode(error) === '22P02') {
    return reply.code(400).send({ error: 'Identificador inválido.' });
  }
  return reply.code(500).send({ error: fallbackMessage });
}

export async function registerPanelRoutes(
  app: FastifyInstance,
  service: PanelService,
  options: PanelRoutesOptions
): Promise<void> {
  const { tokenService } = options;

  app.get<{ Querystring: { clinicId?: string } }>('/api/panel/inbox', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user) return;
    const requestedClinicId = resolveClinicIdHeader(
      request.query.clinicId,
      request.headers['x-clinic-id']
    );
    if (requestedClinicId && !isValidUuid(requestedClinicId)) {
      return reply.code(400).send({ error: 'Identificador de clínica inválido.' });
    }
    const scope = resolveAuthorizedClinicId(user, requestedClinicId, reply);
    if (!scope.ok) return;

    try {
      const data = await service.getInbox(scope.clinicId);
      return reply.code(200).send(data);
    } catch (error) {
      request.log.error(error, 'Erro ao carregar Inbox do painel');
      return handlePanelError(reply, error, 'Erro interno ao carregar Inbox.');
    }
  });

  app.post<{ Params: { id: string } }>(
    '/api/panel/conversations/:id/takeover',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user) return;
      if (!isValidUuid(request.params.id)) {
        return reply.code(400).send({ error: 'Identificador de conversa inválido.' });
      }
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getConversationClinicId(request.params.id);
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const result = await service.takeoverConversation(request.params.id);
        return reply.code(200).send(result);
      } catch (error) {
        request.log.error(error, 'Erro ao assumir conversa');
        return handlePanelError(reply, error, 'Erro interno ao assumir conversa.');
      }
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/panel/conversations/:id/release',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user) return;
      if (!isValidUuid(request.params.id)) {
        return reply.code(400).send({ error: 'Identificador de conversa inválido.' });
      }
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getConversationClinicId(request.params.id);
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const result = await service.releaseConversation(request.params.id);
        return reply.code(200).send(result);
      } catch (error) {
        request.log.error(error, 'Erro ao devolver conversa para a IA');
        return handlePanelError(reply, error, 'Erro interno ao devolver conversa.');
      }
    }
  );

  app.post<{ Params: { id: string }; Body: { text?: string } }>(
    '/api/panel/conversations/:id/reply',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user) return;
      if (!isValidUuid(request.params.id)) {
        return reply.code(400).send({ error: 'Identificador de conversa inválido.' });
      }
      const text = (request.body?.text ?? '').trim();
      if (!text) {
        return reply.code(400).send({ error: 'Campo "text" é obrigatório.' });
      }
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getConversationClinicId(request.params.id);
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const result = await service.replyAsHuman(request.params.id, text);
        return reply.code(200).send(result);
      } catch (error) {
        request.log.error(error, 'Erro ao enviar resposta humana');
        return handlePanelError(reply, error, 'Erro interno ao enviar resposta humana.');
      }
    }
  );

  app.get<{ Querystring: { clinicId?: string } }>(
    '/api/panel/appointments',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user) return;
      const requestedClinicId = resolveClinicIdHeader(
        request.query.clinicId,
        request.headers['x-clinic-id']
      );
      if (requestedClinicId && !isValidUuid(requestedClinicId)) {
        return reply.code(400).send({ error: 'Identificador de clínica inválido.' });
      }
      const scope = resolveAuthorizedClinicId(user, requestedClinicId, reply);
      if (!scope.ok) return;

      try {
        const data = await service.getAppointments(scope.clinicId);
        return reply.code(200).send(data);
      } catch (error) {
        request.log.error(error, 'Erro ao listar agendamentos');
        return handlePanelError(reply, error, 'Erro interno ao listar agendamentos.');
      }
    }
  );

  app.get<{ Querystring: { clinicId?: string } }>(
    '/api/panel/professionals',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user) return;
      const requestedClinicId = resolveClinicIdHeader(
        request.query.clinicId,
        request.headers['x-clinic-id']
      );
      if (requestedClinicId && !isValidUuid(requestedClinicId)) {
        return reply.code(400).send({ error: 'Identificador de clínica inválido.' });
      }
      const scope = resolveAuthorizedClinicId(user, requestedClinicId, reply);
      if (!scope.ok) return;

      try {
        const data = await service.getProfessionals(options.publicApiUrl, scope.clinicId);
        if (!data) {
          return reply.code(200).send({ seeded: false, clinic: null, professionals: [] });
        }
        return reply.code(200).send({ seeded: true, ...data });
      } catch (error) {
        request.log.error(error, 'Erro ao listar profissionais');
        return handlePanelError(reply, error, 'Erro interno ao listar profissionais.');
      }
    }
  );
}
