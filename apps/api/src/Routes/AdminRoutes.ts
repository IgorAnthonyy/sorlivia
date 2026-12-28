import type { FastifyInstance, FastifyReply } from 'fastify';
import type { CreateAppUserInput, UpdateAppUserInput } from '../Dtos/AppUserAdminDto.js';
import type { CreateAvailabilityRuleInput } from '../Dtos/AvailabilityRuleDto.js';
import type { CreateClinicInput, UpdateClinicInput } from '../Dtos/ClinicAdminDto.js';
import type {
  CreateClinicServiceInput,
  UpdateClinicServiceInput
} from '../Dtos/ClinicServiceDto.js';
import type {
  CreateProfessionalInput,
  UpdateProfessionalInput
} from '../Dtos/ProfessionalAdminDto.js';
import type { CreateScheduleBlockInput } from '../Dtos/ScheduleBlockDto.js';
import { AdminError } from '../Errors/AdminError.js';
import { parsePaginationQuery, type RawPaginationQuery } from '../Http/PaginationQueryParser.js';
import { getPgErrorCode, isValidUuid } from '../Http/UuidValidator.js';
import type { AdminManagementService } from '../Interfaces/AdminManagementService.js';
import {
  assertClinicAccess,
  requireAuthUser,
  requireSorliviaAdmin
} from '../Security/AuthMiddleware.js';
import type { AuthTokenService } from '../Security/AuthTokenService.js';

export interface AdminRoutesOptions {
  publicApiUrl: string;
  tokenService: AuthTokenService;
}

function handleAdminError(reply: FastifyReply, error: unknown) {
  if (error instanceof AdminError) {
    return reply.code(error.statusCode).send({ error: error.message });
  }
  const pgCode = getPgErrorCode(error);
  if (pgCode === '22P02') {
    return reply.code(400).send({ error: 'Identificador inválido.' });
  }
  if (pgCode === '23503') {
    return reply.code(400).send({ error: 'Referência vinculada não encontrada.' });
  }
  return reply.code(500).send({
    error: 'Erro interno na operação administrativa.'
  });
}

function requireValidUuidParam(
  value: string | undefined,
  reply: FastifyReply,
  label = 'Identificador'
): boolean {
  if (!isValidUuid(value)) {
    reply.code(400).send({ error: `${label} inválido.` });
    return false;
  }
  return true;
}

export async function registerAdminRoutes(
  app: FastifyInstance,
  service: AdminManagementService,
  options: AdminRoutesOptions
): Promise<void> {
  const { tokenService } = options;

  app.get<{ Querystring: RawPaginationQuery }>('/api/admin/clinics', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user) return;
    try {
      const pagination = parsePaginationQuery(request.query);
      const filterClinicId =
        user.role === 'SORLIVIA_ADMIN' ? undefined : (user.clinicId ?? '__none__');
      const result = await service.listClinics(filterClinicId, pagination);
      return reply.code(200).send({ clinics: result.items, pagination: result.pagination });
    } catch (error) {
      return handleAdminError(reply, error);
    }
  });

  app.post<{ Body: CreateClinicInput }>('/api/admin/clinics', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireSorliviaAdmin(user, reply)) return;
    try {
      const clinic = await service.createClinic(request.body);
      return reply.code(201).send({ clinic });
    } catch (error) {
      return handleAdminError(reply, error);
    }
  });

  app.patch<{ Params: { id: string }; Body: UpdateClinicInput }>(
    '/api/admin/clinics/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de clínica')) {
        return;
      }
      if (!assertClinicAccess(user, request.params.id, reply)) return;
      try {
        const clinic = await service.updateClinic(request.params.id, request.body);
        return reply.code(200).send({ clinic });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.delete<{ Params: { id: string } }>('/api/admin/clinics/:id', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireSorliviaAdmin(user, reply)) return;
    if (!requireValidUuidParam(request.params.id, reply, 'Identificador de clínica')) return;
    try {
      const result = await service.deleteClinic(request.params.id);
      return reply.code(200).send(result);
    } catch (error) {
      return handleAdminError(reply, error);
    }
  });

  app.get<{ Params: { clinicId: string }; Querystring: RawPaginationQuery }>(
    '/api/admin/clinics/:clinicId/services',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')) {
        return;
      }
      if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
      try {
        const pagination = parsePaginationQuery(request.query);
        const result = await service.listServices(request.params.clinicId, pagination);
        return reply.code(200).send({ services: result.items, pagination: result.pagination });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.post<{ Params: { clinicId: string }; Body: CreateClinicServiceInput }>(
    '/api/admin/clinics/:clinicId/services',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')) {
        return;
      }
      if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
      try {
        const created = await service.createService(request.params.clinicId, request.body);
        return reply.code(201).send({ service: created });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.patch<{ Params: { id: string }; Body: UpdateClinicServiceInput }>(
    '/api/admin/services/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de serviço')) {
        return;
      }
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getServiceClinicId(request.params.id);
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const updated = await service.updateService(request.params.id, request.body);
        return reply.code(200).send({ service: updated });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.delete<{ Params: { id: string } }>('/api/admin/services/:id', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de serviço')) {
      return;
    }
    try {
      if (user.role === 'CLINIC_MANAGER') {
        const ownerClinicId = await service.getServiceClinicId(request.params.id);
        if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
      }
      const result = await service.deleteService(request.params.id);
      return reply.code(200).send(result);
    } catch (error) {
      return handleAdminError(reply, error);
    }
  });

  app.get<{ Params: { clinicId: string }; Querystring: RawPaginationQuery }>(
    '/api/admin/clinics/:clinicId/professionals',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')) {
        return;
      }
      if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
      try {
        const pagination = parsePaginationQuery(request.query);
        const result = await service.listProfessionals(
          request.params.clinicId,
          options.publicApiUrl,
          pagination
        );
        return reply.code(200).send({ professionals: result.items, pagination: result.pagination });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.post<{ Params: { clinicId: string }; Body: CreateProfessionalInput }>(
    '/api/admin/clinics/:clinicId/professionals',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')) {
        return;
      }
      if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
      try {
        const professional = await service.createProfessional(
          request.params.clinicId,
          request.body,
          options.publicApiUrl
        );
        return reply.code(201).send({ professional });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.patch<{ Params: { id: string }; Body: UpdateProfessionalInput }>(
    '/api/admin/professionals/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de profissional')) {
        return;
      }
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getProfessionalClinicId(request.params.id);
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const professional = await service.updateProfessional(
          request.params.id,
          request.body,
          options.publicApiUrl
        );
        return reply.code(200).send({ professional });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/api/admin/professionals/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de profissional')) {
        return;
      }
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getProfessionalClinicId(request.params.id);
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const result = await service.deleteProfessional(request.params.id);
        return reply.code(200).send(result);
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/admin/professionals/:id/rotate-ics-token',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de profissional')) {
        return;
      }
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getProfessionalClinicId(request.params.id);
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const result = await service.rotateProfessionalIcsToken(
          request.params.id,
          options.publicApiUrl
        );
        return reply.code(200).send(result);
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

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
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getProfessionalClinicId(
            request.params.professionalId
          );
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const pagination = parsePaginationQuery(request.query);
        const result = await service.listAvailabilityRules(
          request.params.professionalId,
          pagination
        );
        return reply.code(200).send({ rules: result.items, pagination: result.pagination });
      } catch (error) {
        return handleAdminError(reply, error);
      }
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
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getProfessionalClinicId(
            request.params.professionalId
          );
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const rule = await service.createAvailabilityRule(
          request.params.professionalId,
          request.body
        );
        return reply.code(201).send({ rule });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/api/admin/availability-rules/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de turno')) {
        return;
      }
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getAvailabilityRuleClinicId(request.params.id);
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const result = await service.deleteAvailabilityRule(request.params.id);
        return reply.code(200).send(result);
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.get<{
    Params: { clinicId: string };
    Querystring: RawPaginationQuery & { professionalId?: string };
  }>(
    '/api/admin/clinics/:clinicId/schedule-blocks',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')) {
        return;
      }
      if (
        request.query.professionalId &&
        !requireValidUuidParam(request.query.professionalId, reply, 'Identificador de profissional')
      ) {
        return;
      }
      if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
      try {
        const pagination = parsePaginationQuery(request.query);
        const result = await service.listScheduleBlocks(
          request.params.clinicId,
          request.query.professionalId,
          pagination
        );
        return reply.code(200).send({ blocks: result.items, pagination: result.pagination });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.post<{ Params: { clinicId: string }; Body: CreateScheduleBlockInput }>(
    '/api/admin/clinics/:clinicId/schedule-blocks',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')) {
        return;
      }
      if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
      try {
        const blocks = await service.createScheduleBlock(request.params.clinicId, request.body);
        return reply.code(201).send({ blocks });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/api/admin/schedule-blocks/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de bloqueio')) {
        return;
      }
      try {
        if (user.role === 'CLINIC_MANAGER') {
          const ownerClinicId = await service.getScheduleBlockClinicId(request.params.id);
          if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
        }
        const result = await service.deleteScheduleBlock(request.params.id);
        return reply.code(200).send(result);
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.get<{ Querystring: RawPaginationQuery }>('/api/admin/users', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireSorliviaAdmin(user, reply)) return;
    try {
      const pagination = parsePaginationQuery(request.query);
      const result = await service.listUsers(pagination);
      return reply.code(200).send({ users: result.items, pagination: result.pagination });
    } catch (error) {
      return handleAdminError(reply, error);
    }
  });

  app.post<{ Body: CreateAppUserInput }>('/api/admin/users', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireSorliviaAdmin(user, reply)) return;
    try {
      const created = await service.createUser(request.body);
      return reply.code(201).send({ user: created });
    } catch (error) {
      return handleAdminError(reply, error);
    }
  });

  app.patch<{ Params: { id: string }; Body: UpdateAppUserInput }>(
    '/api/admin/users/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireSorliviaAdmin(user, reply)) return;
      if (!requireValidUuidParam(request.params.id, reply, 'Identificador de usuário')) return;
      try {
        const updated = await service.updateUser(request.params.id, request.body);
        return reply.code(200).send({ user: updated });
      } catch (error) {
        return handleAdminError(reply, error);
      }
    }
  );

  app.delete<{ Params: { id: string } }>('/api/admin/users/:id', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireSorliviaAdmin(user, reply)) return;
    if (!requireValidUuidParam(request.params.id, reply, 'Identificador de usuário')) return;
    try {
      const result = await service.deleteUser(request.params.id, user.userId);
      return reply.code(200).send(result);
    } catch (error) {
      return handleAdminError(reply, error);
    }
  });
}
