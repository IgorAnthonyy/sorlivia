import crypto from 'node:crypto';
import { DateTime } from 'luxon';
import {
  ConversationOrchestrator,
  resolveStateAfterAppointmentCancellation,
  type CalendarPort,
  type ConversationState,
  type HandoffPriority,
  type LlmPort,
  type MediaVaultPort,
  type SttPort,
  type WhatsappPort
} from '@sorlivia/core';
import {
  and,
  appointments,
  asc,
  auditEvents,
  clinics,
  conversations,
  desc,
  eq,
  gt,
  messages,
  patients,
  type SorliviaDb
} from '@sorlivia/db';
import { ClinicNotFoundError } from '../Errors/ClinicNotFoundError.js';
import { PhoneCryptoService } from '../Security/PhoneCryptoService.js';
import { CalendarToolRegistry } from './CalendarToolRegistry.js';
import { ConversationContextBuilder } from './ConversationContextBuilder.js';
import { InboundMediaProcessor } from './InboundMediaProcessor.js';

export interface ProcessInboundInput {
  clinicId?: string;
  phoneNumberId?: string;
  patientPhone: string;
  patientName?: string;
  wamid?: string;
  kind: 'text' | 'audio' | 'image' | 'document';
  text?: string;
  mediaBuffer?: Buffer;
  mediaMimeType?: string;
}

export interface ProcessInboundOutput {
  clinicId: string;
  conversationId: string;
  state: ConversationState;
  aiPaused: boolean;
  handoffPriority: HandoffPriority | null;
  transcript?: string;
  mediaStorageKey?: string;
  assistantReply?: string;
  guardrailBlocked?: boolean;
}

export interface ConversationPipelineDeps {
  db: SorliviaDb;
  calendar: CalendarPort;
  llm: LlmPort;
  stt: SttPort;
  mediaVault: MediaVaultPort;
  whatsapp: WhatsappPort;
  phoneCrypto?: PhoneCryptoService;
  orchestrator?: ConversationOrchestrator;
}

export class ConversationPipelineService {
  private readonly phoneCrypto: PhoneCryptoService;
  private readonly orchestrator: ConversationOrchestrator;
  private readonly mediaProcessor: InboundMediaProcessor;
  private readonly contextBuilder: ConversationContextBuilder;
  private readonly toolRegistry: CalendarToolRegistry;

  constructor(private readonly deps: ConversationPipelineDeps) {
    this.phoneCrypto = deps.phoneCrypto ?? new PhoneCryptoService(process.env.PII_ENCRYPTION_KEY_HEX);
    this.orchestrator = deps.orchestrator ?? new ConversationOrchestrator();
    this.mediaProcessor = new InboundMediaProcessor(deps.mediaVault, deps.stt);
    this.contextBuilder = new ConversationContextBuilder(deps.db);
    this.toolRegistry = new CalendarToolRegistry(deps.db, deps.calendar);
  }

  public async processInboundMessage(input: ProcessInboundInput): Promise<ProcessInboundOutput> {
    const clinic = await this.resolveClinic(input.clinicId, input.phoneNumberId);
    const normalizedPhone = this.phoneCrypto.normalizePhone(input.patientPhone);
    const phoneHash = this.phoneCrypto.hashPhone(clinic.id, normalizedPhone);

    const patient = await this.upsertPatient(clinic.id, normalizedPhone, phoneHash, input.patientName);
    const conversation = await this.findOrCreateConversation(clinic.id, patient.id);

    const wamid = input.wamid ?? `in_${crypto.randomUUID()}`;
    const existingMsg = await this.deps.db
      .select({ id: messages.id })
      .from(messages)
      .where(and(eq(messages.clinicId, clinic.id), eq(messages.wamid, wamid)))
      .limit(1);

    if (existingMsg.length > 0) {
      return {
        clinicId: clinic.id,
        conversationId: conversation.id,
        state: conversation.state,
        aiPaused: conversation.aiPaused,
        handoffPriority: conversation.handoffPriority
      };
    }

    const { effectiveText, mediaStorageKey, transcript } = await this.mediaProcessor.process({
      clinicId: clinic.id,
      wamid,
      kind: input.kind,
      text: input.text,
      mediaBuffer: input.mediaBuffer,
      mediaMimeType: input.mediaMimeType
    });

    await this.deps.db.insert(messages).values({
      clinicId: clinic.id,
      conversationId: conversation.id,
      wamid,
      direction: 'INBOUND',
      author: 'PATIENT',
      type: input.kind.toUpperCase() as 'TEXT' | 'AUDIO' | 'IMAGE' | 'DOCUMENT',
      contentText: effectiveText,
      mediaStorageKey: mediaStorageKey ?? null
    });

    const transition = this.orchestrator.processIncomingMessage(
      conversation.state,
      {
        clinicId: clinic.id,
        conversationId: conversation.id,
        wamid,
        kind: input.kind,
        text: effectiveText,
        mediaKey: mediaStorageKey,
        receivedAtIso: new Date().toISOString(),
        aiPaused: conversation.aiPaused
      },
      {
        clinicName: clinic.name,
        emergencyPhone: clinic.emergencyPhone ?? undefined
      }
    );

    if (transition.nextState === 'OPT_OUT') {
      await this.deps.db
        .update(patients)
        .set({ optOut: true, updatedAt: new Date() })
        .where(eq(patients.id, patient.id));
    }

    if (!transition.shouldCallLlm) {
      return this.handleNonLlmTransition({
        clinic,
        patient,
        conversation,
        normalizedPhone,
        transition,
        transcript,
        mediaStorageKey
      });
    }

    const ctx = await this.contextBuilder.build({
      clinicId: clinic.id,
      conversationId: conversation.id,
      patientId: patient.id,
      timezone: clinic.timezone
    });

    let cancelledAppointmentInTurn = false;

    const turn = await this.deps.llm.runConversationTurn({
      clinicId: clinic.id,
      clinicName: clinic.name,
      croResponsible: `${clinic.technicalResponsibleName} — ${clinic.technicalResponsibleCro}`,
      evaluationServicePriceCents: ctx.evaluationServicePriceCents,
      timezone: clinic.timezone,
      professionalsSummary: ctx.professionalsSummary,
      servicesPricingSummary: ctx.servicesPricingSummary,
      activePatientAppointmentsSummary: ctx.activePatientAppointmentsSummary,
      patientFullName: patient.fullName,
      state: transition.nextState,
      conversationHistory: ctx.conversationHistory,
      latestPatientMessage: effectiveText,
      onToolCall: async (toolName, args) =>
        this.toolRegistry.execute(toolName, args, {
          clinicId: clinic.id,
          patientId: patient.id,
          timezone: clinic.timezone,
          professionalsList: ctx.professionalsList,
          onAppointmentCancelled: () => {
            cancelledAppointmentInTurn = true;
          }
        })
    });

    let finalState: ConversationState = turn.handoffRequested
      ? 'TRANSBORDO_HUMANO'
      : (turn.suggestedNextState ?? transition.nextState);

    if (!turn.handoffRequested && cancelledAppointmentInTurn && finalState === 'QUALIFICACAO') {
      const remainingConfirmed = await this.deps.db
        .select({ id: appointments.id })
        .from(appointments)
        .where(
          and(
            eq(appointments.clinicId, clinic.id),
            eq(appointments.patientId, patient.id),
            eq(appointments.status, 'CONFIRMADO'),
            gt(appointments.endsAt, new Date())
          )
        )
        .limit(1);

      finalState = resolveStateAfterAppointmentCancellation(remainingConfirmed.length);
    }

    const finalPaused = Boolean(turn.handoffRequested);
    const finalPriority: HandoffPriority | null = turn.handoffRequested
      ? 'P1'
      : conversation.handoffPriority;

    const sent = await this.deps.whatsapp.sendTextMessage({
      clinicId: clinic.id,
      phoneNumberId: clinic.metaPhoneNumberId ?? 'simulator',
      recipientPhone: normalizedPhone,
      text: turn.replyText
    });

    await this.deps.db.insert(messages).values({
      clinicId: clinic.id,
      conversationId: conversation.id,
      wamid: sent.wamid,
      direction: 'OUTBOUND',
      author: 'AI',
      type: 'TEXT',
      contentText: turn.replyText
    });

    await this.deps.db
      .update(conversations)
      .set({
        state: finalState,
        aiPaused: finalPaused,
        handoffPriority: finalPriority,
        handoffReason: turn.handoffReason ?? conversation.handoffReason,
        summary: `Última interação (${finalState}): ${effectiveText.slice(0, 140)}`,
        metaWindowExpiresAt: DateTime.utc().plus({ hours: 24 }).toJSDate(),
        lastPatientMessageAt: new Date(),
        updatedAt: new Date()
      })
      .where(eq(conversations.id, conversation.id));

    return {
      clinicId: clinic.id,
      conversationId: conversation.id,
      state: finalState,
      aiPaused: finalPaused,
      handoffPriority: finalPriority,
      transcript,
      mediaStorageKey,
      assistantReply: turn.replyText,
      guardrailBlocked: turn.guardrailBlocked
    };
  }

  private async upsertPatient(
    clinicId: string,
    normalizedPhone: string,
    phoneHash: string,
    patientName?: string
  ) {
    let [patient] = await this.deps.db
      .select()
      .from(patients)
      .where(and(eq(patients.clinicId, clinicId), eq(patients.phoneHash, phoneHash)))
      .limit(1);

    if (!patient) {
      [patient] = await this.deps.db
        .insert(patients)
        .values({
          clinicId,
          fullName: patientName ?? null,
          phoneEncrypted: this.phoneCrypto.encryptPhone(normalizedPhone),
          phoneHash,
          lgpdNoticeShownAt: new Date()
        })
        .returning();
    } else if (patientName && !patient.fullName) {
      [patient] = await this.deps.db
        .update(patients)
        .set({ fullName: patientName, updatedAt: new Date() })
        .where(eq(patients.id, patient.id))
        .returning();
    }
    return patient;
  }

  private async findOrCreateConversation(clinicId: string, patientId: string) {
    let [conversation] = await this.deps.db
      .select()
      .from(conversations)
      .where(and(eq(conversations.clinicId, clinicId), eq(conversations.patientId, patientId)))
      .orderBy(desc(conversations.updatedAt))
      .limit(1);

    if (!conversation) {
      [conversation] = await this.deps.db
        .insert(conversations)
        .values({
          clinicId,
          patientId,
          state: 'NOVA_CONVERSA',
          aiPaused: false,
          origin: 'SIMULATOR',
          metaWindowExpiresAt: DateTime.utc().plus({ hours: 24 }).toJSDate(),
          lastPatientMessageAt: new Date()
        })
        .returning();
    }
    return conversation;
  }

  private async handleNonLlmTransition(params: {
    clinic: typeof clinics.$inferSelect;
    patient: typeof patients.$inferSelect;
    conversation: typeof conversations.$inferSelect;
    normalizedPhone: string;
    transition: ReturnType<ConversationOrchestrator['processIncomingMessage']>;
    transcript?: string;
    mediaStorageKey?: string;
  }): Promise<ProcessInboundOutput> {
    const { clinic, patient, conversation, normalizedPhone, transition, transcript, mediaStorageKey } =
      params;
    const summary = transition.handoffReason
      ? `${patient.fullName ?? 'Paciente'}: ${transition.handoffReason}`
      : conversation.summary;

    await this.deps.db
      .update(conversations)
      .set({
        state: transition.nextState,
        aiPaused: transition.aiPaused,
        handoffPriority: transition.handoffPriority ?? conversation.handoffPriority,
        handoffReason: transition.handoffReason ?? conversation.handoffReason,
        summary,
        metaWindowExpiresAt: DateTime.utc().plus({ hours: 24 }).toJSDate(),
        lastPatientMessageAt: new Date(),
        updatedAt: new Date()
      })
      .where(eq(conversations.id, conversation.id));

    if (transition.systemReply) {
      const sent = await this.deps.whatsapp.sendTextMessage({
        clinicId: clinic.id,
        phoneNumberId: clinic.metaPhoneNumberId ?? 'simulator',
        recipientPhone: normalizedPhone,
        text: transition.systemReply
      });

      await this.deps.db.insert(messages).values({
        clinicId: clinic.id,
        conversationId: conversation.id,
        wamid: sent.wamid,
        direction: 'OUTBOUND',
        author: 'SYSTEM',
        type: 'TEXT',
        contentText: transition.systemReply
      });
    }

    if (transition.handoffPriority) {
      await this.deps.db.insert(auditEvents).values({
        clinicId: clinic.id,
        actorType: 'SYSTEM',
        actorId: 'orchestrator',
        action: `HANDOFF_${transition.handoffPriority}`,
        targetType: 'conversation',
        targetId: conversation.id,
        metadata: {
          reason: transition.handoffReason ?? null,
          mediaStorageKey: mediaStorageKey ?? null
        }
      });
    }

    return {
      clinicId: clinic.id,
      conversationId: conversation.id,
      state: transition.nextState,
      aiPaused: transition.aiPaused,
      handoffPriority: transition.handoffPriority ?? conversation.handoffPriority,
      transcript,
      mediaStorageKey,
      assistantReply: transition.systemReply,
      guardrailBlocked: transition.guardrailBlocked
    };
  }

  private async resolveClinic(clinicId?: string, phoneNumberId?: string) {
    if (clinicId) {
      const [found] = await this.deps.db
        .select()
        .from(clinics)
        .where(eq(clinics.id, clinicId))
        .limit(1);
      if (!found) {
        throw new ClinicNotFoundError();
      }
      return found;
    }

    if (phoneNumberId) {
      const [found] = await this.deps.db
        .select()
        .from(clinics)
        .where(eq(clinics.metaPhoneNumberId, phoneNumberId))
        .limit(1);
      if (!found) {
        throw new ClinicNotFoundError();
      }
      return found;
    }

    const [demo] = await this.deps.db.select().from(clinics).orderBy(asc(clinics.createdAt)).limit(1);
    if (!demo) {
      throw new Error(
        'Nenhuma clínica encontrada no banco. Rode a migration SQL no Supabase e execute `npm run db:seed`.'
      );
    }
    return demo;
  }
}
