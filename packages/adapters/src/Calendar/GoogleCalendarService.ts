import type {
  ExternalCalendarCreateEventInput,
  ExternalCalendarSyncPort,
  ExternalCalendarUpdateEventInput
} from '@sorlivia/core';
import { clinicGoogleIntegrations, clinics, eq, type SorliviaDb } from '@sorlivia/db';
import { ClinicNotFoundError } from '../Errors/ClinicNotFoundError.js';
import { AesGcmCipherService } from '../Security/AesGcmCipherService.js';
import {
  GoogleAppointmentReconciler,
  type GoogleCalendarAuthContext
} from './GoogleAppointmentReconciler.js';
import { GoogleCalendarApiClient } from './GoogleCalendarApiClient.js';
import type {
  GoogleBusyIntervalDto,
  GoogleCalendarConfig,
  GoogleCalendarEventDto,
  GoogleCalendarListItemDto,
  GoogleCalendarStatusDto,
  GoogleReconcileResultDto
} from './GoogleCalendarDtos.js';
import { GoogleOAuthClient } from './GoogleOAuthClient.js';

export class GoogleCalendarService implements ExternalCalendarSyncPort {
  private readonly cipher: AesGcmCipherService;
  private readonly oauthClient: GoogleOAuthClient;
  private readonly apiClient: GoogleCalendarApiClient;
  private readonly reconciler: GoogleAppointmentReconciler;

  constructor(
    private readonly db: SorliviaDb,
    config: GoogleCalendarConfig = {}
  ) {
    this.cipher = new AesGcmCipherService({
      hexKey: config.encryptionKeyHex ?? process.env.PII_ENCRYPTION_KEY_HEX,
      envVarName: 'PII_ENCRYPTION_KEY_HEX'
    });

    const stateSecret = (
      config.stateSecret ??
      process.env.AUTH_SECRET ??
      this.cipher.getKeyHex()
    ).trim();

    const fetchFn = config.fetchFn ?? fetch;

    this.oauthClient = new GoogleOAuthClient({
      clientId: (config.clientId ?? process.env.GOOGLE_CLIENT_ID ?? '').trim(),
      clientSecret: (config.clientSecret ?? process.env.GOOGLE_CLIENT_SECRET ?? '').trim(),
      redirectUri: (
        config.redirectUri ??
        process.env.GOOGLE_REDIRECT_URI ??
        'http://localhost:3001/api/integrations/google/callback'
      ).trim(),
      stateSecret,
      fetchFn
    });

    this.apiClient = new GoogleCalendarApiClient(fetchFn);
    this.reconciler = new GoogleAppointmentReconciler(db, this.apiClient, config.jobScheduler);
  }

  public isConfigured(): boolean {
    return this.oauthClient.isConfigured();
  }

  public async getStatus(clinicId: string): Promise<GoogleCalendarStatusDto> {
    const [row] = await this.db
      .select()
      .from(clinicGoogleIntegrations)
      .where(eq(clinicGoogleIntegrations.clinicId, clinicId))
      .limit(1);

    if (!row) {
      return {
        configured: this.isConfigured(),
        connected: false,
        googleAccountEmail: null,
        calendarId: null,
        calendarSummary: null,
        syncEnabled: false,
        lastSyncedAt: null
      };
    }

    return {
      configured: this.isConfigured(),
      connected: true,
      googleAccountEmail: row.googleAccountEmail,
      calendarId: row.calendarId,
      calendarSummary: row.calendarSummary ?? row.calendarId,
      syncEnabled: row.syncEnabled,
      lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null
    };
  }

  public getAuthUrl(clinicId: string): string {
    return this.oauthClient.getAuthUrl(clinicId);
  }

  public async handleOAuthCallback(
    code: string,
    state: string
  ): Promise<{ clinicId: string; googleAccountEmail: string | null }> {
    if (!this.isConfigured()) {
      throw new Error('Google Agenda OAuth não está configurado no servidor.');
    }

    const clinicId = this.oauthClient.verifyState(state);
    const tokenJson = await this.oauthClient.exchangeCodeForTokens(code);
    const googleAccountEmail = await this.oauthClient.fetchUserEmail(tokenJson.access_token!);

    const [existing] = await this.db
      .select()
      .from(clinicGoogleIntegrations)
      .where(eq(clinicGoogleIntegrations.clinicId, clinicId))
      .limit(1);

    const refreshTokenEncrypted = tokenJson.refresh_token
      ? this.encryptSecret(tokenJson.refresh_token)
      : existing?.refreshTokenEncrypted;

    if (!refreshTokenEncrypted) {
      throw new Error(
        'O Google não retornou refresh_token. Revogue o acesso anterior na conta Google e conecte novamente.'
      );
    }

    const accessTokenEncrypted = this.encryptSecret(tokenJson.access_token!);
    const tokenExpiresAt = tokenJson.expires_in
      ? new Date(Date.now() + tokenJson.expires_in * 1000)
      : null;

    if (existing) {
      await this.db
        .update(clinicGoogleIntegrations)
        .set({
          googleAccountEmail: googleAccountEmail ?? existing.googleAccountEmail,
          accessTokenEncrypted,
          refreshTokenEncrypted,
          tokenExpiresAt,
          syncEnabled: true,
          lastSyncedAt: new Date(),
          updatedAt: new Date()
        })
        .where(eq(clinicGoogleIntegrations.id, existing.id));
    } else {
      await this.db.insert(clinicGoogleIntegrations).values({
        clinicId,
        googleAccountEmail,
        calendarId: 'primary',
        calendarSummary: 'Agenda Principal (Google)',
        accessTokenEncrypted,
        refreshTokenEncrypted,
        tokenExpiresAt,
        syncEnabled: true,
        lastSyncedAt: new Date()
      });
    }

    return { clinicId, googleAccountEmail };
  }

  public async listCalendars(clinicId: string): Promise<GoogleCalendarListItemDto[]> {
    const auth = await this.getValidAccessToken(clinicId);
    if (!auth) return [];
    return this.apiClient.listCalendars(auth.accessToken);
  }

  public async selectCalendar(
    clinicId: string,
    calendarId: string,
    calendarSummary?: string
  ): Promise<GoogleCalendarStatusDto> {
    const [existing] = await this.db
      .select()
      .from(clinicGoogleIntegrations)
      .where(eq(clinicGoogleIntegrations.clinicId, clinicId))
      .limit(1);

    if (!existing) {
      throw new Error('Clínica ainda não está conectada ao Google Agenda.');
    }

    await this.db
      .update(clinicGoogleIntegrations)
      .set({
        calendarId: calendarId.trim(),
        calendarSummary: calendarSummary?.trim() || calendarId.trim(),
        syncEnabled: true,
        updatedAt: new Date()
      })
      .where(eq(clinicGoogleIntegrations.id, existing.id));

    return this.getStatus(clinicId);
  }

  public async disconnect(clinicId: string): Promise<void> {
    await this.db
      .delete(clinicGoogleIntegrations)
      .where(eq(clinicGoogleIntegrations.clinicId, clinicId));
  }

  public async listEvents(
    clinicId: string,
    fromIso: string,
    toIso: string
  ): Promise<GoogleCalendarEventDto[]> {
    try {
      const auth = await this.getValidAccessToken(clinicId);
      if (!auth || !auth.syncEnabled) return [];

      const { ok, events } = await this.apiClient.listEvents(
        auth.accessToken,
        auth.calendarId,
        fromIso,
        toIso
      );
      if (!ok) return [];

      await this.db
        .update(clinicGoogleIntegrations)
        .set({ lastSyncedAt: new Date(), updatedAt: new Date() })
        .where(eq(clinicGoogleIntegrations.id, auth.integrationId));

      return events;
    } catch {
      return [];
    }
  }

  public async listBusyIntervals(
    clinicId: string,
    fromIso: string,
    toIso: string
  ): Promise<GoogleBusyIntervalDto[]> {
    const events = await this.listEvents(clinicId, fromIso, toIso);
    const intervals: GoogleBusyIntervalDto[] = [];
    for (const ev of events) {
      const startsAtMs = Date.parse(ev.startsAt);
      const endsAtMs = Date.parse(ev.endsAt);
      if (!Number.isNaN(startsAtMs) && !Number.isNaN(endsAtMs) && endsAtMs > startsAtMs) {
        intervals.push({ startsAtMs, endsAtMs });
      }
    }
    return intervals;
  }

  public async createEventForAppointment(
    params: ExternalCalendarCreateEventInput
  ): Promise<string | null> {
    try {
      const auth = await this.getValidAccessToken(params.clinicId);
      if (!auth || !auth.syncEnabled) return null;

      const firstName = params.patientDisplayName.trim().split(/\s+/)[0] || 'Paciente';
      const summary = `Sorlivia • ${params.specialty} — ${firstName}`;
      const description = `Agendamento confirmado via Sorlivia.\nProfissional: ${params.professionalName}\nEspecialidade: ${params.specialty}`;

      return this.apiClient.createEvent({
        accessToken: auth.accessToken,
        calendarId: auth.calendarId,
        summary,
        description,
        startsAtIso: params.startsAtIso,
        endsAtIso: params.endsAtIso
      });
    } catch {
      return null;
    }
  }

  public async updateEventForAppointment(
    params: ExternalCalendarUpdateEventInput
  ): Promise<boolean> {
    try {
      const auth = await this.getValidAccessToken(params.clinicId);
      if (!auth || !auth.syncEnabled || !params.googleEventId) return false;

      const firstName = params.patientDisplayName.trim().split(/\s+/)[0] || 'Paciente';
      const summary = `Sorlivia • ${params.specialty} — ${firstName}`;
      const description = `Agendamento confirmado via Sorlivia.\nProfissional: ${params.professionalName}\nEspecialidade: ${params.specialty}`;

      return this.apiClient.updateEvent({
        accessToken: auth.accessToken,
        calendarId: auth.calendarId,
        googleEventId: params.googleEventId,
        summary,
        description,
        startsAtIso: params.startsAtIso,
        endsAtIso: params.endsAtIso
      });
    } catch {
      return false;
    }
  }

  public async deleteEventForAppointment(clinicId: string, googleEventId: string): Promise<void> {
    try {
      const auth = await this.getValidAccessToken(clinicId);
      if (!auth || !auth.syncEnabled || !googleEventId) return;
      await this.apiClient.deleteEvent(auth.accessToken, auth.calendarId, googleEventId);
    } catch {
      return;
    }
  }

  public async reconcileAppointmentsFromGoogle(
    clinicId: string
  ): Promise<GoogleReconcileResultDto> {
    const [clinic] = await this.db
      .select({ id: clinics.id })
      .from(clinics)
      .where(eq(clinics.id, clinicId))
      .limit(1);

    if (!clinic) {
      throw new ClinicNotFoundError();
    }

    const auth = await this.getValidAccessToken(clinicId);
    if (!auth || !auth.syncEnabled) {
      return { checked: 0, cancelled: 0, rescheduled: 0 };
    }

    return this.reconciler.reconcile(clinicId, auth);
  }

  public encryptSecret(plaintext: string): string {
    return this.cipher.encrypt(plaintext);
  }

  public decryptSecret(ciphertext: string): string {
    return this.cipher.decrypt(ciphertext, 'Formato de segredo criptografado inválido.');
  }

  private async getValidAccessToken(clinicId: string): Promise<GoogleCalendarAuthContext | null> {
    const [row] = await this.db
      .select()
      .from(clinicGoogleIntegrations)
      .where(eq(clinicGoogleIntegrations.clinicId, clinicId))
      .limit(1);

    if (!row) return null;

    const expiresSoon = row.tokenExpiresAt && row.tokenExpiresAt.getTime() <= Date.now() + 60_000;
    if (!expiresSoon) {
      return {
        integrationId: row.id,
        calendarId: row.calendarId,
        syncEnabled: row.syncEnabled,
        accessToken: this.decryptSecret(row.accessTokenEncrypted)
      };
    }

    const refreshToken = this.decryptSecret(row.refreshTokenEncrypted);
    const refreshed = await this.oauthClient.refreshAccessToken(refreshToken);
    if (!refreshed?.access_token) return null;

    const newExpiresAt = refreshed.expires_in
      ? new Date(Date.now() + refreshed.expires_in * 1000)
      : new Date(Date.now() + 3600 * 1000);

    await this.db
      .update(clinicGoogleIntegrations)
      .set({
        accessTokenEncrypted: this.encryptSecret(refreshed.access_token),
        tokenExpiresAt: newExpiresAt,
        updatedAt: new Date()
      })
      .where(eq(clinicGoogleIntegrations.id, row.id));

    return {
      integrationId: row.id,
      calendarId: row.calendarId,
      syncEnabled: row.syncEnabled,
      accessToken: refreshed.access_token
    };
  }
}
