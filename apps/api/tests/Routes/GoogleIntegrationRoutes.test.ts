import { ClinicNotFoundError } from '@sorlivia/adapters';
import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import type { GoogleCalendarIntegrationService } from '../../src/Interfaces/GoogleCalendarIntegrationService.js';
import { registerGoogleIntegrationRoutes } from '../../src/Routes/GoogleIntegrationRoutes.js';
import { AuthTokenService } from '../../src/Security/AuthTokenService.js';

describe('GoogleIntegrationRoutes', () => {
  const tokenService = new AuthTokenService('test-google-routes-secret');
  const adminToken = tokenService.signToken({
    userId: '11111111-1111-4111-8111-111111111111',
    email: 'admin@sorlivia.com',
    fullName: 'Admin Sorlivia',
    role: 'SORLIVIA_ADMIN',
    clinicId: null
  });

  it('POST /api/integrations/google/sync retorna 404 para clinicId inexistente e 200 quando reconcilia', async () => {
    const existingClinicId = '22222222-2222-4222-8222-222222222222';
    const missingClinicId = '00000000-0000-4000-8000-000000000000';

    const service: GoogleCalendarIntegrationService = {
      isConfigured: vi.fn().mockReturnValue(true),
      getStatus: vi.fn(),
      getAuthUrl: vi.fn(),
      handleOAuthCallback: vi.fn(),
      listCalendars: vi.fn(),
      selectCalendar: vi.fn(),
      disconnect: vi.fn(),
      listEvents: vi.fn(),
      reconcileAppointmentsFromGoogle: vi.fn(async (clinicId: string) => {
        if (clinicId === missingClinicId) {
          throw new ClinicNotFoundError();
        }
        return { checked: 2, cancelled: 1, rescheduled: 0 };
      })
    };

    const app = Fastify({ logger: false });
    await registerGoogleIntegrationRoutes(app, service, {
      tokenService,
      appWebUrl: 'http://localhost:3000'
    });

    const notFoundRes = await app.inject({
      method: 'POST',
      url: '/api/integrations/google/sync',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { clinicId: missingClinicId }
    });

    expect(notFoundRes.statusCode).toBe(404);
    expect(notFoundRes.json()).toEqual({ error: 'Clínica não encontrada.' });

    const okRes = await app.inject({
      method: 'POST',
      url: '/api/integrations/google/sync',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { clinicId: existingClinicId }
    });

    expect(okRes.statusCode).toBe(200);
    expect(okRes.json()).toEqual({ checked: 2, cancelled: 1, rescheduled: 0 });

    await app.close();
  });
});
