import crypto from 'node:crypto';
import {
  and,
  appUsers,
  appointments,
  asc,
  availabilityRules,
  clinicServices,
  clinics,
  eq,
  hashPassword,
  professionals,
  scheduleBlocks,
  sql,
  type SorliviaDb
} from '@sorlivia/db';
import type {
  AppUserAdminRecord,
  CreateAppUserInput,
  UpdateAppUserInput
} from '../Dtos/AppUserAdminDto.js';
import type {
  AvailabilityRuleRecord,
  CreateAvailabilityRuleInput
} from '../Dtos/AvailabilityRuleDto.js';
import type {
  BusinessHoursMap,
  ClinicAdminRecord,
  CreateClinicInput,
  UpdateClinicInput
} from '../Dtos/ClinicAdminDto.js';
import type {
  ClinicServiceRecord,
  CreateClinicServiceInput,
  UpdateClinicServiceInput
} from '../Dtos/ClinicServiceDto.js';
import type {
  CreateProfessionalInput,
  ProfessionalAdminRecord,
  UpdateProfessionalInput
} from '../Dtos/ProfessionalAdminDto.js';
import type {
  CreateScheduleBlockInput,
  ScheduleBlockRecord
} from '../Dtos/ScheduleBlockDto.js';
import type { PaginatedResult, PaginationQueryParams } from '../Dtos/PaginationMetaDto.js';
import { AdminError } from '../Errors/AdminError.js';
import { getPgErrorCode, isValidUuid } from '../Http/UuidValidator.js';
import { buildPaginationMeta } from '../Http/PaginationQueryParser.js';
import type { AdminManagementService } from '../Interfaces/AdminManagementService.js';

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

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function isPgUniqueViolation(error: unknown): boolean {
  const err = error as { code?: string; cause?: { code?: string } };
  return (err?.code ?? err?.cause?.code) === '23505';
}

function isValidTimeHHMM(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value.trim());
}

export class DrizzleAdminManagementService implements AdminManagementService {
  constructor(private readonly db: SorliviaDb) {}

  public async listClinics(
    filterClinicId?: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ClinicAdminRecord>> {
    const whereClause = filterClinicId ? eq(clinics.id, filterClinicId) : undefined;

    if (!pagination) {
      const baseQuery = this.db.select().from(clinics);
      const rows = whereClause
        ? await baseQuery.where(whereClause).orderBy(asc(clinics.createdAt))
        : await baseQuery.orderBy(asc(clinics.createdAt));
      const items = rows.map((r) => this.toClinicRecord(r));
      return { items, pagination: buildPaginationMeta(items.length) };
    }

    const offset = (pagination.page - 1) * pagination.pageSize;
    const countQuery = this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(clinics);
    const dataQuery = this.db.select().from(clinics);

    const [countRows, rows] = await Promise.all([
      whereClause ? countQuery.where(whereClause) : countQuery,
      (whereClause ? dataQuery.where(whereClause) : dataQuery)
        .orderBy(asc(clinics.createdAt))
        .limit(pagination.pageSize)
        .offset(offset)
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    return {
      items: rows.map((r) => this.toClinicRecord(r)),
      pagination: buildPaginationMeta(total, pagination)
    };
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

    const slug = slugify(input.slug?.trim() || name);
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
          timezone: input.timezone?.trim() || 'America/Sao_Paulo',
          businessHoursJson: input.businessHoursJson ?? DEFAULT_BUSINESS_HOURS,
          emergencyPhone: input.emergencyPhone?.trim() || null,
          metaPhoneNumberId: input.metaPhoneNumberId?.trim() || null,
          metaWabaId: input.metaWabaId?.trim() || null
        })
        .returning();

      return this.toClinicRecord(created);
    } catch (error) {
      if (isPgUniqueViolation(error)) {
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
      const slug = slugify(input.slug.trim());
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
      updatePayload.timezone = input.timezone.trim() || 'America/Sao_Paulo';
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
      if (isPgUniqueViolation(error)) {
        throw new AdminError(
          'Slug ou WhatsApp Phone Number ID já está em uso por outra clínica.',
          409
        );
      }
      throw error;
    }
  }

  public async deleteClinic(id: string): Promise<{ deleted: boolean; message: string }> {
    const [existing] = await this.db.select({ id: clinics.id }).from(clinics).where(eq(clinics.id, id)).limit(1);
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

  public async listProfessionals(
    clinicId: string,
    publicBaseUrl: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ProfessionalAdminRecord>> {
    const whereClause = eq(professionals.clinicId, clinicId);

    if (!pagination) {
      const rows = await this.db
        .select()
        .from(professionals)
        .where(whereClause)
        .orderBy(asc(professionals.name));
      const items = rows.map((r) => this.toProfessionalRecord(r, publicBaseUrl));
      return { items, pagination: buildPaginationMeta(items.length) };
    }

    const offset = (pagination.page - 1) * pagination.pageSize;
    const [countRows, rows] = await Promise.all([
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(professionals)
        .where(whereClause),
      this.db
        .select()
        .from(professionals)
        .where(whereClause)
        .orderBy(asc(professionals.name))
        .limit(pagination.pageSize)
        .offset(offset)
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    return {
      items: rows.map((r) => this.toProfessionalRecord(r, publicBaseUrl)),
      pagination: buildPaginationMeta(total, pagination)
    };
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

  public async listAvailabilityRules(
    professionalId: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<AvailabilityRuleRecord>> {
    const whereClause = eq(availabilityRules.professionalId, professionalId);
    const mapRow = (r: typeof availabilityRules.$inferSelect): AvailabilityRuleRecord => ({
      id: r.id,
      clinicId: r.clinicId,
      professionalId: r.professionalId,
      dayOfWeek: r.dayOfWeek,
      startTimeLocal: r.startTimeLocal.slice(0, 5),
      endTimeLocal: r.endTimeLocal.slice(0, 5),
      active: r.active
    });

    if (!pagination) {
      const rows = await this.db
        .select()
        .from(availabilityRules)
        .where(whereClause)
        .orderBy(asc(availabilityRules.dayOfWeek), asc(availabilityRules.startTimeLocal));
      const items = rows.map(mapRow);
      return { items, pagination: buildPaginationMeta(items.length) };
    }

    const offset = (pagination.page - 1) * pagination.pageSize;
    const [countRows, rows] = await Promise.all([
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(availabilityRules)
        .where(whereClause),
      this.db
        .select()
        .from(availabilityRules)
        .where(whereClause)
        .orderBy(asc(availabilityRules.dayOfWeek), asc(availabilityRules.startTimeLocal))
        .limit(pagination.pageSize)
        .offset(offset)
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    return {
      items: rows.map(mapRow),
      pagination: buildPaginationMeta(total, pagination)
    };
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
    if (!isValidTimeHHMM(input.startTimeLocal) || !isValidTimeHHMM(input.endTimeLocal)) {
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

    const mapRow = (r: {
      id: string;
      clinicId: string;
      professionalId: string;
      professionalName: string;
      startsAt: Date;
      endsAt: Date;
      reason: string;
    }): ScheduleBlockRecord => ({
      id: r.id,
      clinicId: r.clinicId,
      professionalId: r.professionalId,
      professionalName: r.professionalName,
      startsAt: r.startsAt.toISOString(),
      endsAt: r.endsAt.toISOString(),
      reason: r.reason
    });

    if (!pagination) {
      const rows = await this.db
        .select(selectFields)
        .from(scheduleBlocks)
        .innerJoin(professionals, eq(scheduleBlocks.professionalId, professionals.id))
        .where(whereClause)
        .orderBy(asc(scheduleBlocks.startsAt));
      const items = rows.map(mapRow);
      return { items, pagination: buildPaginationMeta(items.length) };
    }

    const offset = (pagination.page - 1) * pagination.pageSize;
    const [countRows, rows] = await Promise.all([
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(scheduleBlocks)
        .innerJoin(professionals, eq(scheduleBlocks.professionalId, professionals.id))
        .where(whereClause),
      this.db
        .select(selectFields)
        .from(scheduleBlocks)
        .innerJoin(professionals, eq(scheduleBlocks.professionalId, professionals.id))
        .where(whereClause)
        .orderBy(asc(scheduleBlocks.startsAt))
        .limit(pagination.pageSize)
        .offset(offset)
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    return {
      items: rows.map(mapRow),
      pagination: buildPaginationMeta(total, pagination)
    };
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

  public async listServices(
    clinicId: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ClinicServiceRecord>> {
    const whereClause = eq(clinicServices.clinicId, clinicId);
    const mapRow = (r: typeof clinicServices.$inferSelect): ClinicServiceRecord => ({
      id: r.id,
      clinicId: r.clinicId,
      name: r.name,
      description: r.description,
      minPriceCents: r.minPriceCents,
      durationMinutes: r.durationMinutes,
      active: r.active
    });

    if (!pagination) {
      const rows = await this.db
        .select()
        .from(clinicServices)
        .where(whereClause)
        .orderBy(asc(clinicServices.name));
      const items = rows.map(mapRow);
      return { items, pagination: buildPaginationMeta(items.length) };
    }

    const offset = (pagination.page - 1) * pagination.pageSize;
    const [countRows, rows] = await Promise.all([
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(clinicServices)
        .where(whereClause),
      this.db
        .select()
        .from(clinicServices)
        .where(whereClause)
        .orderBy(asc(clinicServices.name))
        .limit(pagination.pageSize)
        .offset(offset)
    ]);

    const total = Number(countRows[0]?.total ?? 0);
    return {
      items: rows.map(mapRow),
      pagination: buildPaginationMeta(total, pagination)
    };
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
      if (isPgUniqueViolation(error)) {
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
      if (isPgUniqueViolation(error)) {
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

  public async listUsers(
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<AppUserAdminRecord>> {
    const clinicsPromise = this.db.select({ id: clinics.id, name: clinics.name }).from(clinics);

    if (!pagination) {
      const [usersList, clinicsList] = await Promise.all([
        this.db.select().from(appUsers).orderBy(asc(appUsers.createdAt)),
        clinicsPromise
      ]);
      const clinicNameById = new Map(clinicsList.map((c) => [c.id, c.name]));
      const items = usersList.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        clinicId: u.clinicId,
        clinicName: u.clinicId ? (clinicNameById.get(u.clinicId) ?? null) : null,
        active: u.active,
        createdAt: u.createdAt.toISOString()
      }));
      return { items, pagination: buildPaginationMeta(items.length) };
    }

    const offset = (pagination.page - 1) * pagination.pageSize;
    const [countRows, usersList, clinicsList] = await Promise.all([
      this.db.select({ total: sql<number>`count(*)::int` }).from(appUsers),
      this.db
        .select()
        .from(appUsers)
        .orderBy(asc(appUsers.createdAt))
        .limit(pagination.pageSize)
        .offset(offset),
      clinicsPromise
    ]);

    const clinicNameById = new Map(clinicsList.map((c) => [c.id, c.name]));
    const total = Number(countRows[0]?.total ?? 0);
    return {
      items: usersList.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        clinicId: u.clinicId,
        clinicName: u.clinicId ? (clinicNameById.get(u.clinicId) ?? null) : null,
        active: u.active,
        createdAt: u.createdAt.toISOString()
      })),
      pagination: buildPaginationMeta(total, pagination)
    };
  }

  public async createUser(input: CreateAppUserInput): Promise<AppUserAdminRecord> {
    const email = input.email?.trim().toLowerCase();
    const fullName = input.fullName?.trim();
    const password = input.password ?? '';
    const role = input.role;

    if (!email || !email.includes('@')) {
      throw new AdminError('Informe um e-mail válido.', 400);
    }
    if (!fullName) {
      throw new AdminError('Nome completo do usuário é obrigatório.', 400);
    }
    if (password.length < 6) {
      throw new AdminError('A senha deve ter pelo menos 6 caracteres.', 400);
    }
    if (role !== 'SORLIVIA_ADMIN' && role !== 'CLINIC_MANAGER') {
      throw new AdminError('Perfil inválido. Use SORLIVIA_ADMIN ou CLINIC_MANAGER.', 400);
    }

    const clinicId = role === 'CLINIC_MANAGER' ? (input.clinicId?.trim() || null) : null;
    if (role === 'CLINIC_MANAGER' && !clinicId) {
      throw new AdminError('Gestor de clínica precisa estar vinculado a uma clínica.', 400);
    }

    let clinicName: string | null = null;
    if (clinicId) {
      const [clinic] = await this.db
        .select({ id: clinics.id, name: clinics.name })
        .from(clinics)
        .where(eq(clinics.id, clinicId))
        .limit(1);
      if (!clinic) {
        throw new AdminError('Clínica vinculada não encontrada.', 404);
      }
      clinicName = clinic.name;
    }

    try {
      const [created] = await this.db
        .insert(appUsers)
        .values({
          email,
          fullName,
          passwordHash: hashPassword(password),
          role,
          clinicId,
          active: input.active ?? true
        })
        .returning();

      return {
        id: created.id,
        email: created.email,
        fullName: created.fullName,
        role: created.role,
        clinicId: created.clinicId,
        clinicName,
        active: created.active,
        createdAt: created.createdAt.toISOString()
      };
    } catch (error) {
      if (isPgUniqueViolation(error)) {
        throw new AdminError('Já existe um usuário cadastrado com este e-mail.', 409);
      }
      throw error;
    }
  }

  public async updateUser(id: string, input: UpdateAppUserInput): Promise<AppUserAdminRecord> {
    const [existing] = await this.db
      .select()
      .from(appUsers)
      .where(eq(appUsers.id, id))
      .limit(1);

    if (!existing) {
      throw new AdminError('Usuário não encontrado.', 404);
    }

    const nextRole = input.role ?? existing.role;
    const nextClinicId =
      nextRole === 'SORLIVIA_ADMIN'
        ? null
        : input.clinicId !== undefined
          ? input.clinicId?.trim() || null
          : existing.clinicId;

    if (nextRole === 'CLINIC_MANAGER' && !nextClinicId) {
      throw new AdminError('Gestor de clínica precisa estar vinculado a uma clínica.', 400);
    }

    let resolvedClinicName: string | null = null;
    if (nextClinicId) {
      if (!isValidUuid(nextClinicId)) {
        throw new AdminError('Identificador de clínica inválido.', 400);
      }
      const [targetClinic] = await this.db
        .select({ id: clinics.id, name: clinics.name })
        .from(clinics)
        .where(eq(clinics.id, nextClinicId))
        .limit(1);
      if (!targetClinic) {
        throw new AdminError('Clínica informada não encontrada.', 400);
      }
      resolvedClinicName = targetClinic.name;
    }

    const updatePayload: Partial<typeof appUsers.$inferInsert> = {
      role: nextRole,
      clinicId: nextClinicId,
      updatedAt: new Date()
    };

    if (input.fullName !== undefined) {
      const fullName = input.fullName.trim();
      if (!fullName) throw new AdminError('Nome completo não pode ficar vazio.', 400);
      updatePayload.fullName = fullName;
    }
    if (input.password !== undefined && input.password.length > 0) {
      if (input.password.length < 6) {
        throw new AdminError('A nova senha deve ter pelo menos 6 caracteres.', 400);
      }
      updatePayload.passwordHash = hashPassword(input.password);
    }
    if (input.active !== undefined) {
      updatePayload.active = input.active;
    }

    let updated: typeof appUsers.$inferSelect;
    try {
      [updated] = await this.db
        .update(appUsers)
        .set(updatePayload)
        .where(eq(appUsers.id, id))
        .returning();
    } catch (error) {
      if (getPgErrorCode(error) === '23503') {
        throw new AdminError('Clínica informada não encontrada.', 400);
      }
      throw error;
    }

    return {
      id: updated.id,
      email: updated.email,
      fullName: updated.fullName,
      role: updated.role,
      clinicId: updated.clinicId,
      clinicName: resolvedClinicName,
      active: updated.active,
      createdAt: updated.createdAt.toISOString()
    };
  }

  public async deleteUser(
    id: string,
    actorUserId: string
  ): Promise<{ deleted: boolean; message: string }> {
    if (id === actorUserId) {
      throw new AdminError('Você não pode excluir o próprio usuário atualmente logado.', 400);
    }

    const deleted = await this.db
      .delete(appUsers)
      .where(eq(appUsers.id, id))
      .returning({ id: appUsers.id });

    if (deleted.length === 0) {
      throw new AdminError('Usuário não encontrado.', 404);
    }
    return { deleted: true, message: 'Usuário removido com sucesso.' };
  }

  public async getProfessionalClinicId(id: string): Promise<string | null> {
    const [row] = await this.db
      .select({ clinicId: professionals.clinicId })
      .from(professionals)
      .where(eq(professionals.id, id))
      .limit(1);
    return row?.clinicId ?? null;
  }

  public async getAvailabilityRuleClinicId(id: string): Promise<string | null> {
    const [row] = await this.db
      .select({ clinicId: availabilityRules.clinicId })
      .from(availabilityRules)
      .where(eq(availabilityRules.id, id))
      .limit(1);
    return row?.clinicId ?? null;
  }

  public async getScheduleBlockClinicId(id: string): Promise<string | null> {
    const [row] = await this.db
      .select({ clinicId: scheduleBlocks.clinicId })
      .from(scheduleBlocks)
      .where(eq(scheduleBlocks.id, id))
      .limit(1);
    return row?.clinicId ?? null;
  }

  public async getServiceClinicId(id: string): Promise<string | null> {
    const [row] = await this.db
      .select({ clinicId: clinicServices.clinicId })
      .from(clinicServices)
      .where(eq(clinicServices.id, id))
      .limit(1);
    return row?.clinicId ?? null;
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
