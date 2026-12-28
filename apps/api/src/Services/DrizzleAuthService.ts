import { appUsers, clinics, eq, verifyPassword, type SorliviaDb } from '@sorlivia/db';
import type { AuthUserRecord } from '../Dtos/AuthUserDto.js';
import type { AuthService } from '../Interfaces/AuthService.js';

export class DrizzleAuthService implements AuthService {
  constructor(private readonly db: SorliviaDb) {}

  public async authenticate(email: string, password: string): Promise<AuthUserRecord | null> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      return null;
    }

    const [user] = await this.db
      .select()
      .from(appUsers)
      .where(eq(appUsers.email, normalizedEmail))
      .limit(1);

    if (!user || !user.active) {
      return null;
    }

    if (!verifyPassword(password, user.passwordHash)) {
      return null;
    }

    return this.enrichUser(user);
  }

  public async getUserById(userId: string): Promise<AuthUserRecord | null> {
    const [user] = await this.db
      .select()
      .from(appUsers)
      .where(eq(appUsers.id, userId))
      .limit(1);

    if (!user || !user.active) {
      return null;
    }

    return this.enrichUser(user);
  }

  private async enrichUser(user: typeof appUsers.$inferSelect): Promise<AuthUserRecord> {
    let clinicName: string | null = null;
    if (user.clinicId) {
      const [clinic] = await this.db
        .select({ name: clinics.name })
        .from(clinics)
        .where(eq(clinics.id, user.clinicId))
        .limit(1);
      clinicName = clinic?.name ?? null;
    }

    return {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      clinicId: user.clinicId,
      clinicName
    };
  }
}
