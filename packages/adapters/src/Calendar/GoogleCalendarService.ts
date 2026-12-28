import crypto from 'node:crypto';
import type { AppointmentJobSchedulerPort } from '@sorlivia/core';
import {
  and,
  appointments,
  auditEvents,
  clinicGoogleIntegrations,
  clinics,
  conversations,
  eq,
  gt,
  isNotNull,
  type SorliviaDb
} from '@sorlivia/db';
import { ClinicNotFoundError } from '../Errors/ClinicNotFoundError.js';
import type {
  GoogleBusyIntervalDto,
  GoogleCalendarConfig,
  GoogleCalendarEventDto,
  GoogleCalendarListItemDto,
  GoogleCalendarStatusDto,
  GoogleReconcileResultDto
} from './GoogleCalendarDtos.js';

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/userinfo.email'
].join(' ');

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GoogleEventsApiResponse {
  items?: Array<{
    id?: string;
    summary?: string;
    status?: string;
    transparency?: string;
    htmlLink?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
  }>;
}

interface GoogleCalendarListApiResponse {
  items?: Array<{
    id?: string;
    summary?: string;
    primary?: boolean;
    timeZone?: string;
  }>;
}

export class GoogleCalendarService {
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly redirectUri: string;
  private readonly cryptoKey: Buffer;
  private readonly stateSecret: string;
  private readonly fetchFn: typeof fetch;
  private readonly jobScheduler?: AppointmentJobSchedulerPort;

  constructor(
    private readonly db: SorliviaDb,
    config: GoogleCalendarConfig = {}
  ) {
    this.clientId = (config.clientId ?? process.env.GOOGLE_CLIENT_ID ?? '').trim();
    this.clientSecret = (config.clientSecret ?? process.env.GOOGLE_CLIENT_SECRET ?? '').trim();
    this.redirectUri = (
      config.redirectUri ??
      process.env.GOOGLE_REDIRECT_URI ??
      'http://localhost:3001/api/integrations/google/callback'
    ).trim();

    const hexKey = config.encryptionKeyHex ?? process.env.PII_ENCRYPTION_KEY_HEX;
    const normalizedHex =
      hexKey && /^[0-9a-fA-F]{64}$/.test(hexKey)
        ? hexKey
        : crypto.createHash('sha256').update('sorlivia-dev-fallback-key').digest('hex');
    this.cryptoKey = Buffer.from(normalizedHex, 'hex');
    this.stateSecret = (
      config.stateSecret ??
      process.env.AUTH_SECRET ??
      normalizedHex
    ).trim();
    this.fetchFn = config.fetchFn ?? fetch;
    this.jobScheduler = config.jobScheduler;
  }

  public isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret);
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
    if (!this.isConfigured()) {
      throw new Error(
        'Google Agenda OAuth não está configurado no servidor. Defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no .env.'
      );
    }

    const state = this.signState(clinicId);
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: GOOGLE_SCOPES,
      access_type: 'offline',
      prompt: 'consent',
      state
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  public async handleOAuthCallback(
    code: string,
    state: string
  ): Promise<{ clinicId: string; googleAccountEmail: string | null }> {
    if (!this.isConfigured()) {
      throw new Error('Google Agenda OAuth não está configurado no servidor.');
    }

    const clinicId = this.verifyState(state);

    const tokenRes = await this.fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.clientId,
        client_secret: this.clientSecret,
        redirect_uri: this.redirectUri,
        grant_type: 'authorization_code'
      }).toString()
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(
        `Falha ao trocar código OAuth do Google: ${tokenJson.error_description ?? tokenJson.error ?? tokenRes.status}`
      );
    }

    const grantedScopes = (tokenJson.scope ?? '').split(/\s+/).filter(Boolean);
    if (!grantedScopes.includes('https://www.googleapis.com/auth/calendar.events')) {
      throw new Error(
        'Você precisa marcar as caixas de permissão do Google Agenda na tela do Google para permitir a sincronização. Tente conectar novamente e clique em Selecionar tudo.'
      );
    }

    let googleAccountEmail: string | null = null;
    try {
      const userInfoRes = await this.fetchFn('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` }
      });
      if (userInfoRes.ok) {
        const info = (await userInfoRes.json()) as { email?: string };
        googleAccountEmail = info.email ?? null;
      }
    } catch {
      googleAccountEmail = null;
    }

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

    const accessTokenEncrypted = this.encryptSecret(tokenJson.access_token);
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
    if (!auth) {
      return [];
    }

    const res = await this.fetchFn(
      'https://www.googleapis.com/calendar/v3/users/me/calendarList',
      {
        headers: { Authorization: `Bearer ${auth.accessToken}` }
      }
    );

    if (!res.ok) {
      throw new Error(`Falha ao listar agendas do Google (${res.status}).`);
    }

    const data = (await res.json()) as GoogleCalendarListApiResponse;
    return (data.items ?? [])
      .filter((item) => Boolean(item.id))
      .map((item) => ({
        id: item.id!,
        summary: item.summary ?? item.id!,
        primary: Boolean(item.primary),
        timeZone: item.timeZone ?? null
      }));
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
      if (!auth || !auth.syncEnabled) {
        return [];
      }

      const params = new URLSearchParams({
        singleEvents: 'true',
        orderBy: 'startTime',
        timeMin: fromIso,
        timeMax: toIso,
        maxResults: '100'
      });

      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events?${params.toString()}`;
      const res = await this.fetchFn(url, {
        headers: { Authorization: `Bearer ${auth.accessToken}` }
      });

      if (!res.ok) {
        console.warn(
          `[GoogleCalendarService] Falha ao listar eventos no Google Agenda (status ${res.status})${res.status === 403 ? ' — verifique as permissões do Google Agenda' : ''}.`
        );
        return [];
      }

      const data = (await res.json()) as GoogleEventsApiResponse;

      await this.db
        .update(clinicGoogleIntegrations)
        .set({ lastSyncedAt: new Date(), updatedAt: new Date() })
        .where(eq(clinicGoogleIntegrations.id, auth.integrationId));

      return (data.items ?? [])
        .filter((ev) => ev.status !== 'cancelled' && ev.start && ev.end)
        .map((ev) => {
          const allDay = Boolean(!ev.start?.dateTime && ev.start?.date);
          const startsAt = ev.start?.dateTime ?? `${ev.start?.date}T00:00:00.000Z`;
          const endsAt = ev.end?.dateTime ?? `${ev.end?.date}T23:59:59.000Z`;
          return {
            id: ev.id ?? crypto.randomUUID(),
            summary: ev.summary?.trim() || 'Evento Google Agenda',
            startsAt,
            endsAt,
            allDay,
            htmlLink: ev.htmlLink ?? null,
            status: ev.status ?? 'confirmed',
            source: 'GOOGLE_CALENDAR' as const
          };
        });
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

  public async createEventForAppointment(params: {
    clinicId: string;
    specialty: string;
    patientDisplayName: string;
    professionalName: string;
    startsAtIso: string;
    endsAtIso: string;
  }): Promise<string | null> {
    try {
      const auth = await this.getValidAccessToken(params.clinicId);
      if (!auth || !auth.syncEnabled) {
        return null;
      }

      const firstName = params.patientDisplayName.trim().split(/\s+/)[0] || 'Paciente';
      const summary = `Sorlivia • ${params.specialty} — ${firstName}`;
      const description = `Agendamento confirmado via Sorlivia.\nProfissional: ${params.professionalName}\nEspecialidade: ${params.specialty}`;

      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events`;
      const res = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          summary,
          description,
          start: { dateTime: params.startsAtIso },
          end: { dateTime: params.endsAtIso }
        })
      });

      if (!res.ok) {
        console.warn(
          `[GoogleCalendarService] Falha ao criar evento no Google Agenda (status ${res.status})${res.status === 403 ? ' — verifique as permissões do Google Agenda' : ''}.`
        );
        return null;
      }

      const created = (await res.json()) as { id?: string };
      return created.id ?? null;
    } catch {
      return null;
    }
  }

  public async updateEventForAppointment(params: {
    clinicId: string;
    googleEventId: string;
    specialty: string;
    patientDisplayName: string;
    professionalName: string;
    startsAtIso: string;
    endsAtIso: string;
  }): Promise<boolean> {
    try {
      const auth = await this.getValidAccessToken(params.clinicId);
      if (!auth || !auth.syncEnabled || !params.googleEventId) {
        return false;
      }

      const firstName = params.patientDisplayName.trim().split(/\s+/)[0] || 'Paciente';
      const summary = `Sorlivia • ${params.specialty} — ${firstName}`;
      const description = `Agendamento confirmado via Sorlivia.\nProfissional: ${params.professionalName}\nEspecialidade: ${params.specialty}`;

      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events/${encodeURIComponent(params.googleEventId)}`;
      const res = await this.fetchFn(url, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          summary,
          description,
          start: { dateTime: params.startsAtIso },
          end: { dateTime: params.endsAtIso }
        })
      });

      if (!res.ok) {
        console.warn(
          `[GoogleCalendarService] Falha ao atualizar evento no Google Agenda (status ${res.status}).`
        );
        return false;
      }

      return true;
    } catch {
      return false;
    }
  }

  public async deleteEventForAppointment(clinicId: string, googleEventId: string): Promise<void> {
    try {
      const auth = await this.getValidAccessToken(clinicId);
      if (!auth || !auth.syncEnabled || !googleEventId) {
        return;
      }

      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events/${encodeURIComponent(googleEventId)}`;
      await this.fetchFn(url, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${auth.accessToken}` }
      });
    } catch {
      return;
    }
  }

  public async reconcileAppointmentsFromGoogle(clinicId: string): Promise<GoogleReconcileResultDto> {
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

    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const confirmedAppointments = await this.db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.clinicId, clinicId),
          eq(appointments.status, 'CONFIRMADO'),
          isNotNull(appointments.googleEventId),
          gt(appointments.endsAt, cutoff)
        )
      );

    let checked = 0;
    let cancelled = 0;
    let rescheduled = 0;

    for (const appt of confirmedAppointments) {
      const googleEventId = appt.googleEventId;
      if (!googleEventId) continue;
      checked += 1;

      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events/${encodeURIComponent(googleEventId)}`;
      let res: Response;
      try {
        res = await this.fetchFn(url, {
          headers: { Authorization: `Bearer ${auth.accessToken}` }
        });
      } catch {
        console.warn('[GoogleCalendarService] Erro de rede ao reconciliar evento no Google Agenda.');
        continue;
      }

      if (res.status === 404 || res.status === 410) {
        await this.cancelAppointmentFromGoogle(
          clinicId,
          appt.id,
          appt.patientId,
          googleEventId,
          res.status
        );
        cancelled += 1;
        continue;
      }

      if (!res.ok) {
        console.warn(
          `[GoogleCalendarService] Falha transitória ao reconciliar evento no Google Agenda (status ${res.status}).`
        );
        continue;
      }

      const eventData = (await res.json().catch(() => null)) as {
        status?: string;
        start?: { dateTime?: string };
        end?: { dateTime?: string };
      } | null;

      if (!eventData) {
        continue;
      }

      if (eventData.status === 'cancelled') {
        await this.cancelAppointmentFromGoogle(
          clinicId,
          appt.id,
          appt.patientId,
          googleEventId,
          200
        );
        cancelled += 1;
        continue;
      }

      const startIso = eventData.start?.dateTime;
      const endIso = eventData.end?.dateTime;
      if (!startIso || !endIso) {
        continue;
      }

      const newStartMs = Date.parse(startIso);
      const newEndMs = Date.parse(endIso);
      if (Number.isNaN(newStartMs) || Number.isNaN(newEndMs) || newEndMs <= newStartMs) {
        continue;
      }

      const startDiffMs = Math.abs(newStartMs - appt.startsAt.getTime());
      const endDiffMs = Math.abs(newEndMs - appt.endsAt.getTime());

      if (startDiffMs > 60_000 || endDiffMs > 60_000) {
        try {
          await this.db
            .update(appointments)
            .set({
              startsAt: new Date(newStartMs),
              endsAt: new Date(newEndMs),
              notes: 'Horário atualizado via Google Agenda',
              updatedAt: new Date()
            })
            .where(and(eq(appointments.id, appt.id), eq(appointments.clinicId, clinicId)));

          await this.db.insert(auditEvents).values({
            clinicId,
            actorType: 'SYSTEM',
            actorId: 'google-calendar-sync',
            action: 'APPOINTMENT_RESCHEDULED_FROM_GOOGLE',
            targetType: 'appointment',
            targetId: appt.id,
            metadata: {
              googleEventId,
              previousStartsAt: appt.startsAt.toISOString(),
              previousEndsAt: appt.endsAt.toISOString(),
              newStartsAt: new Date(newStartMs).toISOString(),
              newEndsAt: new Date(newEndMs).toISOString()
            }
          });
          await this.jobScheduler?.scheduleAppointmentReminders({
            clinicId,
            appointmentId: appt.id,
            startsAtIso: new Date(newStartMs).toISOString()
          });
          rescheduled += 1;
        } catch (error) {
          const err = error as { code?: string; cause?: { code?: string } };
          const pgCode = err?.code ?? err?.cause?.code;
          console.warn(
            `[GoogleCalendarService] Não foi possível reagendar agendamento via Google Agenda (${pgCode ?? 'erro'}).`
          );
        }
      }
    }

    await this.db
      .update(clinicGoogleIntegrations)
      .set({ lastSyncedAt: new Date(), updatedAt: new Date() })
      .where(eq(clinicGoogleIntegrations.id, auth.integrationId));

    return { checked, cancelled, rescheduled };
  }

  private async cancelAppointmentFromGoogle(
    clinicId: string,
    appointmentId: string,
    patientId: string,
    googleEventId: string,
    httpStatus: number
  ): Promise<void> {
    const now = new Date();
    await this.db
      .update(appointments)
      .set({
        status: 'CANCELADO',
        notes: 'Cancelado via Google Agenda',
        updatedAt: now
      })
      .where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, clinicId)));

    await this.db.insert(auditEvents).values({
      clinicId,
      actorType: 'SYSTEM',
      actorId: 'google-calendar-sync',
      action: 'APPOINTMENT_CANCELLED_FROM_GOOGLE',
      targetType: 'appointment',
      targetId: appointmentId,
      metadata: { googleEventId, httpStatus }
    });

    const remainingConfirmed = await this.db
      .select({ id: appointments.id })
      .from(appointments)
      .where(
        and(
          eq(appointments.clinicId, clinicId),
          eq(appointments.patientId, patientId),
          eq(appointments.status, 'CONFIRMADO'),
          gt(appointments.endsAt, now)
        )
      )
      .limit(1);

    if (remainingConfirmed.length === 0) {
      await this.db
        .update(conversations)
        .set({
          state: 'QUALIFICACAO',
          updatedAt: now
        })
        .where(
          and(
            eq(conversations.clinicId, clinicId),
            eq(conversations.patientId, patientId),
            eq(conversations.state, 'AGENDADO')
          )
        );
    }
    await this.jobScheduler?.cancelAppointmentReminders(appointmentId);
  }

  private async getValidAccessToken(clinicId: string): Promise<{
    integrationId: string;
    calendarId: string;
    syncEnabled: boolean;
    accessToken: string;
  } | null> {
    const [row] = await this.db
      .select()
      .from(clinicGoogleIntegrations)
      .where(eq(clinicGoogleIntegrations.clinicId, clinicId))
      .limit(1);

    if (!row) {
      return null;
    }

    const expiresSoon =
      row.tokenExpiresAt && row.tokenExpiresAt.getTime() <= Date.now() + 60_000;

    if (!expiresSoon) {
      return {
        integrationId: row.id,
        calendarId: row.calendarId,
        syncEnabled: row.syncEnabled,
        accessToken: this.decryptSecret(row.accessTokenEncrypted)
      };
    }

    if (!this.isConfigured()) {
      return null;
    }

    const refreshToken = this.decryptSecret(row.refreshTokenEncrypted);
    const refreshRes = await this.fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
      }).toString()
    });

    const refreshed = (await refreshRes.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!refreshRes.ok || !refreshed.access_token) {
      return null;
    }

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

  private signState(clinicId: string): string {
    const payload = Buffer.from(
      JSON.stringify({ clinicId, exp: Date.now() + 15 * 60_000 }),
      'utf8'
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', this.stateSecret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  private verifyState(state: string): string {
    const parts = state.split('.');
    if (parts.length !== 2) {
      throw new Error('Parâmetro state OAuth inválido.');
    }
    const [payload, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.stateSecret)
      .update(payload)
      .digest('base64url');

    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new Error('Assinatura do state OAuth inválida.');
    }

    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      clinicId?: string;
      exp?: number;
    };
    if (!parsed.clinicId || !parsed.exp || parsed.exp < Date.now()) {
      throw new Error('Sessão de conexão com o Google expirada. Tente novamente.');
    }
    return parsed.clinicId;
  }

  public encryptSecret(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.cryptoKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  public decryptSecret(ciphertext: string): string {
    const [ivHex, authTagHex, encryptedHex] = ciphertext.split(':');
    if (!ivHex || !authTagHex || !encryptedHex) {
      throw new Error('Formato de segredo criptografado inválido.');
    }
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.cryptoKey,
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedHex, 'hex')),
      decipher.final()
    ]);
    return decrypted.toString('utf8');
  }
}
