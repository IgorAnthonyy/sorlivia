import crypto from 'node:crypto';
import type { GoogleCalendarEventDto, GoogleCalendarListItemDto } from './GoogleCalendarDtos.js';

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

export class GoogleCalendarApiClient {
  constructor(private readonly fetchFn: typeof fetch) {}

  public async listCalendars(accessToken: string): Promise<GoogleCalendarListItemDto[]> {
    const res = await this.fetchFn(
      'https://www.googleapis.com/calendar/v3/users/me/calendarList',
      { headers: { Authorization: `Bearer ${accessToken}` } }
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

  public async listEvents(
    accessToken: string,
    calendarId: string,
    fromIso: string,
    toIso: string
  ): Promise<{ ok: boolean; events: GoogleCalendarEventDto[] }> {
    const params = new URLSearchParams({
      singleEvents: 'true',
      orderBy: 'startTime',
      timeMin: fromIso,
      timeMax: toIso,
      maxResults: '100'
    });

    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`;
    const res = await this.fetchFn(url, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    if (!res.ok) {
      console.warn(
        `[GoogleCalendarService] Falha ao listar eventos no Google Agenda (status ${res.status})${res.status === 403 ? ' — verifique as permissões do Google Agenda' : ''}.`
      );
      return { ok: false, events: [] };
    }

    const data = (await res.json()) as GoogleEventsApiResponse;
    const events = (data.items ?? [])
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

    return { ok: true, events };
  }

  public async createEvent(params: {
    accessToken: string;
    calendarId: string;
    summary: string;
    description: string;
    startsAtIso: string;
    endsAtIso: string;
  }): Promise<string | null> {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(params.calendarId)}/events`;
    const res = await this.fetchFn(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        summary: params.summary,
        description: params.description,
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
  }

  public async updateEvent(params: {
    accessToken: string;
    calendarId: string;
    googleEventId: string;
    summary: string;
    description: string;
    startsAtIso: string;
    endsAtIso: string;
  }): Promise<boolean> {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(params.calendarId)}/events/${encodeURIComponent(params.googleEventId)}`;
    const res = await this.fetchFn(url, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        summary: params.summary,
        description: params.description,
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
  }

  public async deleteEvent(
    accessToken: string,
    calendarId: string,
    googleEventId: string
  ): Promise<void> {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(googleEventId)}`;
    await this.fetchFn(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` }
    });
  }

  public async getEvent(
    accessToken: string,
    calendarId: string,
    googleEventId: string
  ): Promise<Response> {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(googleEventId)}`;
    return this.fetchFn(url, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
  }
}
