import type { FastifyInstance } from 'fastify';
import type { CreateAvailabilityRuleInput } from '../../Dtos/AvailabilityRuleDto.js';
import type { CreateScheduleBlockInput } from '../../Dtos/ScheduleBlockDto.js';
import { parsePaginationQuery, type RawPaginationQuery } from '../../Http/PaginationQueryParser.js';
import type { AvailabilityRuleAdminService } from '../../Interfaces/Admin/AvailabilityRuleAdminService.js';
import type { ProfessionalAdminService } from '../../Interfaces/Admin/ProfessionalAdminService.js';
import type { ScheduleBlockAdminService } from '../../Interfaces/Admin/ScheduleBlockAdminService.js';
import { assertClinicAccess, requireAuthUser } from '../../Security/AuthMiddleware.js';
import type { AuthTokenService } from '../../Security/AuthTokenService.js';
import { requireValidUuidParam } from './RouteParamGuards.js';

export async function registerScheduleAdminRoutes(
  app: FastifyInstance,
  services: {
    professionals: Pick<ProfessionalAdminService, 'getProfessionalClinicId'>;
    availabilityRules: AvailabilityRuleAdminService;
    scheduleBlocks: ScheduleBlockAdminService;
  },
  tokenService: AuthTokenService
): Promise<void> {
  app.get<{ Params: { professionalId: string }; Querystring: RawPaginationQuery }>(
    '/api/admin/professionals/:professionalId/availability-rules',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (
        !user ||
        !requireValidUuidParam(request.params.professionalId, reply, 'Identificador de profissional')
      ) {
        return;
      }
      if (user.role === 'CLINIC_MANAGER') {
        const ownerClinicId = await services.professionals.getProfessionalClinicId(
          request.params.professionalId
        );
        if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
      }
      const pagination = parsePaginationQuery(request.query);
      const result = await services.availabilityRules.listAvailabilityRules(
        request.params.professionalId,
        pagination
      );
      return reply.code(200).send({ rules: result.items, pagination: result.pagination });
    }
  );

  app.post<{ Params: { professionalId: string }; Body: CreateAvailabilityRuleInput }>(
    '/api/admin/professionals/:professionalId/availability-rules',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (
        !user ||
        !requireValidUuidParam(request.params.professionalId, reply, 'Identificador de profissional')
      ) {
        return;
      }
      if (user.role === 'CLINIC_MANAGER') {
        const ownerClinicId = await services.professionals.getProfessionalClinicId(
          request.params.professionalId
        );
        if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
      }
      const rule = await services.availabilityRules.createAvailabilityRule(
        request.params.professionalId,
        request.body
      );
      return reply.code(201).send({ rule });
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/api/admin/availability-rules/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de turno')) {
        return;
      }
      if (user.role === 'CLINIC_MANAGER') {
        const ownerClinicId = await services.availabilityRules.getAvailabilityRuleClinicId(
          request.params.id
        );
        if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
      }
      const result = await services.availabilityRules.deleteAvailabilityRule(request.params.id);
      return reply.code(200).send(result);
    }
  );

  app.get<{
    Params: { clinicId: string };
    Querystring: RawPaginationQuery & { professionalId?: string };
  }>('/api/admin/clinics/:clinicId/schedule-blocks', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (
      !user ||
      !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')
    ) {
      return;
    }
    if (
      request.query.professionalId &&
      !requireValidUuidParam(request.query.professionalId, reply, 'Identificador de profissional')
    ) {
      return;
    }
    if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
    const pagination = parsePaginationQuery(request.query);
    const result = await services.scheduleBlocks.listScheduleBlocks(
      request.params.clinicId,
      request.query.professionalId,
      pagination
    );
    return reply.code(200).send({ blocks: result.items, pagination: result.pagination });
  });

  app.post<{ Params: { clinicId: string }; Body: CreateScheduleBlockInput }>(
    '/api/admin/clinics/:clinicId/schedule-blocks',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (
        !user ||
        !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')
      ) {
        return;
      }
      if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
      const blocks = await services.scheduleBlocks.createScheduleBlock(
        request.params.clinicId,
        request.body
      );
      return reply.code(201).send({ blocks });
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/api/admin/schedule-blocks/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de bloqueio')) {
        return;
      }
      if (user.role === 'CLINIC_MANAGER') {
        const ownerClinicId = await services.scheduleBlocks.getScheduleBlockClinicId(
          request.params.id
        );
        if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
      }
      const result = await services.scheduleBlocks.deleteScheduleBlock(request.params.id);
      return reply.code(200).send(result);
    }
  );
}
