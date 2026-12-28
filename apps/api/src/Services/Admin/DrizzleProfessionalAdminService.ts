import crypto from 'node:crypto';
import { appointments, asc, clinics, eq, professionals, sql, type SorliviaDb } from '@sorlivia/db';
import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';
import type {
  CreateProfessionalInput,
  ProfessionalAdminRecord,
  UpdateProfessionalInput
} from '../../Dtos/ProfessionalAdminDto.js';
import { AdminError } from '../../Errors/AdminError.js';
import type { ProfessionalAdminService } from '../../Interfaces/Admin/ProfessionalAdminService.js';
import { runPaginatedQuery } from './PaginatedQueryHelper.js';

export class DrizzleProfessionalAdminService implements ProfessionalAdminService {
  constructor(private readonly db: SorliviaDb) {}

  public async listProfessionals(
    clinicId: string,
    publicBaseUrl: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ProfessionalAdminRecord>> {
    const whereClause = eq(professionals.clinicId, clinicId);

    return runPaginatedQuery({
      pagination,
      fetchAll: () =>
        this.db.select().from(professionals).where(whereClause).orderBy(asc(professionals.name)),
      fetchPage: (limit, offset) =>
        this.db
          .select()
          .from(professionals)
          .where(whereClause)
          .orderBy(asc(professionals.name))
          .limit(limit)
          .offset(offset),
      fetchTotal: async () => {
        const rows = await this.db
          .select({ total: sql<number>`count(*)::int` })
          .from(professionals)
          .where(whereClause);
        return Number(rows[0]?.total ?? 0);
      },
      mapRow: (r) => this.toProfessionalRecord(r, publicBaseUrl)
    });
  }

  public async createProfessional(
    clinicId: string,
    input: CreateProfessionalInput,
    publicBaseUrl: string
  ): Promise<ProfessionalAdminRecord> {
    const [clinic] = await this.db
      .select({ id: clinics.id })
      .from(clinics)
      .where(eq(clinics.id, clinicId))
      .limit(1);
    if (!clinic) {
      throw new AdminError('Clínica não encontrada.', 404);
    }

    const name = input.name?.trim();
    const cro = input.cro?.trim();
    const specialties = (input.specialties ?? []).map((s) => s.trim()).filter(Boolean);
    const duration = input.defaultEvaluationMinutes ?? 45;

    if (!name) throw new AdminError('Nome do profissional é obrigatório.', 400);
    if (!cro) throw new AdminError('CRO do profissional é obrigatório.', 400);
    if (specialties.length === 0) {
      throw new AdminError('Informe ao menos uma especialidade para o profissional.', 400);
    }
    if (!Number.isFinite(duration) || duration < 10 || duration > 240) {
      throw new AdminError('Duração padrão da avaliação deve ficar entre 10 e 240 minutos.', 400);
    }

    const [created] = await this.db
      .insert(professionals)
      .values({
        clinicId,
        name,
        cro,
        specialties,
        defaultEvaluationMinutes: Math.round(duration),
        active: input.active ?? true,
        calendarMirrorEnabled: input.calendarMirrorEnabled ?? true
      })
      .returning();

    return this.toProfessionalRecord(created, publicBaseUrl);
  }

  public async updateProfessional(
    id: string,
    input: UpdateProfessionalInput,
    publicBaseUrl: string
  ): Promise<ProfessionalAdminRecord> {
    const updatePayload: Partial<typeof professionals.$inferInsert> = {
      updatedAt: new Date()
    };

    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new AdminError('Nome do profissional não pode ficar vazio.', 400);
      updatePayload.name = name;
    }
    if (input.cro !== undefined) {
      const cro = input.cro.trim();
      if (!cro) throw new AdminError('CRO não pode ficar vazio.', 400);
      updatePayload.cro = cro;
    }
    if (input.specialties !== undefined) {
      const specialties = input.specialties.map((s) => s.trim()).filter(Boolean);
      if (specialties.length === 0) {
        throw new AdminError('Informe ao menos uma especialidade.', 400);
      }
      updatePayload.specialties = specialties;
    }
    if (input.defaultEvaluationMinutes !== undefined) {
      if (
        !Number.isFinite(input.defaultEvaluationMinutes) ||
        input.defaultEvaluationMinutes < 10 ||
        input.defaultEvaluationMinutes > 240
      ) {
        throw new AdminError('Duração deve ficar entre 10 e 240 minutos.', 400);
      }
      updatePayload.defaultEvaluationMinutes = Math.round(input.defaultEvaluationMinutes);
    }
    if (input.active !== undefined) {
      updatePayload.active = input.active;
    }
    if (input.calendarMirrorEnabled !== undefined) {
      updatePayload.calendarMirrorEnabled = input.calendarMirrorEnabled;
    }

    const [updated] = await this.db
      .update(professionals)
      .set(updatePayload)
      .where(eq(professionals.id, id))
      .returning();

    if (!updated) {
      throw new AdminError('Profissional não encontrado.', 404);
    }

    return this.toProfessionalRecord(updated, publicBaseUrl);
  }

  public async deleteProfessional(
    id: string
  ): Promise<{ deleted: boolean; deactivated: boolean; message: string }> {
    const [existing] = await this.db
      .select({ id: professionals.id })
      .from(professionals)
      .where(eq(professionals.id, id))
      .limit(1);
    if (!existing) {
      throw new AdminError('Profissional não encontrado.', 404);
    }

    const linkedAppts = await this.db
      .select({ id: appointments.id })
      .from(appointments)
      .where(eq(appointments.professionalId, id))
      .limit(1);

    if (linkedAppts.length > 0) {
      await this.db
        .update(professionals)
        .set({ active: false, calendarMirrorEnabled: false, updatedAt: new Date() })
        .where(eq(professionals.id, id));
      return {
        deleted: false,
        deactivated: true,
        message:
          'Profissional possui agendamentos vinculados; foi desativado e teve o espelho .ics revogado preservando o histórico.'
      };
    }

    await this.db.delete(professionals).where(eq(professionals.id, id));
    return {
      deleted: true,
      deactivated: false,
      message: 'Profissional removido com sucesso.'
    };
  }

  public async rotateProfessionalIcsToken(
    id: string,
    publicBaseUrl: string
  ): Promise<{ id: string; calendarToken: string; icsUrl: string }> {
    const newToken = crypto.randomUUID();
    const [updated] = await this.db
      .update(professionals)
      .set({
        calendarToken: newToken,
        calendarMirrorEnabled: true,
        updatedAt: new Date()
      })
      .where(eq(professionals.id, id))
      .returning();

    if (!updated) {
      throw new AdminError('Profissional não encontrado.', 404);
    }

    const cleanBase = publicBaseUrl.replace(/\/$/, '');
    return {
      id: updated.id,
      calendarToken: updated.calendarToken,
      icsUrl: `${cleanBase}/api/calendar-feed/${updated.calendarToken}.ics`
    };
  }

  public async getProfessionalClinicId(id: string): Promise<string | null> {
    const [row] = await this.db
      .select({ clinicId: professionals.clinicId })
      .from(professionals)
      .where(eq(professionals.id, id))
      .limit(1);
    return row?.clinicId ?? null;
  }

  private toProfessionalRecord(
    row: typeof professionals.$inferSelect,
    publicBaseUrl: string
  ): ProfessionalAdminRecord {
    const cleanBase = publicBaseUrl.replace(/\/$/, '');
    return {
      id: row.id,
      clinicId: row.clinicId,
      name: row.name,
      cro: row.cro,
      specialties: row.specialties,
      defaultEvaluationMinutes: row.defaultEvaluationMinutes,
      calendarToken: row.calendarToken,
      icsUrl: `${cleanBase}/api/calendar-feed/${row.calendarToken}.ics`,
      calendarMirrorEnabled: row.calendarMirrorEnabled,
      active: row.active,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString()
    };
  }
}
