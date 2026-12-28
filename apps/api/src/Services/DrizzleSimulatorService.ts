import { ClinicNotFoundError, type SorliviaRuntime } from '@sorlivia/adapters';
import {
  and,
  appointments,
  asc,
  clinics,
  conversations,
  desc,
  eq,
  messages,
  patients,
  professionals,
  type SorliviaDb
} from '@sorlivia/db';
import type {
  SimulatorConversationSnapshot,
  SimulatorMessageInput,
  SimulatorService
} from '../Interfaces/SimulatorService.js';

export class DrizzleSimulatorService implements SimulatorService {
  constructor(
    private readonly db: SorliviaDb,
    private readonly runtime: SorliviaRuntime
  ) {}

  public async sendMessage(input: SimulatorMessageInput): Promise<{
    snapshot: SimulatorConversationSnapshot;
    transcript?: string;
    guardrailBlocked?: boolean;
  }> {
    const mediaBuffer = input.mediaBase64 ? Buffer.from(input.mediaBase64, 'base64') : undefined;

    const result = await this.runtime.pipeline.processInboundMessage({
      clinicId: input.clinicId,
      patientPhone: input.phone,
      patientName: input.patientName,
      kind: input.kind,
      text: input.text,
      mediaBuffer,
      mediaMimeType: input.mimeType
    });

    const snapshot = await this.getConversationByPhone(input.phone, result.clinicId);
    return {
      snapshot,
      transcript: result.transcript,
      guardrailBlocked: result.guardrailBlocked
    };
  }

  public async getConversationByPhone(
    phone: string,
    clinicId?: string
  ): Promise<SimulatorConversationSnapshot> {
    const clinic = await this.resolveClinic(clinicId);
    const normalizedPhone = this.runtime.phoneCrypto.normalizePhone(phone);

    if (!clinic) {
      return this.emptySnapshot(normalizedPhone);
    }

    const phoneHash = this.runtime.phoneCrypto.hashPhone(clinic.id, normalizedPhone);
    const [patient] = await this.db
      .select()
      .from(patients)
      .where(and(eq(patients.clinicId, clinic.id), eq(patients.phoneHash, phoneHash)))
      .limit(1);

    if (!patient) {
      return this.emptySnapshot(normalizedPhone);
    }

    const [conversation] = await this.db
      .select()
      .from(conversations)
      .where(and(eq(conversations.clinicId, clinic.id), eq(conversations.patientId, patient.id)))
      .orderBy(desc(conversations.updatedAt))
      .limit(1);

    const [msgRows, apptRows] = await Promise.all([
      conversation
        ? this.db
            .select()
            .from(messages)
            .where(eq(messages.conversationId, conversation.id))
            .orderBy(asc(messages.createdAt))
        : Promise.resolve([]),
      this.db
        .select({
          id: appointments.id,
          specialty: appointments.specialty,
          startsAt: appointments.startsAt,
          endsAt: appointments.endsAt,
          status: appointments.status,
          professionalName: professionals.name
        })
        .from(appointments)
        .innerJoin(professionals, eq(appointments.professionalId, professionals.id))
        .where(and(eq(appointments.clinicId, clinic.id), eq(appointments.patientId, patient.id)))
        .orderBy(desc(appointments.startsAt))
    ]);

    return {
      phone: normalizedPhone,
      patientName: patient.fullName,
      conversationId: conversation?.id ?? null,
      state: conversation?.state ?? 'NOVA_CONVERSA',
      aiPaused: conversation?.aiPaused ?? false,
      handoffPriority: conversation?.handoffPriority ?? null,
      handoffReason: conversation?.handoffReason ?? null,
      summary: conversation?.summary ?? null,
      messages: msgRows.map((m) => ({
        id: m.id,
        direction: m.direction,
        author: m.author,
        type: m.type,
        contentText: m.contentText,
        mediaStorageKey: m.mediaStorageKey,
        createdAt: m.createdAt.toISOString()
      })),
      appointments: apptRows.map((a) => ({
        id: a.id,
        professionalName: a.professionalName,
        specialty: a.specialty,
        startsAt: a.startsAt.toISOString(),
        endsAt: a.endsAt.toISOString(),
        status: a.status
      }))
    };
  }

  public async resetConversation(phone: string, clinicId?: string): Promise<{ reset: boolean }> {
    const clinic = await this.resolveClinic(clinicId);
    if (!clinic) {
      return { reset: true };
    }

    const normalizedPhone = this.runtime.phoneCrypto.normalizePhone(phone);
    const phoneHash = this.runtime.phoneCrypto.hashPhone(clinic.id, normalizedPhone);

    const [patient] = await this.db
      .select()
      .from(patients)
      .where(and(eq(patients.clinicId, clinic.id), eq(patients.phoneHash, phoneHash)))
      .limit(1);

    if (!patient) {
      return { reset: true };
    }

    await this.db
      .delete(appointments)
      .where(and(eq(appointments.clinicId, clinic.id), eq(appointments.patientId, patient.id)));

    await this.db
      .delete(conversations)
      .where(and(eq(conversations.clinicId, clinic.id), eq(conversations.patientId, patient.id)));

    await this.db
      .update(patients)
      .set({ optOut: false, updatedAt: new Date() })
      .where(eq(patients.id, patient.id));

    return { reset: true };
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

  private emptySnapshot(phone: string): SimulatorConversationSnapshot {
    return {
      phone,
      patientName: null,
      conversationId: null,
      state: 'NOVA_CONVERSA',
      aiPaused: false,
      handoffPriority: null,
      handoffReason: null,
      summary: null,
      messages: [],
      appointments: []
    };
  }
}
