import type { FastifyInstance } from 'fastify';
import type { CreateClinicInput, UpdateClinicInput } from '../../Dtos/ClinicAdminDto.js';
import { parsePaginationQuery, type RawPaginationQuery } from '../../Http/PaginationQueryParser.js';
import type { ClinicAdminService } from '../../Interfaces/Admin/ClinicAdminService.js';
import {
  assertClinicAccess,
  requireAuthUser,
  requireSorliviaAdmin
} from '../../Security/AuthMiddleware.js';
import type { AuthTokenService } from '../../Security/AuthTokenService.js';
import { requireValidUuidParam } from './RouteParamGuards.js';

export async function registerClinicAdminRoutes(
  app: FastifyInstance,
  service: ClinicAdminService,
  tokenService: AuthTokenService
): Promise<void> {
  app.get<{ Querystring: RawPaginationQuery }>('/api/admin/clinics', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user) return;
    const pagination = parsePaginationQuery(request.query);
    const filterClinicId =
      user.role === 'SORLIVIA_ADMIN' ? undefined : (user.clinicId ?? '__none__');
    const result = await service.listClinics(filterClinicId, pagination);
    return reply.code(200).send({ clinics: result.items, pagination: result.pagination });
  });

  app.post<{ Body: CreateClinicInput }>('/api/admin/clinics', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireSorliviaAdmin(user, reply)) return;
    const clinic = await service.createClinic(request.body);
    return reply.code(201).send({ clinic });
  });

  app.patch<{ Params: { id: string }; Body: UpdateClinicInput }>(
    '/api/admin/clinics/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireValidUuidParam(request.params.id, reply, 'Identificador de clínica')) {
        return;
      }
      if (!assertClinicAccess(user, request.params.id, reply)) return;
      const clinic = await service.updateClinic(request.params.id, request.body);
      return reply.code(200).send({ clinic });
    }
  );

  app.delete<{ Params: { id: string } }>('/api/admin/clinics/:id', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireSorliviaAdmin(user, reply)) return;
    if (!requireValidUuidParam(request.params.id, reply, 'Identificador de clínica')) return;
    const result = await service.deleteClinic(request.params.id);
    return reply.code(200).send(result);
  });
}
