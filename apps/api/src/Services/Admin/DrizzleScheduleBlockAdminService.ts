import { and, asc, eq, professionals, scheduleBlocks, sql, type SorliviaDb } from '@sorlivia/db';
import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';
import type {
  CreateScheduleBlockInput,
  ScheduleBlockRecord
} from '../../Dtos/ScheduleBlockDto.js';
import { AdminError } from '../../Errors/AdminError.js';
import type { ScheduleBlockAdminService } from '../../Interfaces/Admin/ScheduleBlockAdminService.js';
import { runPaginatedQuery } from './PaginatedQueryHelper.js';

export class DrizzleScheduleBlockAdminService implements ScheduleBlockAdminService {
  constructor(private readonly db: SorliviaDb) {}

  public async listScheduleBlocks(
    clinicId: string,
    professionalId?: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ScheduleBlockRecord>> {
    const conditions = [eq(scheduleBlocks.clinicId, clinicId)];
    if (professionalId) {
      conditions.push(eq(scheduleBlocks.professionalId, professionalId));
    }
    const whereClause = and(...conditions);

    const selectFields = {
      id: scheduleBlocks.id,
      clinicId: scheduleBlocks.clinicId,
      professionalId: scheduleBlocks.professionalId,
      professionalName: professionals.name,
      startsAt: scheduleBlocks.startsAt,
      endsAt: scheduleBlocks.endsAt,
      reason: scheduleBlocks.reason
    };

    return runPaginatedQuery({
      pagination,
      fetchAll: () =>
        this.db
          .select(selectFields)
          .from(scheduleBlocks)
          .innerJoin(professionals, eq(scheduleBlocks.professionalId, professionals.id))
          .where(whereClause)
          .orderBy(asc(scheduleBlocks.startsAt)),
      fetchPage: (limit, offset) =>
        this.db
          .select(selectFields)
          .from(scheduleBlocks)
          .innerJoin(professionals, eq(scheduleBlocks.professionalId, professionals.id))
          .where(whereClause)
          .orderBy(asc(scheduleBlocks.startsAt))
          .limit(limit)
          .offset(offset),
      fetchTotal: async () => {
        const rows = await this.db
          .select({ total: sql<number>`count(*)::int` })
          .from(scheduleBlocks)
          .innerJoin(professionals, eq(scheduleBlocks.professionalId, professionals.id))
          .where(whereClause);
        return Number(rows[0]?.total ?? 0);
      },
      mapRow: (r) => ({
        id: r.id,
        clinicId: r.clinicId,
        professionalId: r.professionalId,
        professionalName: r.professionalName,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
        reason: r.reason
      })
    });
  }

  public async createScheduleBlock(
    clinicId: string,
    input: CreateScheduleBlockInput
  ): Promise<ScheduleBlockRecord[]> {
    const reason = input.reason?.trim();
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);

    if (!reason) throw new AdminError('Informe o motivo do bloqueio (ex: Férias, Feriado).', 400);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      throw new AdminError('Datas de início e fim do bloqueio são inválidas.', 400);
    }
    if (startsAt >= endsAt) {
      throw new AdminError('A data/hora de início deve ser anterior à data/hora de término.', 400);
    }

    let targetProfessionals: Array<{ id: string; name: string }> = [];

    if (input.applyToAllProfessionals || !input.professionalId) {
      targetProfessionals = await this.db
        .select({ id: professionals.id, name: professionals.name })
        .from(professionals)
        .where(and(eq(professionals.clinicId, clinicId), eq(professionals.active, true)));

      if (targetProfessionals.length === 0) {
        throw new AdminError(
          'Nenhum profissional ativo encontrado nesta clínica para aplicar o bloqueio.',
          400
        );
      }
    } else {
      const [prof] = await this.db
        .select({ id: professionals.id, name: professionals.name })
        .from(professionals)
        .where(and(eq(professionals.id, input.professionalId), eq(professionals.clinicId, clinicId)))
        .limit(1);

      if (!prof) {
        throw new AdminError('Profissional não encontrado nesta clínica.', 404);
      }
      targetProfessionals = [prof];
    }

    const inserted = await this.db
      .insert(scheduleBlocks)
      .values(
        targetProfessionals.map((p) => ({
          clinicId,
          professionalId: p.id,
          startsAt,
          endsAt,
          reason
        }))
      )
      .returning();

    const nameById = new Map(targetProfessionals.map((p) => [p.id, p.name]));

    return inserted.map((r) => ({
      id: r.id,
      clinicId: r.clinicId,
      professionalId: r.professionalId,
      professionalName: nameById.get(r.professionalId) ?? 'Profissional',
      startsAt: r.startsAt.toISOString(),
      endsAt: r.endsAt.toISOString(),
      reason: r.reason
    }));
  }

  public async deleteScheduleBlock(blockId: string): Promise<{ deleted: boolean }> {
    const deleted = await this.db
      .delete(scheduleBlocks)
      .where(eq(scheduleBlocks.id, blockId))
      .returning({ id: scheduleBlocks.id });

    if (deleted.length === 0) {
      throw new AdminError('Bloqueio não encontrado.', 404);
    }
    return { deleted: true };
  }

  public async getScheduleBlockClinicId(id: string): Promise<string | null> {
    const [row] = await this.db
      .select({ clinicId: scheduleBlocks.clinicId })
      .from(scheduleBlocks)
      .where(eq(scheduleBlocks.id, id))
      .limit(1);
    return row?.clinicId ?? null;
  }
}
