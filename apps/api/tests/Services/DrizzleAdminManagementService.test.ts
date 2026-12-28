import type { SorliviaDb } from '@sorlivia/db';
import { describe, expect, it, vi } from 'vitest';
import { AdminError } from '../../src/Errors/AdminError.js';
import { DrizzleAdminManagementService } from '../../src/Services/DrizzleAdminManagementService.js';

describe('DrizzleAdminManagementService (Validações e Conflitos)', () => {
  it('rejeita criação de clínica sem CRO ou nome com AdminError 400', async () => {
    const service = new DrizzleAdminManagementService({} as SorliviaDb);

    await expect(
      service.createClinic({
        name: 'Clínica Teste',
        technicalResponsibleName: 'Dr. João',
        technicalResponsibleCro: '',
        evaluationPriceCents: 20000,
        evaluationPolicyText: 'Consulta particular'
      })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('converte violação 23505 (slug duplicado) em AdminError 409 amigável', async () => {
    const fakeDb = {
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockRejectedValue({ code: '23505' })
        })
      })
    } as unknown as SorliviaDb;

    const service = new DrizzleAdminManagementService(fakeDb);

    await expect(
      service.createClinic({
        name: 'Clínica Duplicada',
        technicalResponsibleName: 'Dr. João',
        technicalResponsibleCro: 'CRO-SP 111111',
        evaluationPriceCents: 20000,
        evaluationPolicyText: 'Consulta particular'
      })
    ).rejects.toBeInstanceOf(AdminError);
  });

  it('rejeita regra de disponibilidade quando horário inicial >= final', async () => {
    const fakeDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: 'prof-1', clinicId: 'clinic-1' }])
          })
        })
      })
    } as unknown as SorliviaDb;

    const service = new DrizzleAdminManagementService(fakeDb);

    await expect(
      service.createAvailabilityRule('prof-1', {
        dayOfWeek: 2,
        startTimeLocal: '14:00',
        endTimeLocal: '12:00'
      })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('rejeita bloqueio de agenda quando startsAt >= endsAt', async () => {
    const service = new DrizzleAdminManagementService({} as SorliviaDb);

    await expect(
      service.createScheduleBlock('clinic-1', {
        applyToAllProfessionals: true,
        startsAt: '2026-12-30T15:00:00.000Z',
        endsAt: '2026-12-30T10:00:00.000Z',
        reason: 'Feriado'
      })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('permite criar clínica sem evaluationPriceCents e evaluationPolicyText usando defaults neutros', async () => {
    const capturedValues: Array<Record<string, unknown>> = [];
    const now = new Date('2026-12-26T12:00:00.000Z');
    const fakeDb = {
      insert: vi.fn().mockReturnValue({
        values: vi.fn((vals: Record<string, unknown>) => {
          capturedValues.push(vals);
          return {
            returning: vi.fn().mockResolvedValue([
              {
                id: 'clinic-new',
                ...vals,
                createdAt: now,
                updatedAt: now
              }
            ])
          };
        })
      })
    } as unknown as SorliviaDb;

    const service = new DrizzleAdminManagementService(fakeDb);
    const created = await service.createClinic({
      name: 'Clínica Nova',
      technicalResponsibleName: 'Dra. Ana',
      technicalResponsibleCro: 'CRO-SP 222222'
    });

    expect(created.id).toBe('clinic-new');
    expect(capturedValues[0].evaluationPriceCents).toBe(0);
    expect(String(capturedValues[0].evaluationPolicyText)).toContain('Serviços & Preços');
  });

  it('aplica COUNT(*), LIMIT e OFFSET em listServices quando paginação é informada', async () => {
    const limitMock = vi.fn();
    const offsetMock = vi.fn().mockResolvedValue([
      {
        id: 'svc-6',
        clinicId: 'clinic-1',
        name: 'Implante Dentário',
        description: 'Avaliação inicial',
        minPriceCents: 250000,
        durationMinutes: 45,
        active: true
      }
    ]);
    limitMock.mockReturnValue({ offset: offsetMock });

    let selectIndex = 0;
    const fakeDb = {
      select: vi.fn().mockImplementation(() => {
        selectIndex += 1;
        if (selectIndex === 1) {
          return {
            from: vi.fn().mockReturnValue({
              where: vi.fn().mockResolvedValue([{ total: 11 }])
            })
          };
        }
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockReturnValue({
                limit: limitMock
              })
            })
          })
        };
      })
    } as unknown as SorliviaDb;

    const service = new DrizzleAdminManagementService(fakeDb);
    const result = await service.listServices('clinic-1', { page: 2, pageSize: 5 });

    expect(limitMock).toHaveBeenCalledWith(5);
    expect(offsetMock).toHaveBeenCalledWith(5);
    expect(result.items).toHaveLength(1);
    expect(result.pagination).toEqual({
      page: 2,
      pageSize: 5,
      total: 11,
      totalPages: 3
    });
  });

  it('rejeita updateUser com AdminError 400 quando clinicId informado não existe no banco', async () => {
    let selectIndex = 0;
    const fakeDb = {
      select: vi.fn().mockImplementation(() => {
        selectIndex += 1;
        return {
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue(
                selectIndex === 1
                  ? [
                      {
                        id: '11111111-1111-4111-8111-111111111111',
                        email: 'gestor@sorlivia.com',
                        fullName: 'Gestor',
                        role: 'CLINIC_MANAGER',
                        clinicId: '22222222-2222-4222-8222-222222222222',
                        active: true,
                        createdAt: new Date()
                      }
                    ]
                  : []
              )
            })
          })
        };
      })
    } as unknown as SorliviaDb;

    const service = new DrizzleAdminManagementService(fakeDb);

    await expect(
      service.updateUser('11111111-1111-4111-8111-111111111111', {
        clinicId: '00000000-0000-4000-8000-000000000000'
      })
    ).rejects.toMatchObject({
      name: 'AdminError',
      statusCode: 400,
      message: 'Clínica informada não encontrada.'
    });
  });
});
