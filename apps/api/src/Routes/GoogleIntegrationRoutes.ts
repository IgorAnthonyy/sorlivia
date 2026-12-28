import { ClinicNotFoundError } from '@sorlivia/adapters';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { getPgErrorCode, isValidUuid } from '../Http/UuidValidator.js';
import type { GoogleCalendarIntegrationService } from '../Interfaces/GoogleCalendarIntegrationService.js';
import { requireAuthUser, resolveAuthorizedClinicId } from '../Security/AuthMiddleware.js';
import type { AuthTokenService } from '../Security/AuthTokenService.js';

export interface GoogleIntegrationRoutesOptions {
  tokenService: AuthTokenService;
  appWebUrl: string;
}

function requireValidClinicId(clinicId: string | undefined, reply: FastifyReply): clinicId is string {
  if (!clinicId) {
    reply.code(400).send({ error: 'Informe clinicId.' });
    return false;
  }
  if (!isValidUuid(clinicId)) {
    reply.code(400).send({ error: 'Identificador de clínica inválido.' });
    return false;
  }
  return true;
}

function handleGoogleError(reply: FastifyReply, error: unknown, fallbackMessage: string) {
  if (error instanceof ClinicNotFoundError) {
    return reply.code(404).send({ error: error.message });
  }
  if (getPgErrorCode(error) === '22P02') {
    return reply.code(400).send({ error: 'Identificador de clínica inválido.' });
  }
  return reply.code(500).send({ error: fallbackMessage });
}

export async function registerGoogleIntegrationRoutes(
  app: FastifyInstance,
  service: GoogleCalendarIntegrationService,
  options: GoogleIntegrationRoutesOptions
): Promise<void> {
  const cleanWebUrl = options.appWebUrl.replace(/\/$/, '');

  app.get<{ Querystring: { clinicId?: string } }>(
    '/api/integrations/google/status',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, options.tokenService);
      if (!user) return;
      const scope = resolveAuthorizedClinicId(user, request.query.clinicId, reply);
      if (!scope.ok) return;
      if (!requireValidClinicId(scope.clinicId, reply)) return;

      try {
        const status = await service.getStatus(scope.clinicId);
        return reply.code(200).send(status);
      } catch (error) {
        return handleGoogleError(reply, error, 'Erro ao consultar status do Google Agenda.');
      }
    }
  );

  app.get<{ Querystring: { clinicId?: string } }>(
    '/api/integrations/google/auth-url',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, options.tokenService);
      if (!user) return;
      const scope = resolveAuthorizedClinicId(user, request.query.clinicId, reply);
      if (!scope.ok) return;
      if (!requireValidClinicId(scope.clinicId, reply)) return;

      try {
        const authUrl = service.getAuthUrl(scope.clinicId);
        return reply.code(200).send({ authUrl });
      } catch (error) {
        return reply.code(400).send({
          error: error instanceof Error ? error.message : 'Google OAuth não configurado.'
        });
      }
    }
  );

  app.get<{ Querystring: { code?: string; state?: string; error?: string } }>(
    '/api/integrations/google/callback',
    async (request, reply) => {
      const extractStateClinicId = (state?: string): string | null => {
        if (!state) return null;
        try {
          const [payload] = state.split('.');
          if (!payload) return null;
          const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
            clinicId?: unknown;
          };
          if (typeof parsed.clinicId === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(parsed.clinicId)) {
            return parsed.clinicId;
          }
          return null;
        } catch {
          return null;
        }
      };

      const buildErrorRedirect = (message: string, state?: string) => {
        const clinicId = extractStateClinicId(state);
        const basePath = clinicId
          ? `${cleanWebUrl}/clinica/${encodeURIComponent(clinicId)}/configuracoes`
          : `${cleanWebUrl}/`;
        return `${basePath}?google_error=${encodeURIComponent(message)}`;
      };

      if (request.query.error) {
        return reply.redirect(buildErrorRedirect(request.query.error, request.query.state));
      }
      if (!request.query.code || !request.query.state) {
        return reply.redirect(
          buildErrorRedirect('Parâmetros OAuth ausentes.', request.query.state)
        );
      }

      try {
        const result = await service.handleOAuthCallback(request.query.code, request.query.state);
        return reply.redirect(
          `${cleanWebUrl}/clinica/${encodeURIComponent(result.clinicId)}/configuracoes?google_connected=1`
        );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Falha ao conectar Google Agenda.';
        return reply.redirect(buildErrorRedirect(message, request.query.state));
      }
    }
  );

  app.get<{ Querystring: { clinicId?: string } }>(
    '/api/integrations/google/calendars',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, options.tokenService);
      if (!user) return;
      const scope = resolveAuthorizedClinicId(user, request.query.clinicId, reply);
      if (!scope.ok) return;
      if (!requireValidClinicId(scope.clinicId, reply)) return;

      try {
        const calendars = await service.listCalendars(scope.clinicId);
        return reply.code(200).send({ calendars });
      } catch (error) {
        return handleGoogleError(reply, error, 'Erro ao listar agendas do Google.');
      }
    }
  );

  app.patch<{
    Body: { clinicId?: string; calendarId?: string; calendarSummary?: string };
  }>('/api/integrations/google/select-calendar', async (request, reply) => {
    const user = requireAuthUser(request, reply, options.tokenService);
    if (!user) return;
    const scope = resolveAuthorizedClinicId(user, request.body?.clinicId, reply);
    if (!scope.ok) return;
    if (!requireValidClinicId(scope.clinicId, reply)) return;
    if (!request.body?.calendarId?.trim()) {
      return reply.code(400).send({ error: 'Informe clinicId e calendarId.' });
    }

    try {
      const status = await service.selectCalendar(
        scope.clinicId,
        request.body.calendarId,
        request.body.calendarSummary
      );
      return reply.code(200).send(status);
    } catch (error) {
      return reply.code(400).send({
        error: error instanceof Error ? error.message : 'Erro ao selecionar agenda do Google.'
      });
    }
  });

  app.delete<{ Querystring: { clinicId?: string } }>(
    '/api/integrations/google/disconnect',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, options.tokenService);
      if (!user) return;
      const scope = resolveAuthorizedClinicId(user, request.query.clinicId, reply);
      if (!scope.ok) return;
      if (!requireValidClinicId(scope.clinicId, reply)) return;

      try {
        await service.disconnect(scope.clinicId);
        return reply.code(200).send({ disconnected: true });
      } catch (error) {
        return handleGoogleError(reply, error, 'Erro ao desconectar Google Agenda.');
      }
    }
  );

  app.get<{ Querystring: { clinicId?: string; from?: string; to?: string } }>(
    '/api/integrations/google/events',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, options.tokenService);
      if (!user) return;
      const scope = resolveAuthorizedClinicId(user, request.query.clinicId, reply);
      if (!scope.ok) return;
      if (!requireValidClinicId(scope.clinicId, reply)) return;

      const now = new Date();
      const defaultFrom = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
      const defaultTo = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();

      try {
        const events = await service.listEvents(
          scope.clinicId,
          request.query.from ?? defaultFrom,
          request.query.to ?? defaultTo
        );
        return reply.code(200).send({ events });
      } catch (error) {
        return handleGoogleError(reply, error, 'Erro ao carregar eventos do Google Agenda.');
      }
    }
  );

  app.post<{
    Body?: { clinicId?: string };
    Querystring: { clinicId?: string };
  }>('/api/integrations/google/sync', async (request, reply) => {
    const user = requireAuthUser(request, reply, options.tokenService);
    if (!user) return;
    const requestedClinicId = request.body?.clinicId ?? request.query.clinicId;
    const scope = resolveAuthorizedClinicId(user, requestedClinicId, reply);
    if (!scope.ok) return;
    if (!requireValidClinicId(scope.clinicId, reply)) return;

    try {
      const result = await service.reconcileAppointmentsFromGoogle(scope.clinicId);
      return reply.code(200).send(result);
    } catch (error) {
      return handleGoogleError(reply, error, 'Erro ao sincronizar agendamentos com o Google Agenda.');
    }
  });
}
