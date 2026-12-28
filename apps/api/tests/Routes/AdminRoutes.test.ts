import { describe, expect, it, vi } from 'vitest';
import { AdminError } from '../../src/Errors/AdminError.js';
import { parsePaginationQuery } from '../../src/Http/PaginationQueryParser.js';
import type { AdminManagementService } from '../../src/Interfaces/AdminManagementService.js';
import { AuthTokenService } from '../../src/Security/AuthTokenService.js';
import { buildServer } from '../../src/server.js';

const CLINIC_A_ID = '11111111-1111-4111-8111-111111111111';
const CLINIC_B_ID = '22222222-2222-4222-8222-222222222222';
const CLINIC_2_ID = '33333333-3333-4333-8333-333333333333';
const PROF_1_ID = '44444444-4444-4444-8444-444444444444';
const PROF_OTHER_ID = '55555555-5555-4555-8555-555555555555';
const SVC_OTHER_ID = '66666666-6666-4666-8666-666666666666';
const RULE_OTHER_ID = '77777777-7777-4777-8777-777777777777';
const BLOCK_OTHER_ID = '88888888-8888-4888-8888-888888888888';

const tokenService = new AuthTokenService('test-auth-secret');

const adminToken = tokenService.signToken({
  userId: '99999999-9999-4999-8999-999999999999',
  email: 'admin@sorlivia.com',
  fullName: 'Gestor Sorlivia',
  role: 'SORLIVIA_ADMIN',
  clinicId: null
});

const managerClinicAToken = tokenService.signToken({
  userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'gestor@clinica-a.com',
  fullName: 'Gestor Clínica A',
  role: 'CLINIC_MANAGER',
  clinicId: CLINIC_A_ID
});

function emptyPage<T>() {
  return {
    items: [] as T[],
    pagination: { page: 1, pageSize: 1, total: 0, totalPages: 1 }
  };
}

function createMockAdminService(
  overrides: Partial<AdminManagementService> = {}
): AdminManagementService {
  return {
    listClinics: vi.fn().mockResolvedValue(emptyPage()),
    createClinic: vi.fn(),
    updateClinic: vi.fn(),
    deleteClinic: vi.fn(),
    listProfessionals: vi.fn().mockResolvedValue(emptyPage()),
    createProfessional: vi.fn(),
    updateProfessional: vi.fn(),
    deleteProfessional: vi.fn(),
    rotateProfessionalIcsToken: vi.fn(),
    listAvailabilityRules: vi.fn().mockResolvedValue(emptyPage()),
    createAvailabilityRule: vi.fn(),
    deleteAvailabilityRule: vi.fn(),
    listScheduleBlocks: vi.fn().mockResolvedValue(emptyPage()),
    createScheduleBlock: vi.fn(),
    deleteScheduleBlock: vi.fn(),
    listServices: vi.fn().mockResolvedValue(emptyPage()),
    createService: vi.fn(),
    updateService: vi.fn(),
    deleteService: vi.fn(),
    listUsers: vi.fn().mockResolvedValue(emptyPage()),
    createUser: vi.fn(),
    updateUser: vi.fn(),
    deleteUser: vi.fn(),
    getProfessionalClinicId: vi.fn().mockResolvedValue(CLINIC_A_ID),
    getAvailabilityRuleClinicId: vi.fn().mockResolvedValue(CLINIC_A_ID),
    getScheduleBlockClinicId: vi.fn().mockResolvedValue(CLINIC_A_ID),
    getServiceClinicId: vi.fn().mockResolvedValue(CLINIC_A_ID),
    ...overrides
  };
}

describe('AdminRoutes & RBAC (Micro-SaaS Multi-Clínica)', () => {
  it('retorna 401 quando requisição não envia token Bearer', async () => {
    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      authTokenService: tokenService,
      adminService: createMockAdminService(),
      loggerLevel: 'silent'
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/admin/clinics'
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it('retorna 403 quando CLINIC_MANAGER tenta gerenciar outra clínica, criar clínica ou acessar usuários globais', async () => {
    const listServices = vi.fn().mockResolvedValue({
      items: [
        {
          id: 'svc-1',
          clinicId: CLINIC_A_ID,
          name: 'Clareamento Dental',
          description: null,
          minPriceCents: 90000,
          durationMinutes: 60,
          active: true
        }
      ],
      pagination: { page: 1, pageSize: 1, total: 1, totalPages: 1 }
    });

    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      authTokenService: tokenService,
      adminService: createMockAdminService({
        listServices,
        getServiceClinicId: vi.fn().mockResolvedValue(CLINIC_B_ID)
      }),
      loggerLevel: 'silent'
    });

    const headers = { authorization: `Bearer ${managerClinicAToken}` };

    const createClinicRes = await app.inject({
      method: 'POST',
      url: '/api/admin/clinics',
      headers,
      payload: { name: 'Outra Clínica' }
    });
    expect(createClinicRes.statusCode).toBe(403);

    const usersRes = await app.inject({
      method: 'GET',
      url: '/api/admin/users',
      headers
    });
    expect(usersRes.statusCode).toBe(403);

    const crossProfRes = await app.inject({
      method: 'GET',
      url: `/api/admin/clinics/${CLINIC_B_ID}/professionals`,
      headers
    });
    expect(crossProfRes.statusCode).toBe(403);

    const crossSvcPatch = await app.inject({
      method: 'PATCH',
      url: `/api/admin/services/${SVC_OTHER_ID}`,
      headers,
      payload: { minPriceCents: 10000 }
    });
    expect(crossSvcPatch.statusCode).toBe(403);

    const ownSvcRes = await app.inject({
      method: 'GET',
      url: `/api/admin/clinics/${CLINIC_A_ID}/services`,
      headers
    });
    expect(ownSvcRes.statusCode).toBe(200);
    expect(ownSvcRes.json().services[0].name).toBe('Clareamento Dental');

    await app.close();
  });

  it('retorna 409 amigável quando SORLIVIA_ADMIN tenta criar clínica com slug duplicado', async () => {
    const adminService = createMockAdminService({
      createClinic: vi
        .fn()
        .mockRejectedValue(
          new AdminError('Já existe uma clínica com este slug ou WhatsApp Phone Number ID.', 409)
        )
    });

    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      authTokenService: tokenService,
      adminService,
      loggerLevel: 'silent'
    });

    const res = await app.inject({
      method: 'POST',
      url: '/api/admin/clinics',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: 'Clínica Sorlivia Demo',
        slug: 'clinica-sorlivia-demo',
        technicalResponsibleName: 'Dr. Carlos',
        technicalResponsibleCro: 'CRO-SP 123456',
        evaluationPriceCents: 25000,
        evaluationPolicyText: 'Consulta particular'
      }
    });

    expect(res.statusCode).toBe(409);
    expect(res.json().error).toContain('slug');
    await app.close();
  });

  it('permite SORLIVIA_ADMIN isolar profissionais por clinicId, rotacionar .ics e propagar clinicId no painel/simulador', async () => {
    const listProfessionals = vi.fn().mockResolvedValue({
      items: [
        {
          id: PROF_1_ID,
          clinicId: CLINIC_B_ID,
          name: 'Dra. Helena',
          cro: 'CRO-SP 999999',
          specialties: ['Ortodontia'],
          defaultEvaluationMinutes: 40,
          calendarToken: 'tok-1',
          icsUrl: 'http://localhost:3001/api/calendar-feed/tok-1.ics',
          calendarMirrorEnabled: true,
          active: true,
          createdAt: '2026-12-26T00:00:00.000Z',
          updatedAt: '2026-12-26T00:00:00.000Z'
        }
      ],
      pagination: { page: 1, pageSize: 1, total: 1, totalPages: 1 }
    });
    const rotateProfessionalIcsToken = vi.fn().mockResolvedValue({
      id: PROF_1_ID,
      calendarToken: 'tok-2',
      icsUrl: 'http://localhost:3001/api/calendar-feed/tok-2.ics'
    });
    const getInbox = vi.fn().mockResolvedValue({
      clinicId: CLINIC_2_ID,
      clinicName: 'Clínica B',
      seeded: true,
      conversations: []
    });
    const getConversationByPhone = vi.fn().mockResolvedValue({
      phone: '5511999990001',
      patientName: null,
      conversationId: null,
      state: 'NOVA_CONVERSA',
      aiPaused: false,
      handoffPriority: null,
      handoffReason: null,
      summary: null,
      messages: [],
      appointments: []
    });

    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      authTokenService: tokenService,
      adminService: createMockAdminService({
        listProfessionals,
        rotateProfessionalIcsToken
      }),
      panelService: {
        getInbox,
        takeoverConversation: vi.fn(),
        releaseConversation: vi.fn(),
        replyAsHuman: vi.fn(),
        getAppointments: vi.fn(),
        getProfessionals: vi.fn(),
        getConversationClinicId: vi.fn().mockResolvedValue(CLINIC_2_ID)
      },
      simulatorService: {
        sendMessage: vi.fn(),
        getConversationByPhone,
        resetConversation: vi.fn()
      },
      publicApiUrl: 'http://localhost:3001',
      loggerLevel: 'silent'
    });

    const headers = { authorization: `Bearer ${adminToken}` };

    const listRes = await app.inject({
      method: 'GET',
      url: `/api/admin/clinics/${CLINIC_B_ID}/professionals`,
      headers
    });
    expect(listRes.statusCode).toBe(200);
    expect(listProfessionals).toHaveBeenCalledWith(CLINIC_B_ID, 'http://localhost:3001', undefined);

    const rotateRes = await app.inject({
      method: 'POST',
      url: `/api/admin/professionals/${PROF_1_ID}/rotate-ics-token`,
      headers
    });
    expect(rotateRes.statusCode).toBe(200);
    expect(rotateRes.json().calendarToken).toBe('tok-2');

    const inboxRes = await app.inject({
      method: 'GET',
      url: `/api/panel/inbox?clinicId=${CLINIC_2_ID}`,
      headers
    });
    expect(inboxRes.statusCode).toBe(200);
    expect(getInbox).toHaveBeenCalledWith(CLINIC_2_ID);

    const simRes = await app.inject({
      method: 'GET',
      url: `/api/simulator/conversations/5511999990001?clinicId=${CLINIC_2_ID}`,
      headers
    });
    expect(simRes.statusCode).toBe(200);
    expect(getConversationByPhone).toHaveBeenCalledWith('5511999990001', CLINIC_2_ID);

    await app.close();
  });

  it('bloqueia anti-IDOR (403) quando CLINIC_MANAGER tenta alterar/excluir recursos por :id pertencentes a outra clínica', async () => {
    const updateProfessional = vi.fn();
    const deleteProfessional = vi.fn();
    const rotateProfessionalIcsToken = vi.fn();
    const deleteAvailabilityRule = vi.fn();
    const deleteScheduleBlock = vi.fn();
    const deleteService = vi.fn();

    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      authTokenService: tokenService,
      adminService: createMockAdminService({
        getProfessionalClinicId: vi.fn().mockResolvedValue(CLINIC_B_ID),
        getAvailabilityRuleClinicId: vi.fn().mockResolvedValue(CLINIC_B_ID),
        getScheduleBlockClinicId: vi.fn().mockResolvedValue(CLINIC_B_ID),
        getServiceClinicId: vi.fn().mockResolvedValue(CLINIC_B_ID),
        updateProfessional,
        deleteProfessional,
        rotateProfessionalIcsToken,
        deleteAvailabilityRule,
        deleteScheduleBlock,
        deleteService
      }),
      loggerLevel: 'silent'
    });

    const headers = { authorization: `Bearer ${managerClinicAToken}` };

    const checks = await Promise.all([
      app.inject({
        method: 'PATCH',
        url: `/api/admin/professionals/${PROF_OTHER_ID}`,
        headers,
        payload: { name: 'Hack' }
      }),
      app.inject({
        method: 'DELETE',
        url: `/api/admin/professionals/${PROF_OTHER_ID}`,
        headers
      }),
      app.inject({
        method: 'POST',
        url: `/api/admin/professionals/${PROF_OTHER_ID}/rotate-ics-token`,
        headers
      }),
      app.inject({
        method: 'DELETE',
        url: `/api/admin/availability-rules/${RULE_OTHER_ID}`,
        headers
      }),
      app.inject({
        method: 'DELETE',
        url: `/api/admin/schedule-blocks/${BLOCK_OTHER_ID}`,
        headers
      }),
      app.inject({
        method: 'DELETE',
        url: `/api/admin/services/${SVC_OTHER_ID}`,
        headers
      })
    ]);

    for (const res of checks) {
      expect(res.statusCode).toBe(403);
    }
    expect(updateProfessional).not.toHaveBeenCalled();
    expect(deleteProfessional).not.toHaveBeenCalled();
    expect(rotateProfessionalIcsToken).not.toHaveBeenCalled();
    expect(deleteAvailabilityRule).not.toHaveBeenCalled();
    expect(deleteScheduleBlock).not.toHaveBeenCalled();
    expect(deleteService).not.toHaveBeenCalled();

    await app.close();
  });

  it('valida clamping de paginação e aplica isolamento de CLINIC_MANAGER em GET /api/admin/clinics', async () => {
    expect(parsePaginationQuery({})).toBeUndefined();
    expect(parsePaginationQuery({ page: '0', pageSize: '500' })).toEqual({
      page: 1,
      pageSize: 100
    });
    expect(parsePaginationQuery({ page: '-2', pageSize: '0' })).toEqual({
      page: 1,
      pageSize: 1
    });
    expect(parsePaginationQuery({ page: '3', pageSize: '5' })).toEqual({
      page: 3,
      pageSize: 5
    });

    const listClinics = vi.fn().mockResolvedValue({
      items: [],
      pagination: { page: 2, pageSize: 5, total: 12, totalPages: 3 }
    });
    const listServices = vi.fn().mockResolvedValue({
      items: [],
      pagination: { page: 2, pageSize: 5, total: 8, totalPages: 2 }
    });

    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      authTokenService: tokenService,
      adminService: createMockAdminService({ listClinics, listServices }),
      loggerLevel: 'silent'
    });

    const adminClinicsRes = await app.inject({
      method: 'GET',
      url: '/api/admin/clinics?page=2&pageSize=5',
      headers: { authorization: `Bearer ${adminToken}` }
    });
    expect(adminClinicsRes.statusCode).toBe(200);
    expect(listClinics).toHaveBeenCalledWith(undefined, { page: 2, pageSize: 5 });
    expect(adminClinicsRes.json().pagination).toEqual({
      page: 2,
      pageSize: 5,
      total: 12,
      totalPages: 3
    });

    const managerClinicsRes = await app.inject({
      method: 'GET',
      url: '/api/admin/clinics?page=-1&pageSize=250',
      headers: { authorization: `Bearer ${managerClinicAToken}` }
    });
    expect(managerClinicsRes.statusCode).toBe(200);
    expect(listClinics).toHaveBeenLastCalledWith(CLINIC_A_ID, { page: 1, pageSize: 100 });

    const servicesRes = await app.inject({
      method: 'GET',
      url: `/api/admin/clinics/${CLINIC_A_ID}/services?page=2&pageSize=5`,
      headers: { authorization: `Bearer ${managerClinicAToken}` }
    });
    expect(servicesRes.statusCode).toBe(200);
    expect(listServices).toHaveBeenCalledWith(CLINIC_A_ID, { page: 2, pageSize: 5 });
    expect(servicesRes.json().pagination).toEqual({
      page: 2,
      pageSize: 5,
      total: 8,
      totalPages: 2
    });

    await app.close();
  });

  it('retorna 400 limpo para UUIDs inválidos nas rotas administrativas sem vazar erro Postgres 22P02', async () => {
    const app = await buildServer({
      metaVerifyToken: 't',
      metaAppSecret: 's',
      webhookPublisher: { enqueueInboundMessage: vi.fn() },
      calendarFeedRepository: { findByCalendarToken: vi.fn().mockResolvedValue(null) },
      authTokenService: tokenService,
      adminService: createMockAdminService(),
      loggerLevel: 'silent'
    });

    const headers = { authorization: `Bearer ${adminToken}` };

    const responses = await Promise.all([
      app.inject({ method: 'GET', url: '/api/admin/clinics/not-a-uuid/services', headers }),
      app.inject({
        method: 'PATCH',
        url: '/api/admin/services/not-a-uuid',
        headers,
        payload: { name: 'Teste' }
      }),
      app.inject({ method: 'DELETE', url: '/api/admin/professionals/not-a-uuid', headers }),
      app.inject({ method: 'PATCH', url: '/api/admin/users/not-a-uuid', headers, payload: {} })
    ]);

    for (const res of responses) {
      expect(res.statusCode).toBe(400);
      expect(res.json().error).not.toContain('22P02');
      expect(res.json().error).not.toContain('invalid input syntax');
    }

    await app.close();
  });
});
