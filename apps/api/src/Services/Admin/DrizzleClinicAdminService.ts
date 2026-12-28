import {
  ClinicSlug,
  DEFAULT_TIMEZONE,
  PgErrorCodes,
  extractPgErrorCode
} from '@sorlivia/core';
import { appointments, asc, clinics, eq, sql, type SorliviaDb } from '@sorlivia/db';
import type {
  BusinessHoursMap,
  ClinicAdminRecord,
  CreateClinicInput,
  UpdateClinicInput
} from '../../Dtos/ClinicAdminDto.js';
import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';
import { AdminError } from '../../Errors/AdminError.js';
import type { ClinicAdminService } from '../../Interfaces/Admin/ClinicAdminService.js';
import { runPaginatedQuery } from './PaginatedQueryHelper.js';

const DEFAULT_EVALUATION_PRICE_CENTS = 0;
const DEFAULT_EVALUATION_POLICY_TEXT =
  'Valores e descrições dos atendimentos configurados em Serviços & Preços, conforme normas do CFO.';

const DEFAULT_BUSINESS_HOURS: BusinessHoursMap = {
  monday: { start: '08:30', end: '18:30' },
  tuesday: { start: '08:30', end: '18:30' },
  wednesday: { start: '08:30', end: '18:30' },
  thursday: { start: '08:30', end: '18:30' },
  friday: { start: '08:30', end: '18:00' },
  saturday: { start: '08:30', end: '12:30' }
};

export class DrizzleClinicAdminService implements ClinicAdminService {
  constructor(private readonly db: SorliviaDb) {}

  public async listClinics(
    filterClinicId?: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ClinicAdminRecord>> {
    const whereClause = filterClinicId ? eq(clinics.id, filterClinicId) : undefined;

    return runPaginatedQuery({
      pagination,
      fetchAll: async () => {
        const q = this.db.select().from(clinics);
        return whereClause
          ? q.where(whereClause).orderBy(asc(clinics.createdAt))
          : q.orderBy(asc(clinics.createdAt));
      },
      fetchPage: async (limit, offset) => {
        const q = this.db.select().from(clinics);
        return (whereClause ? q.where(whereClause) : q)
          .orderBy(asc(clinics.createdAt))
          .limit(limit)
          .offset(offset);
      },
      fetchTotal: async () => {
        const q = this.db.select({ total: sql<number>`count(*)::int` }).from(clinics);
        const rows = await (whereClause ? q.where(whereClause) : q);
        return Number(rows[0]?.total ?? 0);
      },
      mapRow: (r) => this.toClinicRecord(r)
    });
  }

  public async createClinic(input: CreateClinicInput): Promise<ClinicAdminRecord> {
    const name = input.name?.trim();
    const technicalResponsibleName = input.technicalResponsibleName?.trim();
    const technicalResponsibleCro = input.technicalResponsibleCro?.trim();
    const evaluationPolicyText =
      input.evaluationPolicyText?.trim() || DEFAULT_EVALUATION_POLICY_TEXT;
    const evaluationPriceCents =
      input.evaluationPriceCents !== undefined
        ? input.evaluationPriceCents
        : DEFAULT_EVALUATION_PRICE_CENTS;

    if (!name) throw new AdminError('Nome da clínica é obrigatório.', 400);
    if (!technicalResponsibleName) {
      throw new AdminError('Nome do Responsável Técnico é obrigatório (regra CFO).', 400);
    }
    if (!technicalResponsibleCro) {
      throw new AdminError('CRO do Responsável Técnico é obrigatório (regra CFO).', 400);
    }
    if (!Number.isFinite(evaluationPriceCents) || evaluationPriceCents < 0) {
      throw new AdminError('Valor da avaliação deve ser um número válido.', 400);
    }

    const slug = ClinicSlug.slugify(input.slug?.trim() || name);
    if (!slug) throw new AdminError('Slug da clínica inválido.', 400);

    try {
      const [created] = await this.db
        .insert(clinics)
        .values({
          name,
          slug,
          technicalResponsibleName,
          technicalResponsibleCro,
          evaluationPriceCents: Math.round(evaluationPriceCents),
          evaluationPolicyText,
          timezone: input.timezone?.trim() || DEFAULT_TIMEZONE,
          businessHoursJson: input.businessHoursJson ?? DEFAULT_BUSINESS_HOURS,
          emergencyPhone: input.emergencyPhone?.trim() || null,
          metaPhoneNumberId: input.metaPhoneNumberId?.trim() || null,
          metaWabaId: input.metaWabaId?.trim() || null
        })
        .returning();

      return this.toClinicRecord(created);
    } catch (error) {
      if (extractPgErrorCode(error) === PgErrorCodes.UNIQUE_VIOLATION) {
        throw new AdminError(
          'Já existe uma clínica com este slug ou WhatsApp Phone Number ID.',
          409
        );
      }
      throw error;
    }
  }

  public async updateClinic(id: string, input: UpdateClinicInput): Promise<ClinicAdminRecord> {
    const updatePayload: Partial<typeof clinics.$inferInsert> = {
      updatedAt: new Date()
    };

    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new AdminError('Nome da clínica não pode ficar vazio.', 400);
      updatePayload.name = name;
    }
    if (input.slug !== undefined) {
      const slug = ClinicSlug.slugify(input.slug.trim());
      if (!slug) throw new AdminError('Slug inválido.', 400);
      updatePayload.slug = slug;
    }
    if (input.technicalResponsibleName !== undefined) {
      updatePayload.technicalResponsibleName = input.technicalResponsibleName.trim();
    }
    if (input.technicalResponsibleCro !== undefined) {
      updatePayload.technicalResponsibleCro = input.technicalResponsibleCro.trim();
    }
    if (input.evaluationPriceCents !== undefined) {
      if (!Number.isFinite(input.evaluationPriceCents) || input.evaluationPriceCents < 0) {
        throw new AdminError('Valor da avaliação inválido.', 400);
      }
      updatePayload.evaluationPriceCents = Math.round(input.evaluationPriceCents);
    }
    if (input.evaluationPolicyText !== undefined) {
      updatePayload.evaluationPolicyText = input.evaluationPolicyText.trim();
    }
    if (input.timezone !== undefined) {
      updatePayload.timezone = input.timezone.trim() || DEFAULT_TIMEZONE;
    }
    if (input.businessHoursJson !== undefined) {
      updatePayload.businessHoursJson = input.businessHoursJson;
    }
    if (input.emergencyPhone !== undefined) {
      updatePayload.emergencyPhone = input.emergencyPhone?.trim() || null;
    }
    if (input.metaPhoneNumberId !== undefined) {
      updatePayload.metaPhoneNumberId = input.metaPhoneNumberId?.trim() || null;
    }
    if (input.metaWabaId !== undefined) {
      updatePayload.metaWabaId = input.metaWabaId?.trim() || null;
    }

    try {
      const [updated] = await this.db
        .update(clinics)
        .set(updatePayload)
        .where(eq(clinics.id, id))
        .returning();

      if (!updated) {
        throw new AdminError('Clínica não encontrada.', 404);
      }

      return this.toClinicRecord(updated);
    } catch (error) {
      if (error instanceof AdminError) throw error;
      if (extractPgErrorCode(error) === PgErrorCodes.UNIQUE_VIOLATION) {
        throw new AdminError(
          'Slug ou WhatsApp Phone Number ID já está em uso por outra clínica.',
          409
        );
      }
      throw error;
    }
  }

  public async deleteClinic(id: string): Promise<{ deleted: boolean; message: string }> {
    const [existing] = await this.db
      .select({ id: clinics.id })
      .from(clinics)
      .where(eq(clinics.id, id))
      .limit(1);
    if (!existing) {
      throw new AdminError('Clínica não encontrada.', 404);
    }

    const linkedAppointments = await this.db
      .select({ id: appointments.id })
      .from(appointments)
      .where(eq(appointments.clinicId, id))
      .limit(1);

    if (linkedAppointments.length > 0) {
      throw new AdminError(
        'Não é possível excluir esta clínica pois existem agendamentos vinculados. Remova ou desative os profissionais em vez de apagar o histórico.',
        409
      );
    }

    await this.db.delete(clinics).where(eq(clinics.id, id));
    return { deleted: true, message: 'Clínica removida com sucesso.' };
  }

  private toClinicRecord(row: typeof clinics.$inferSelect): ClinicAdminRecord {
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      technicalResponsibleName: row.technicalResponsibleName,
      technicalResponsibleCro: row.technicalResponsibleCro,
      evaluationPriceCents: row.evaluationPriceCents,
      evaluationPolicyText: row.evaluationPolicyText,
      timezone: row.timezone,
      businessHoursJson: (row.businessHoursJson ?? DEFAULT_BUSINESS_HOURS) as BusinessHoursMap,
      emergencyPhone: row.emergencyPhone,
      metaPhoneNumberId: row.metaPhoneNumberId,
      metaWabaId: row.metaWabaId,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString()
    };
  }
}
