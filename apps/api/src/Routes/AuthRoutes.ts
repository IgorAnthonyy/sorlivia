import type { FastifyInstance } from 'fastify';
import type { LoginInput } from '../Dtos/AuthUserDto.js';
import type { AuthService } from '../Interfaces/AuthService.js';
import { requireAuthUser } from '../Security/AuthMiddleware.js';
import type { AuthTokenService } from '../Security/AuthTokenService.js';

export async function registerAuthRoutes(
  app: FastifyInstance,
  authService: AuthService,
  tokenService: AuthTokenService
): Promise<void> {
  app.post<{ Body: LoginInput }>('/api/auth/login', async (request, reply) => {
    const email = (request.body?.email ?? '').trim();
    const password = request.body?.password ?? '';

    if (!email || !password) {
      return reply.code(400).send({ error: 'Informe e-mail e senha para entrar.' });
    }

    try {
      const user = await authService.authenticate(email, password);
      if (!user) {
        return reply.code(401).send({ error: 'E-mail ou senha inválidos.' });
      }

      const token = tokenService.signToken({
        userId: user.userId,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        clinicId: user.clinicId
      });

      return reply.code(200).send({ token, user });
    } catch (error) {
      request.log.error(error, 'Erro ao autenticar usuário');
      return reply.code(500).send({
        error: error instanceof Error ? error.message : 'Erro interno ao autenticar.'
      });
    }
  });

  app.get('/api/auth/me', async (request, reply) => {
    const claims = requireAuthUser(request, reply, tokenService);
    if (!claims) return;

    try {
      const user = await authService.getUserById(claims.userId);
      if (!user) {
        return reply.code(401).send({ error: 'Usuário não encontrado ou inativo.' });
      }
      return reply.code(200).send({ user });
    } catch (error) {
      request.log.error(error, 'Erro ao validar sessão');
      return reply.code(500).send({
        error: error instanceof Error ? error.message : 'Erro interno ao validar sessão.'
      });
    }
  });
}
