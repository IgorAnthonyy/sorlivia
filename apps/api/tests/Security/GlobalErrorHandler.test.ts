import { describe, expect, it, vi } from 'vitest';
import { AdminError } from '../../src/Errors/AdminError.js';
import type { AdminManagementService } from '../../src/Interfaces/AdminManagementService.js';
import { AuthTokenService } from '../../src/Security/AuthTokenService.js';
import { buildServer } from '../../src/server.js';

describe('Global Error Handler and AuthTokenService Fail-Fast', () => {
  it('fails fast in production when AUTH_SECRET is missing', () => {
    const prevAuth = process.env.AUTH_SECRET;
    const prevPii = process.env.PII_ENCRYPTION_KEY_HEX;
    delete process.env.AUTH_SECRET;
    delete process.env.PII_ENCRYPTION_KEY_HEX;
    try {
      expect(() => new AuthTokenService(undefined, 'production')).toThrow(/AUTH_SECRET/);
    } finally {
      if (prevAuth !== undefined) process.env.AUTH_SECRET = prevAuth;
      if (prevPii !== undefined) process.env.PII_ENCRYPTION_KEY_HEX = prevPii;
    }
  });

  it('maps AppError, PG 22P02 and unexpected errors via global Fastify error handler', async () => {
    const tokenService = new AuthTokenService('test-secret', 'test');
    const adminToken = tokenService.signToken({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'admin@sorlivia.com',
      fullName: 'Admin',
      role: 'SORLIVIA_ADMIN',
      clinicId: null
    });

    const listClinics = vi
      .fn()
      .mockRejectedValueOnce(new AdminError('Conflito de negócio.', 409))
      .mockRejectedValueOnce({ code: '22P02' })
      .mockRejectedValueOnce(new Error('Falha inesperada'));

    const adminService = {
      listClinics
    } as unknown as AdminManagementService;

    const app = await buildServer({
      metaVerifyToken: 'verify',
      metaAppSecret: 'secret',
      webhookPublisher: { publishInboundEvent: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn() },
      authTokenService: tokenService,
      adminService,
      loggerLevel: 'silent'
    });

    const res409 = await app.inject({
      method: 'GET',
      url: '/api/admin/clinics',
      headers: { authorization: `Bearer ${adminToken}` }
    });
    expect(res409.statusCode).toBe(409);
    expect(res409.json()).toEqual({ error: 'Conflito de negócio.' });

    const res400 = await app.inject({
      method: 'GET',
      url: '/api/admin/clinics',
      headers: { authorization: `Bearer ${adminToken}` }
    });
    expect(res400.statusCode).toBe(400);
    expect(res400.json()).toEqual({ error: 'Identificador inválido.' });

    const res500 = await app.inject({
      method: 'GET',
      url: '/api/admin/clinics',
      headers: { authorization: `Bearer ${adminToken}` }
    });
    expect(res500.statusCode).toBe(500);
    expect(res500.json()).toEqual({ error: 'Erro interno na operação.' });

    await app.close();
  });
});
