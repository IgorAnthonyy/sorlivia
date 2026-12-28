import { ClinicNotFoundError, type SorliviaRuntime } from '@sorlivia/adapters';
import { DEFAULT_TIMEZONE } from '@sorlivia/core';
import {
  and,
  appointments,
  asc,
  auditEvents,
  clinics,
  conversations,
  desc,
  eq,
  inArray,
  messages,
  patients,
  professionals,
  type SorliviaDb
} from '@sorlivia/db';
import { PanelError } from '../Errors/PanelError.js';
import type {
  PanelAppointmentItem,
  PanelInboxItem,
  PanelProfessionalsResponse,
  PanelService
} from '../Interfaces/PanelService.js';

const PRIORITY_RANK: Record<string, number> = {
  P0: 0,
  P1: 1,
  P2: 2
};

export class DrizzlePanelService implements PanelService {
  constructor(
    private readonly db: SorliviaDb,
    private readonly runtime: SorliviaRuntime
  ) {}

  public async getInbox(clinicId?: string): Promise<{
    clinicId: string | null;
    clinicName: string;
    seeded: boolean;
    conversations: PanelInboxItem[];
  }> {
    const clinic = await this.resolveClinic(clinicId);
    if (!clinic) {
      return {
        clinicId: null,
        clinicName: 'Clínica não configurada',
        seeded: false,
        conversations: []
      };
    }

    const convRows = await this.db
      .select({
        id: conversations.id,
        state: conversations.state,
        aiPaused: conversations.aiPaused,
        handoffPriority: conversations.handoffPriority,
        handoffReason: conversations.handoffReason,
        summary: conversations.summary,
        updatedAt: conversations.updatedAt,
        patientName: patients.fullName
      })
      .from(conversations)
      .innerJoin(patients, eq(conversations.patientId, patients.id))
      .where(eq(conversations.clinicId, clinic.id))
      .orderBy(desc(conversations.updatedAt));

    if (convRows.length === 0) {
      return { clinicId: clinic.id, clinicName: clinic.name, seeded: true, conversations: [] };
    }

    const convIds = convRows.map((c) => c.id);
    const msgRows = await this.db
      .select()
      .from(messages)
      .where(inArray(messages.conversationId, convIds))
      .orderBy(asc(messages.createdAt));

    const messagesByConv = new Map<string, PanelInboxItem['messages']>();
    for (const m of msgRows) {
      const list = messagesByConv.get(m.conversationId) ?? [];
      list.push({
        id: m.id,
        author: m.author,
        type: m.type,
        contentText: m.contentText,
        mediaStorageKey: m.mediaStorageKey,
        createdAt: m.createdAt.toISOString()
      });
      messagesByConv.set(m.conversationId, list);
    }

    const items: PanelInboxItem[] = convRows.map((c) => ({
      id: c.id,
      patientName: c.patientName ?? 'Paciente WhatsApp',
      state: c.state,
      aiPaused: c.aiPaused,
      handoffPriority: c.handoffPriority,
      handoffReason: c.handoffReason,
      summary: c.summary,
      updatedAt: c.updatedAt.toISOString(),
      messages: messagesByConv.get(c.id) ?? []
    }));

    items.sort((a, b) => {
      const rankA = a.handoffPriority ? (PRIORITY_RANK[a.handoffPriority] ?? 9) : 9;
      const rankB = b.handoffPriority ? (PRIORITY_RANK[b.handoffPriority] ?? 9) : 9;
      if (rankA !== rankB) return rankA - rankB;
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    return { clinicId: clinic.id, clinicName: clinic.name, seeded: true, conversations: items };
  }

  public async takeoverConversation(
    conversationId: string
  ): Promise<{ id: string; aiPaused: boolean; state: string }> {
    const [updated] = await this.db
      .update(conversations)
      .set({
        aiPaused: true,
        state: 'EM_ATENDIMENTO_HUMANO',
        updatedAt: new Date()
      })
      .where(eq(conversations.id, conversationId))
      .returning();

    if (!updated) {
      throw new PanelError('Conversa não encontrada.', 404);
    }

    await this.db.insert(auditEvents).values({
      clinicId: updated.clinicId,
      actorType: 'HUMAN',
      actorId: 'reception-panel',
      action: 'CONVERSATION_TAKEOVER',
      targetType: 'conversation',
      targetId: updated.id,
      metadata: { aiPaused: true }
    });

    return { id: updated.id, aiPaused: updated.aiPaused, state: updated.state };
  }

  public async releaseConversation(
    conversationId: string
  ): Promise<{ id: string; aiPaused: boolean; state: string }> {
    const [updated] = await this.db
      .update(conversations)
      .set({
        aiPaused: false,
        state: 'QUALIFICACAO',
        handoffPriority: null,
        handoffReason: null,
        updatedAt: new Date()
      })
      .where(eq(conversations.id, conversationId))
      .returning();

    if (!updated) {
      throw new PanelError('Conversa não encontrada.', 404);
    }

    await this.db.insert(auditEvents).values({
      clinicId: updated.clinicId,
      actorType: 'HUMAN',
      actorId: 'reception-panel',
      action: 'CONVERSATION_RELEASE_TO_AI',
      targetType: 'conversation',
      targetId: updated.id,
      metadata: { aiPaused: false }
    });

    return { id: updated.id, aiPaused: updated.aiPaused, state: updated.state };
  }

  public async replyAsHuman(
    conversationId: string,
    text: string
  ): Promise<{ messageId: string; aiPaused: boolean }> {
    const [conv] = await this.db
      .select()
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);

    if (!conv) {
      throw new PanelError('Conversa não encontrada.', 404);
    }

    const [[clinic], [patient]] = await Promise.all([
      this.db.select().from(clinics).where(eq(clinics.id, conv.clinicId)).limit(1),
      this.db.select().from(patients).where(eq(patients.id, conv.patientId)).limit(1)
    ]);

    if (!clinic) {
      throw new ClinicNotFoundError();
    }

    if (!patient) {
      throw new PanelError('Paciente não encontrado.', 404);
    }

    const resolvedProvider =
      this.runtime.whatsappProvider ??
      (process.env.WHATSAPP_PROVIDER?.trim().toLowerCase() === 'meta' ? 'meta' : 'simulator');
    const isMetaProvider = resolvedProvider === 'meta';
    const metaPhoneNumberId = clinic.metaPhoneNumberId?.trim() || null;

    if (isMetaProvider && !metaPhoneNumberId) {
      throw new PanelError(
        'A clínica não possui metaPhoneNumberId configurado para envio via Meta Cloud API.',
        422
      );
    }

    const recipientPhone = this.runtime.phoneCrypto.decryptPhone(patient.phoneEncrypted);
    const phoneNumberId = metaPhoneNumberId ?? 'simulator';

    await this.db
      .update(conversations)
      .set({
        aiPaused: true,
        state: 'EM_ATENDIMENTO_HUMANO',
        updatedAt: new Date()
      })
      .where(eq(conversations.id, conv.id));

    const sent = await this.runtime.whatsapp.sendTextMessage({
      clinicId: conv.clinicId,
      phoneNumberId,
      recipientPhone,
      text
    });

    const [created] = await this.db
      .insert(messages)
      .values({
        clinicId: conv.clinicId,
        conversationId: conv.id,
        wamid: sent.wamid,
        direction: 'OUTBOUND',
        author: 'HUMAN',
        type: 'TEXT',
        contentText: text
      })
      .returning();

    return { messageId: created.id, aiPaused: true };
  }

  public async getAppointments(clinicId?: string): Promise<{
    timezone: string;
    appointments: PanelAppointmentItem[];
  }> {
    const clinic = await this.resolveClinic(clinicId);
    if (!clinic) {
      return { timezone: DEFAULT_TIMEZONE, appointments: [] };
    }

    const rows = await this.db
      .select({
        id: appointments.id,
        professionalId: appointments.professionalId,
        professionalName: professionals.name,
        patientName: patients.fullName,
        specialty: appointments.specialty,
        startsAt: appointments.startsAt,
        endsAt: appointments.endsAt,
        status: appointments.status,
        holdExpiresAt: appointments.holdExpiresAt,
        reminder24hSentAt: appointments.reminder24hSentAt,
        reminder2hSentAt: appointments.reminder2hSentAt,
        googleEventId: appointments.googleEventId
      })
      .from(appointments)
      .leftJoin(professionals, eq(appointments.professionalId, professionals.id))
      .leftJoin(patients, eq(appointments.patientId, patients.id))
      .where(eq(appointments.clinicId, clinic.id))
      .orderBy(asc(appointments.startsAt));

    const statusPriority: Record<string, number> = {
      CONFIRMADO: 0,
      HOLD: 1,
      CANCELADO: 2,
      CONCLUIDO: 3,
      NO_SHOW: 4
    };

    const sortedRows = [...rows].sort((a, b) => {
      const timeDiff = a.startsAt.getTime() - b.startsAt.getTime();
      if (timeDiff !== 0) return timeDiff;
      return (statusPriority[a.status] ?? 9) - (statusPriority[b.status] ?? 9);
    });

    return {
      timezone: clinic.timezone,
      appointments: sortedRows.map((r) => ({
        id: r.id,
        professionalId: r.professionalId,
        professionalName: r.professionalName ?? 'Profissional',
        patientName: r.patientName ?? 'Paciente',
        specialty: r.specialty,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
        status: r.status,
        holdExpiresAt: r.holdExpiresAt?.toISOString() ?? null,
        reminder24hSentAt: r.reminder24hSentAt?.toISOString() ?? null,
        reminder2hSentAt: r.reminder2hSentAt?.toISOString() ?? null,
        googleEventId: r.googleEventId ?? null
      }))
    };
  }

  public async getProfessionals(
    publicBaseUrl: string,
    clinicId?: string
  ): Promise<PanelProfessionalsResponse | null> {
    const clinic = await this.resolveClinic(clinicId);
    if (!clinic) {
      return null;
    }

    const profs = await this.db
      .select()
      .from(professionals)
      .where(and(eq(professionals.clinicId, clinic.id), eq(professionals.active, true)))
      .orderBy(asc(professionals.name));

    const cleanBase = publicBaseUrl.replace(/\/$/, '');

    return {
      clinic: {
        id: clinic.id,
        name: clinic.name,
        technicalResponsibleName: clinic.technicalResponsibleName,
        technicalResponsibleCro: clinic.technicalResponsibleCro,
        evaluationPriceCents: clinic.evaluationPriceCents,
        evaluationPolicyText: clinic.evaluationPolicyText,
        emergencyPhone: clinic.emergencyPhone,
        timezone: clinic.timezone
      },
      professionals: profs.map((p) => ({
        id: p.id,
        name: p.name,
        cro: p.cro,
        specialties: p.specialties,
        defaultEvaluationMinutes: p.defaultEvaluationMinutes,
        calendarToken: p.calendarToken,
        icsUrl: `${cleanBase}/api/calendar-feed/${p.calendarToken}.ics`,
        active: p.active
      }))
    };
  }

  public async getConversationClinicId(conversationId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ clinicId: conversations.clinicId })
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);
    return row?.clinicId ?? null;
  }

  private async resolveClinic(clinicId?: string) {
    if (clinicId) {
      const [found] = await this.db
        .select()
        .from(clinics)
        .where(eq(clinics.id, clinicId))
        .limit(1);
      if (!found) {
        throw new ClinicNotFoundError();
      }
      return found;
    }
    const [first] = await this.db.select().from(clinics).orderBy(asc(clinics.createdAt)).limit(1);
    return first ?? null;
  }
}
