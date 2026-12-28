import type { FastifyInstance } from 'fastify';
import type {
  CreateProfessionalInput,
  UpdateProfessionalInput
} from '../../Dtos/ProfessionalAdminDto.js';
import { parsePaginationQuery, type RawPaginationQuery } from '../../Http/PaginationQueryParser.js';
import type { ProfessionalAdminService } from '../../Interfaces/Admin/ProfessionalAdminService.js';
import { assertClinicAccess, requireAuthUser } from '../../Security/AuthMiddleware.js';
import type { AuthTokenService } from '../../Security/AuthTokenService.js';
import { requireValidUuidParam } from './RouteParamGuards.js';

export async function registerProfessionalAdminRoutes(
  app: FastifyInstance,
  service: ProfessionalAdminService,
  options: { publicApiUrl: string; tokenService: AuthTokenService }
): Promise<void> {
  const { publicApiUrl, tokenService } = options;

  app.get<{ Params: { clinicId: string }; Querystring: RawPaginationQuery }>(
    '/api/admin/clinics/:clinicId/professionals',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (
        !user ||
        !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')
      ) {
        return;
      }
      if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
      const pagination = parsePaginationQuery(request.query);
      const result = await service.listProfessionals(
        request.params.clinicId,
        publicApiUrl,
        pagination
      );
      return reply.code(200).send({ professionals: result.items, pagination: result.pagination });
    }
  );

  app.post<{ Params: { clinicId: string }; Body: CreateProfessionalInput }>(
    '/api/admin/clinics/:clinicId/professionals',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (
        !user ||
        !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')
      ) {
        return;
      }
      if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
      const professional = await service.createProfessional(
        request.params.clinicId,
        request.body,
        publicApiUrl
      );
      return reply.code(201).send({ professional });
    }
  );

  app.patch<{ Params: { id: string }; Body: UpdateProfessionalInput }>(
    '/api/admin/professionals/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (
        !user ||
        !requireValidUuidParam(request.params.id, reply, 'Identificador de profissional')
      ) {
        return;
      }
      if (user.role === 'CLINIC_MANAGER') {
        const ownerClinicId = await service.getProfessionalClinicId(request.params.id);
        if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
      }
      const professional = await service.updateProfessional(
        request.params.id,
        request.body,
        publicApiUrl
      );
      return reply.code(200).send({ professional });
    }
  );

  app.delete<{ Params: { id: string } }>(
    '/api/admin/professionals/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (
        !user ||
        !requireValidUuidParam(request.params.id, reply, 'Identificador de profissional')
      ) {
        return;
      }
      if (user.role === 'CLINIC_MANAGER') {
        const ownerClinicId = await service.getProfessionalClinicId(request.params.id);
        if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
      }
      const result = await service.deleteProfessional(request.params.id);
      return reply.code(200).send(result);
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/admin/professionals/:id/rotate-ics-token',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (
        !user ||
        !requireValidUuidParam(request.params.id, reply, 'Identificador de profissional')
      ) {
        return;
      }
      if (user.role === 'CLINIC_MANAGER') {
        const ownerClinicId = await service.getProfessionalClinicId(request.params.id);
        if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
      }
      const result = await service.rotateProfessionalIcsToken(request.params.id, publicApiUrl);
      return reply.code(200).send(result);
    }
  );
}
