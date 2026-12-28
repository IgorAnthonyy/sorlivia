import { IcsFeedGenerator } from '@sorlivia/core';
import type { FastifyInstance } from 'fastify';
import { getPgErrorCode, isValidUuid } from '../Http/UuidValidator.js';
import type { CalendarFeedRepository } from '../Interfaces/CalendarFeedRepository.js';

export async function registerCalendarFeedRoutes(
  app: FastifyInstance,
  repository: CalendarFeedRepository
): Promise<void> {
  const generator = new IcsFeedGenerator();

  app.get<{ Params: { token: string } }>('/api/calendar-feed/:token', async (request, reply) => {
    const rawParam = request.params.token;
    const token = rawParam.endsWith('.ics') ? rawParam.slice(0, -4) : rawParam;

    if (!isValidUuid(token)) {
      return reply.code(404).send({ error: 'Calendar feed not found or revoked' });
    }

    try {
      const feedData = await repository.findByCalendarToken(token);
      if (!feedData) {
        return reply.code(404).send({ error: 'Calendar feed not found or revoked' });
      }

      const icsContent = generator.generate(feedData);
      return reply
        .code(200)
        .header('Content-Type', 'text/calendar; charset=utf-8')
        .header('Cache-Control', 'no-store, max-age=0')
        .send(icsContent);
    } catch (error) {
      if (getPgErrorCode(error) === '22P02') {
        return reply.code(404).send({ error: 'Calendar feed not found or revoked' });
      }
      request.log.error(error, 'Erro ao gerar feed ICS');
      return reply.code(500).send({ error: 'Erro interno ao gerar feed de calendário.' });
    }
  });
}
