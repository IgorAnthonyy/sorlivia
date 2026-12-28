import { TimeHHMM } from '@sorlivia/core';
import { asc, availabilityRules, eq, professionals, sql, type SorliviaDb } from '@sorlivia/db';
import type {
  AvailabilityRuleRecord,
  CreateAvailabilityRuleInput
} from '../../Dtos/AvailabilityRuleDto.js';
import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';
import { AdminError } from '../../Errors/AdminError.js';
import type { AvailabilityRuleAdminService } from '../../Interfaces/Admin/AvailabilityRuleAdminService.js';
import { runPaginatedQuery } from './PaginatedQueryHelper.js';

export class DrizzleAvailabilityRuleAdminService implements AvailabilityRuleAdminService {
  constructor(private readonly db: SorliviaDb) {}

  public async listAvailabilityRules(
    professionalId: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<AvailabilityRuleRecord>> {
    const whereClause = eq(availabilityRules.professionalId, professionalId);

    return runPaginatedQuery({
      pagination,
      fetchAll: () =>
        this.db
          .select()
          .from(availabilityRules)
          .where(whereClause)
          .orderBy(asc(availabilityRules.dayOfWeek), asc(availabilityRules.startTimeLocal)),
      fetchPage: (limit, offset) =>
        this.db
          .select()
          .from(availabilityRules)
          .where(whereClause)
          .orderBy(asc(availabilityRules.dayOfWeek), asc(availabilityRules.startTimeLocal))
          .limit(limit)
          .offset(offset),
      fetchTotal: async () => {
        const rows = await this.db
          .select({ total: sql<number>`count(*)::int` })
          .from(availabilityRules)
          .where(whereClause);
        return Number(rows[0]?.total ?? 0);
      },
      mapRow: (r) => ({
        id: r.id,
        clinicId: r.clinicId,
        professionalId: r.professionalId,
        dayOfWeek: r.dayOfWeek,
        startTimeLocal: r.startTimeLocal.slice(0, 5),
        endTimeLocal: r.endTimeLocal.slice(0, 5),
        active: r.active
      })
    });
  }

  public async createAvailabilityRule(
    professionalId: string,
    input: CreateAvailabilityRuleInput
  ): Promise<AvailabilityRuleRecord> {
    const [prof] = await this.db
      .select({ id: professionals.id, clinicId: professionals.clinicId })
      .from(professionals)
      .where(eq(professionals.id, professionalId))
      .limit(1);

    if (!prof) {
      throw new AdminError('Profissional não encontrado.', 404);
    }

    if (!Number.isInteger(input.dayOfWeek) || input.dayOfWeek < 0 || input.dayOfWeek > 6) {
      throw new AdminError('Dia da semana inválido (use 0=Domingo até 6=Sábado).', 400);
    }
    if (!TimeHHMM.isValid(input.startTimeLocal) || !TimeHHMM.isValid(input.endTimeLocal)) {
      throw new AdminError('Horários devem estar no formato HH:MM.', 400);
    }
    if (input.startTimeLocal.slice(0, 5) >= input.endTimeLocal.slice(0, 5)) {
      throw new AdminError('Horário inicial deve ser menor que o horário final.', 400);
    }

    const [created] = await this.db
      .insert(availabilityRules)
      .values({
        clinicId: prof.clinicId,
        professionalId: prof.id,
        dayOfWeek: input.dayOfWeek,
        startTimeLocal: input.startTimeLocal.slice(0, 5),
        endTimeLocal: input.endTimeLocal.slice(0, 5),
        active: true
      })
      .returning();

    return {
      id: created.id,
      clinicId: created.clinicId,
      professionalId: created.professionalId,
      dayOfWeek: created.dayOfWeek,
      startTimeLocal: created.startTimeLocal.slice(0, 5),
      endTimeLocal: created.endTimeLocal.slice(0, 5),
      active: created.active
    };
  }

  public async deleteAvailabilityRule(ruleId: string): Promise<{ deleted: boolean }> {
    const deleted = await this.db
      .delete(availabilityRules)
      .where(eq(availabilityRules.id, ruleId))
      .returning({ id: availabilityRules.id });

    if (deleted.length === 0) {
      throw new AdminError('Regra de disponibilidade não encontrada.', 404);
    }
    return { deleted: true };
  }

  public async getAvailabilityRuleClinicId(id: string): Promise<string | null> {
    const [row] = await this.db
      .select({ clinicId: availabilityRules.clinicId })
      .from(availabilityRules)
      .where(eq(availabilityRules.id, id))
      .limit(1);
    return row?.clinicId ?? null;
  }
}
