import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthUserClaims } from '../Dtos/AuthUserDto.js';
import type { AuthTokenService } from './AuthTokenService.js';

export function extractBearerToken(headerValue?: string | string[]): string | null {
  const raw = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (!raw) return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export function requireAuthUser(
  request: FastifyRequest,
  reply: FastifyReply,
  tokenService: AuthTokenService
): AuthUserClaims | null {
  const token = extractBearerToken(request.headers.authorization);
  if (!token) {
    reply.code(401).send({ error: 'Autenticação obrigatória. Faça login para continuar.' });
    return null;
  }

  const claims = tokenService.verifyToken(token);
  if (!claims) {
    reply.code(401).send({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return null;
  }

  request.authUser = claims;
  return claims;
}

export function requireSorliviaAdmin(
  user: AuthUserClaims,
  reply: FastifyReply
): boolean {
  if (user.role !== 'SORLIVIA_ADMIN') {
    reply
      .code(403)
      .send({ error: 'Acesso restrito a administradores da plataforma Sorlivia.' });
    return false;
  }
  return true;
}

export function assertClinicAccess(
  user: AuthUserClaims,
  targetClinicId: string,
  reply: FastifyReply
): boolean {
  if (user.role === 'SORLIVIA_ADMIN') {
    return true;
  }
  if (!user.clinicId || user.clinicId !== targetClinicId) {
    reply.code(403).send({
      error: 'Acesso negado: seu usuário só tem permissão para gerenciar a própria clínica.'
    });
    return false;
  }
  return true;
}

export function resolveAuthorizedClinicId(
  user: AuthUserClaims,
  requestedClinicId: string | undefined,
  reply: FastifyReply
): { ok: true; clinicId: string | undefined } | { ok: false } {
  const cleanRequested = requestedClinicId?.trim() || undefined;
  if (user.role === 'SORLIVIA_ADMIN') {
    return { ok: true, clinicId: cleanRequested };
  }

  if (!user.clinicId) {
    reply.code(403).send({ error: 'Usuário gestor sem clínica vinculada.' });
    return { ok: false };
  }

  if (cleanRequested && cleanRequested !== user.clinicId) {
    reply.code(403).send({
      error: 'Acesso negado: você não pode acessar dados de outra clínica.'
    });
    return { ok: false };
  }

  return { ok: true, clinicId: user.clinicId };
}
