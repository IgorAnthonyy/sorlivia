import { PgErrorCodes, extractPgErrorCode } from '@sorlivia/core';
import { asc, clinicServices, eq, sql, type SorliviaDb } from '@sorlivia/db';
import type {
  ClinicServiceRecord,
  CreateClinicServiceInput,
  UpdateClinicServiceInput
} from '../../Dtos/ClinicServiceDto.js';
import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';
import { AdminError } from '../../Errors/AdminError.js';
import type { ClinicServiceAdminService } from '../../Interfaces/Admin/ClinicServiceAdminService.js';
import { runPaginatedQuery } from './PaginatedQueryHelper.js';

export class DrizzleClinicServiceAdminService implements ClinicServiceAdminService {
  constructor(private readonly db: SorliviaDb) {}

  public async listServices(
    clinicId: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ClinicServiceRecord>> {
    const whereClause = eq(clinicServices.clinicId, clinicId);

    return runPaginatedQuery({
      pagination,
      fetchAll: () =>
        this.db.select().from(clinicServices).where(whereClause).orderBy(asc(clinicServices.name)),
      fetchPage: (limit, offset) =>
        this.db
          .select()
          .from(clinicServices)
          .where(whereClause)
          .orderBy(asc(clinicServices.name))
          .limit(limit)
          .offset(offset),
      fetchTotal: async () => {
        const rows = await this.db
          .select({ total: sql<number>`count(*)::int` })
          .from(clinicServices)
          .where(whereClause);
        return Number(rows[0]?.total ?? 0);
      },
      mapRow: (r) => ({
        id: r.id,
        clinicId: r.clinicId,
        name: r.name,
        description: r.description,
        minPriceCents: r.minPriceCents,
        durationMinutes: r.durationMinutes,
        active: r.active
      })
    });
  }

  public async createService(
    clinicId: string,
    input: CreateClinicServiceInput
  ): Promise<ClinicServiceRecord> {
    const name = input.name?.trim();
    if (!name) throw new AdminError('Nome do serviço é obrigatório.', 400);
    if (!Number.isFinite(input.minPriceCents) || input.minPriceCents < 0) {
      throw new AdminError('Preço mínimo deve ser um valor válido em centavos (>= 0).', 400);
    }
    const duration = input.durationMinutes ?? 45;
    if (!Number.isFinite(duration) || duration < 10 || duration > 360) {
      throw new AdminError('Duração do serviço deve ficar entre 10 e 360 minutos.', 400);
    }

    try {
      const [created] = await this.db
        .insert(clinicServices)
        .values({
          clinicId,
          name,
          description: input.description?.trim() || null,
          minPriceCents: Math.round(input.minPriceCents),
          durationMinutes: Math.round(duration),
          active: input.active ?? true
        })
        .returning();

      return {
        id: created.id,
        clinicId: created.clinicId,
        name: created.name,
        description: created.description,
        minPriceCents: created.minPriceCents,
        durationMinutes: created.durationMinutes,
        active: created.active
      };
    } catch (error) {
      if (extractPgErrorCode(error) === PgErrorCodes.UNIQUE_VIOLATION) {
        throw new AdminError('Já existe um serviço com este nome nesta clínica.', 409);
      }
      throw error;
    }
  }

  public async updateService(
    id: string,
    input: UpdateClinicServiceInput
  ): Promise<ClinicServiceRecord> {
    const updatePayload: Partial<typeof clinicServices.$inferInsert> = {
      updatedAt: new Date()
    };

    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new AdminError('Nome do serviço não pode ficar vazio.', 400);
      updatePayload.name = name;
    }
    if (input.description !== undefined) {
      updatePayload.description = input.description?.trim() || null;
    }
    if (input.minPriceCents !== undefined) {
      if (!Number.isFinite(input.minPriceCents) || input.minPriceCents < 0) {
        throw new AdminError('Preço mínimo inválido.', 400);
      }
      updatePayload.minPriceCents = Math.round(input.minPriceCents);
    }
    if (input.durationMinutes !== undefined) {
      if (
        !Number.isFinite(input.durationMinutes) ||
        input.durationMinutes < 10 ||
        input.durationMinutes > 360
      ) {
        throw new AdminError('Duração deve ficar entre 10 e 360 minutos.', 400);
      }
      updatePayload.durationMinutes = Math.round(input.durationMinutes);
    }
    if (input.active !== undefined) {
      updatePayload.active = input.active;
    }

    try {
      const [updated] = await this.db
        .update(clinicServices)
        .set(updatePayload)
        .where(eq(clinicServices.id, id))
        .returning();

      if (!updated) {
        throw new AdminError('Serviço não encontrado.', 404);
      }

      return {
        id: updated.id,
        clinicId: updated.clinicId,
        name: updated.name,
        description: updated.description,
        minPriceCents: updated.minPriceCents,
        durationMinutes: updated.durationMinutes,
        active: updated.active
      };
    } catch (error) {
      if (error instanceof AdminError) throw error;
      if (extractPgErrorCode(error) === PgErrorCodes.UNIQUE_VIOLATION) {
        throw new AdminError('Já existe outro serviço com este nome nesta clínica.', 409);
      }
      throw error;
    }
  }

  public async deleteService(id: string): Promise<{ deleted: boolean; message: string }> {
    const deleted = await this.db
      .delete(clinicServices)
      .where(eq(clinicServices.id, id))
      .returning({ id: clinicServices.id });

    if (deleted.length === 0) {
      throw new AdminError('Serviço não encontrado.', 404);
    }
    return { deleted: true, message: 'Serviço removido com sucesso.' };
  }

  public async getServiceClinicId(id: string): Promise<string | null> {
    const [row] = await this.db
      .select({ clinicId: clinicServices.clinicId })
      .from(clinicServices)
      .where(eq(clinicServices.id, id))
      .limit(1);
    return row?.clinicId ?? null;
  }
}
