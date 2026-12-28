import { PgErrorCodes, extractPgErrorCode } from '@sorlivia/core';
import { appUsers, asc, clinics, eq, hashPassword, sql, type SorliviaDb } from '@sorlivia/db';
import type {
  AppUserAdminRecord,
  CreateAppUserInput,
  UpdateAppUserInput
} from '../../Dtos/AppUserAdminDto.js';
import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';
import { AdminError } from '../../Errors/AdminError.js';
import { isValidUuid } from '../../Http/UuidValidator.js';
import type { AppUserAdminService } from '../../Interfaces/Admin/AppUserAdminService.js';
import { runPaginatedQuery } from './PaginatedQueryHelper.js';

export class DrizzleAppUserAdminService implements AppUserAdminService {
  constructor(private readonly db: SorliviaDb) {}

  public async listUsers(
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<AppUserAdminRecord>> {
    const clinicsList = await this.db
      .select({ id: clinics.id, name: clinics.name })
      .from(clinics);
    const clinicNameById = new Map(clinicsList.map((c) => [c.id, c.name]));

    return runPaginatedQuery({
      pagination,
      fetchAll: () => this.db.select().from(appUsers).orderBy(asc(appUsers.createdAt)),
      fetchPage: (limit, offset) =>
        this.db
          .select()
          .from(appUsers)
          .orderBy(asc(appUsers.createdAt))
          .limit(limit)
          .offset(offset),
      fetchTotal: async () => {
        const rows = await this.db.select({ total: sql<number>`count(*)::int` }).from(appUsers);
        return Number(rows[0]?.total ?? 0);
      },
      mapRow: (u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        clinicId: u.clinicId,
        clinicName: u.clinicId ? (clinicNameById.get(u.clinicId) ?? null) : null,
        active: u.active,
        createdAt: u.createdAt.toISOString()
      })
    });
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
      if (extractPgErrorCode(error) === PgErrorCodes.UNIQUE_VIOLATION) {
        throw new AdminError('Já existe um usuário cadastrado com este e-mail.', 409);
      }
      throw error;
    }
  }

  public async updateUser(id: string, input: UpdateAppUserInput): Promise<AppUserAdminRecord> {
    const [existing] = await this.db.select().from(appUsers).where(eq(appUsers.id, id)).limit(1);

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
      if (extractPgErrorCode(error) === '23503') {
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
}
