import type { FastifyInstance } from 'fastify';
import type {
  CreateClinicServiceInput,
  UpdateClinicServiceInput
} from '../../Dtos/ClinicServiceDto.js';
import { parsePaginationQuery, type RawPaginationQuery } from '../../Http/PaginationQueryParser.js';
import type { ClinicServiceAdminService } from '../../Interfaces/Admin/ClinicServiceAdminService.js';
import { assertClinicAccess, requireAuthUser } from '../../Security/AuthMiddleware.js';
import type { AuthTokenService } from '../../Security/AuthTokenService.js';
import { requireValidUuidParam } from './RouteParamGuards.js';

export async function registerServiceAdminRoutes(
  app: FastifyInstance,
  service: ClinicServiceAdminService,
  tokenService: AuthTokenService
): Promise<void> {
  app.get<{ Params: { clinicId: string }; Querystring: RawPaginationQuery }>(
    '/api/admin/clinics/:clinicId/services',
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
      const result = await service.listServices(request.params.clinicId, pagination);
      return reply.code(200).send({ services: result.items, pagination: result.pagination });
    }
  );

  app.post<{ Params: { clinicId: string }; Body: CreateClinicServiceInput }>(
    '/api/admin/clinics/:clinicId/services',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (
        !user ||
        !requireValidUuidParam(request.params.clinicId, reply, 'Identificador de clínica')
      ) {
        return;
      }
      if (!assertClinicAccess(user, request.params.clinicId, reply)) return;
      const created = await service.createService(request.params.clinicId, request.body);
      return reply.code(201).send({ service: created });
    }
  );

  app.patch<{ Params: { id: string }; Body: UpdateClinicServiceInput }>(
    '/api/admin/services/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de serviço')) {
        return;
      }
      if (user.role === 'CLINIC_MANAGER') {
        const ownerClinicId = await service.getServiceClinicId(request.params.id);
        if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
      }
      const updated = await service.updateService(request.params.id, request.body);
      return reply.code(200).send({ service: updated });
    }
  );

  app.delete<{ Params: { id: string } }>('/api/admin/services/:id', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de serviço')) {
      return;
    }
    if (user.role === 'CLINIC_MANAGER') {
      const ownerClinicId = await service.getServiceClinicId(request.params.id);
      if (ownerClinicId && !assertClinicAccess(user, ownerClinicId, reply)) return;
    }
    const result = await service.deleteService(request.params.id);
    return reply.code(200).send(result);
  });
}
