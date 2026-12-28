import type { FastifyInstance } from 'fastify';
import type { CreateAppUserInput, UpdateAppUserInput } from '../../Dtos/AppUserAdminDto.js';
import { parsePaginationQuery, type RawPaginationQuery } from '../../Http/PaginationQueryParser.js';
import type { AppUserAdminService } from '../../Interfaces/Admin/AppUserAdminService.js';
import { requireAuthUser, requireSorliviaAdmin } from '../../Security/AuthMiddleware.js';
import type { AuthTokenService } from '../../Security/AuthTokenService.js';
import { requireValidUuidParam } from './RouteParamGuards.js';

export async function registerUserAdminRoutes(
  app: FastifyInstance,
  service: AppUserAdminService,
  tokenService: AuthTokenService
): Promise<void> {
  app.get<{ Querystring: RawPaginationQuery }>('/api/admin/users', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireSorliviaAdmin(user, reply)) return;
    const pagination = parsePaginationQuery(request.query);
    const result = await service.listUsers(pagination);
    return reply.code(200).send({ users: result.items, pagination: result.pagination });
  });

  app.post<{ Body: CreateAppUserInput }>('/api/admin/users', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireSorliviaAdmin(user, reply)) return;
    const created = await service.createUser(request.body);
    return reply.code(201).send({ user: created });
  });

  app.patch<{ Params: { id: string }; Body: UpdateAppUserInput }>(
    '/api/admin/users/:id',
    async (request, reply) => {
      const user = requireAuthUser(request, reply, tokenService);
      if (!user || !requireSorliviaAdmin(user, reply)) return;
      if (!requireValidUuidParam(request.params.id, reply, 'Identificador de usuário')) return;
      const updated = await service.updateUser(request.params.id, request.body);
      return reply.code(200).send({ user: updated });
    }
  );

  app.delete<{ Params: { id: string } }>('/api/admin/users/:id', async (request, reply) => {
    const user = requireAuthUser(request, reply, tokenService);
    if (!user || !requireSorliviaAdmin(user, reply)) return;
    if (!requireValidUuidParam(request.params.id, reply, 'Identificador de usuário')) return;
    const result = await service.deleteUser(request.params.id, user.userId);
    return reply.code(200).send(result);
  });
}
