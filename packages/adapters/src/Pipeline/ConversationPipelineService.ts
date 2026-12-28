import crypto from 'node:crypto';
import { DateTime } from 'luxon';
import {
  ConversationOrchestrator,
  type CalendarPort,
  type ConversationState,
  type HandoffPriority,
  type MediaVaultPort,
  type SttPort,
  type WhatsappPort
} from '@sorlivia/core';
import {
  and,
  appointments,
  asc,
  auditEvents,
  clinicServices,
  clinics,
  conversations,
  desc,
  eq,
  gt,
  inArray,
  messages,
  patients,
  professionals,
  type SorliviaDb
} from '@sorlivia/db';
import { ClinicNotFoundError } from '../Errors/ClinicNotFoundError.js';
import { SlotConflictError } from '../Errors/SlotConflictError.js';
import type { OpenAiLlmAdapter } from '../Llm/OpenAiLlmAdapter.js';
import { PhoneCryptoService } from '../Security/PhoneCryptoService.js';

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
  llm: OpenAiLlmAdapter;
  stt: SttPort;
  mediaVault: MediaVaultPort;
  whatsapp: WhatsappPort;
  phoneCrypto?: PhoneCryptoService;
  orchestrator?: ConversationOrchestrator;
}

export class ConversationPipelineService {
  private readonly phoneCrypto: PhoneCryptoService;
  private readonly orchestrator: ConversationOrchestrator;

  constructor(private readonly deps: ConversationPipelineDeps) {
    this.phoneCrypto = deps.phoneCrypto ?? new PhoneCryptoService(process.env.PII_ENCRYPTION_KEY_HEX);
    this.orchestrator = deps.orchestrator ?? new ConversationOrchestrator();
  }

  public async processInboundMessage(input: ProcessInboundInput): Promise<ProcessInboundOutput> {
    const clinic = await this.resolveClinic(input.clinicId, input.phoneNumberId);
    const normalizedPhone = this.phoneCrypto.normalizePhone(input.patientPhone);
    const phoneHash = this.phoneCrypto.hashPhone(clinic.id, normalizedPhone);

    let [patient] = await this.deps.db
      .select()
      .from(patients)
      .where(and(eq(patients.clinicId, clinic.id), eq(patients.phoneHash, phoneHash)))
      .limit(1);

    if (!patient) {
      [patient] = await this.deps.db
        .insert(patients)
        .values({
          clinicId: clinic.id,
          fullName: input.patientName ?? null,
          phoneEncrypted: this.phoneCrypto.encryptPhone(normalizedPhone),
          phoneHash,
          lgpdNoticeShownAt: new Date()
        })
        .returning();
    } else if (input.patientName && !patient.fullName) {
      [patient] = await this.deps.db
        .update(patients)
        .set({ fullName: input.patientName, updatedAt: new Date() })
        .where(eq(patients.id, patient.id))
        .returning();
    }

    let [conversation] = await this.deps.db
      .select()
      .from(conversations)
      .where(and(eq(conversations.clinicId, clinic.id), eq(conversations.patientId, patient.id)))
      .orderBy(desc(conversations.updatedAt))
      .limit(1);

    if (!conversation) {
      [conversation] = await this.deps.db
        .insert(conversations)
        .values({
          clinicId: clinic.id,
          patientId: patient.id,
          state: 'NOVA_CONVERSA',
          aiPaused: false,
          origin: 'SIMULATOR',
          metaWindowExpiresAt: DateTime.utc().plus({ hours: 24 }).toJSDate(),
          lastPatientMessageAt: new Date()
        })
        .returning();
    }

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

    let mediaStorageKey: string | undefined;
    let transcript: string | undefined;
    let effectiveText = (input.text ?? '').trim();

    if (input.kind === 'audio' && input.mediaBuffer && input.mediaBuffer.length > 0) {
      const mimeType = input.mediaMimeType ?? 'audio/webm';
      try {
        const stored = await this.deps.mediaVault.storeMedia({
          clinicId: clinic.id,
          category: 'audio',
          objectId: `${wamid}.audio`,
          content: input.mediaBuffer,
          mimeType
        });
        mediaStorageKey = stored.storageKey;
      } catch {
        mediaStorageKey = undefined;
      }

      const sttResult = await this.deps.stt.transcribeAudio({
        clinicId: clinic.id,
        audioBuffer: input.mediaBuffer,
        mimeType,
        language: 'pt'
      });
      transcript = sttResult.transcript;
      effectiveText = transcript || '[Áudio sem fala identificável]';
    } else if ((input.kind === 'image' || input.kind === 'document') && input.mediaBuffer) {
      const mimeType = input.mediaMimeType ?? 'image/jpeg';
      try {
        const stored = await this.deps.mediaVault.storeMedia({
          clinicId: clinic.id,
          category: 'clinical',
          objectId: `${wamid}.bin`,
          content: input.mediaBuffer,
          mimeType
        });
        mediaStorageKey = stored.storageKey;
      } catch {
        mediaStorageKey = undefined;
      }
      effectiveText =
        effectiveText || '[Imagem/exame clínico enviado pelo paciente — armazenado no cofre privado]';
    }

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

    const [historyRows, profRows, patientAppointmentRows, serviceRows] = await Promise.all([
      this.deps.db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversation.id))
        .orderBy(asc(messages.createdAt)),
      this.deps.db
        .select()
        .from(professionals)
        .where(and(eq(professionals.clinicId, clinic.id), eq(professionals.active, true))),
      this.deps.db
        .select()
        .from(appointments)
        .where(
          and(
            eq(appointments.clinicId, clinic.id),
            eq(appointments.patientId, patient.id),
            inArray(appointments.status, ['HOLD', 'CONFIRMADO'])
          )
        )
        .orderBy(desc(appointments.createdAt)),
      this.deps.db
        .select()
        .from(clinicServices)
        .where(and(eq(clinicServices.clinicId, clinic.id), eq(clinicServices.active, true)))
        .orderBy(asc(clinicServices.name))
    ]);

    const professionalsSummary = profRows
      .map(
        (p) =>
          `- ${p.name} (ID: ${p.id}, ${p.cro}) | Especialidades: ${p.specialties.join(', ')} | Duração: ${p.defaultEvaluationMinutes} min`
      )
      .join('\n');

    const servicesPricingSummary =
      serviceRows.length > 0
        ? serviceRows
            .map(
              (s) =>
                `- ${s.name}: a partir de R$ ${(s.minPriceCents / 100).toFixed(2).replace('.', ',')} (${s.durationMinutes} min)${s.description ? ` — ${s.description}` : ''}`
            )
            .join('\n')
        : undefined;

    const evaluationService = serviceRows.find((s) => /avalia[cç][aã]o/i.test(s.name));

    const nowMs = Date.now();
    const profNameById = new Map(profRows.map((p) => [p.id, p.name]));
    const activePatientAppointments = patientAppointmentRows.filter((appt) => {
      if (appt.status === 'CONFIRMADO') {
        return true;
      }
      return appt.holdExpiresAt ? appt.holdExpiresAt.getTime() > nowMs : false;
    });

    const activePatientAppointmentsSummary =
      activePatientAppointments.length > 0
        ? activePatientAppointments
            .map((appt) => {
              const profName = profNameById.get(appt.professionalId) ?? 'Profissional';
              const localDate = DateTime.fromJSDate(appt.startsAt, { zone: 'utc' })
                .setZone(clinic.timezone)
                .setLocale('pt-BR')
                .toFormat("ccc dd/MM/yyyy 'às' HH:mm");
              const holdValidity =
                appt.status === 'HOLD' && appt.holdExpiresAt
                  ? ` | Validade do HOLD até ${DateTime.fromJSDate(appt.holdExpiresAt, { zone: 'utc' })
                      .setZone(clinic.timezone)
                      .toFormat('HH:mm')}`
                  : '';
              return `- appointmentId: ${appt.id} | status: ${appt.status} | especialidade: ${appt.specialty} | profissional: ${profName} | horário: ${localDate}${holdValidity}`;
            })
            .join('\n')
        : undefined;

    const conversationHistory = historyRows
      .slice(0, -1)
      .filter((m) => m.contentText)
      .map((m) => ({
        role: (m.author === 'PATIENT' ? 'patient' : 'assistant') as 'patient' | 'assistant',
        content: m.contentText!
      }));

    let cancelledAppointmentInTurn = false;

    const turn = await this.deps.llm.runConversationTurn({
      clinicId: clinic.id,
      clinicName: clinic.name,
      croResponsible: `${clinic.technicalResponsibleName} — ${clinic.technicalResponsibleCro}`,
      evaluationServicePriceCents: evaluationService?.minPriceCents ?? null,
      timezone: clinic.timezone,
      professionalsSummary,
      servicesPricingSummary,
      activePatientAppointmentsSummary,
      patientFullName: patient.fullName,
      state: transition.nextState,
      conversationHistory,
      latestPatientMessage: effectiveText,
      onToolCall: async (toolName, args) =>
        this.executeCalendarTool(toolName, args, {
          clinicId: clinic.id,
          patientId: patient.id,
          timezone: clinic.timezone,
          professionalsList: profRows,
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

      finalState = remainingConfirmed.length > 0 ? 'AGENDADO' : 'QUALIFICACAO';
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

  private async executeCalendarTool(
    toolName: string,
    args: Record<string, unknown>,
    ctx: {
      clinicId: string;
      patientId: string;
      timezone: string;
      professionalsList: Array<typeof professionals.$inferSelect>;
      onAppointmentCancelled?: () => void;
    }
  ): Promise<string> {
    try {
      if (toolName === 'list_available_slots') {
        const daysAhead = Number(args.daysAhead ?? 7);
        const profName = typeof args.professionalName === 'string' ? args.professionalName.toLowerCase() : undefined;
        const matchedProf = profName
          ? ctx.professionalsList.find((p) => p.name.toLowerCase().includes(profName))
          : undefined;

        const nowUtc = DateTime.utc();
        const rawDate = typeof args.date === 'string' ? args.date.trim() : '';
        const parsedTargetDay = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
          ? DateTime.fromISO(rawDate, { zone: ctx.timezone })
          : null;

        let fromIso = nowUtc.toISO()!;
        let toIso = nowUtc.plus({ days: Math.min(Math.max(daysAhead, 1), 21) }).toISO()!;
        let limit = 12;

        if (parsedTargetDay && parsedTargetDay.isValid) {
          const dayStartUtc = parsedTargetDay.startOf('day').toUTC();
          const dayEndUtc = parsedTargetDay.endOf('day').toUTC();
          fromIso = (dayStartUtc > nowUtc ? dayStartUtc : nowUtc).toISO()!;
          toIso = dayEndUtc.toISO()!;
          limit = 24;
        }

        const slots = await this.deps.calendar.listAvailableSlots({
          clinicId: ctx.clinicId,
          specialty: typeof args.specialty === 'string' ? args.specialty : undefined,
          professionalId: matchedProf?.id,
          fromIso,
          toIso,
          timezone: ctx.timezone,
          limit
        });

        return JSON.stringify({
          timezone: ctx.timezone,
          slots: slots.map((s) => {
            const startLocal = DateTime.fromISO(s.startsAtIso, { zone: 'utc' }).setZone(ctx.timezone);
            const endLocal = DateTime.fromISO(s.endsAtIso, { zone: 'utc' }).setZone(ctx.timezone);
            return {
              ...s,
              startsAtIso: startLocal.toISO() ?? s.startsAtIso,
              endsAtIso: endLocal.toISO() ?? s.endsAtIso,
              localLabel: startLocal.setLocale('pt-BR').toFormat("ccc dd/MM 'às' HH:mm")
            };
          })
        });
      }

      if (toolName === 'create_hold') {
        const professionalId = String(args.professionalId);
        const startsAtIso = this.normalizeIsoInClinicTimezone(String(args.startsAtIso), ctx.timezone);
        const endsAtIso = this.normalizeIsoInClinicTimezone(String(args.endsAtIso), ctx.timezone);
        const specialty =
          typeof args.specialty === 'string' && args.specialty.trim().length > 0
            ? args.specialty.trim()
            : 'Avaliação Geral';
        const requestedStartsAtMs = new Date(startsAtIso).getTime();

        const activeHolds = await this.findActivePatientHolds(ctx.clinicId, ctx.patientId);

        const existingSameSlot = activeHolds.find(
          (h) =>
            h.professionalId === professionalId &&
            !Number.isNaN(requestedStartsAtMs) &&
            h.startsAt.getTime() === requestedStartsAtMs
        );
        if (existingSameSlot) {
          const formatted = this.formatSlotInClinicTimezone(
            existingSameSlot.startsAt.toISOString(),
            existingSameSlot.endsAt.toISOString(),
            ctx.timezone
          );
          return JSON.stringify({
            ok: true,
            idempotent: true,
            hold: {
              appointmentId: existingSameSlot.id,
              status: existingSameSlot.status,
              holdExpiresAtIso: (existingSameSlot.holdExpiresAt ?? new Date()).toISOString(),
              startsAtIso: formatted.startsAtIso,
              endsAtIso: formatted.endsAtIso,
              localDateTime: formatted.localDateTime
            }
          });
        }

        for (const previousHold of activeHolds) {
          await this.deps.calendar.cancelAppointment({
            clinicId: ctx.clinicId,
            appointmentId: previousHold.id,
            patientId: ctx.patientId,
            reason: 'Substituído por nova pré-reserva do mesmo paciente'
          });
        }

        const hold = await this.deps.calendar.createHold({
          clinicId: ctx.clinicId,
          professionalId,
          patientId: ctx.patientId,
          specialty,
          startsAtIso,
          endsAtIso,
          holdMinutes: 15
        });
        const formatted = this.formatSlotInClinicTimezone(startsAtIso, endsAtIso, ctx.timezone);
        return JSON.stringify({
          ok: true,
          hold: {
            ...hold,
            startsAtIso: formatted.startsAtIso,
            endsAtIso: formatted.endsAtIso,
            localDateTime: formatted.localDateTime
          }
        });
      }

      if (toolName === 'confirm_hold') {
        const fullName = typeof args.patientFullName === 'string' ? args.patientFullName.trim() : '';
        if (fullName) {
          await this.deps.db
            .update(patients)
            .set({ fullName, updatedAt: new Date() })
            .where(eq(patients.id, ctx.patientId));
        }

        const activeHolds = await this.findActivePatientHolds(ctx.clinicId, ctx.patientId);
        const requestedId = typeof args.appointmentId === 'string' ? args.appointmentId.trim() : '';
        const matchedHold = requestedId
          ? activeHolds.find((h) => h.id === requestedId)
          : undefined;
        const resolvedAppointmentId = matchedHold?.id ?? activeHolds[0]?.id ?? requestedId;

        if (!resolvedAppointmentId) {
          return JSON.stringify({
            ok: false,
            conflict: true,
            message:
              'Nenhuma pré-reserva ativa encontrada para confirmar. Consulte list_available_slots novamente.'
          });
        }

        const confirmed = await this.deps.calendar.confirmHold({
          clinicId: ctx.clinicId,
          appointmentId: resolvedAppointmentId,
          patientId: ctx.patientId
        });
        const formatted = this.formatSlotInClinicTimezone(
          confirmed.startsAtIso,
          confirmed.endsAtIso,
          ctx.timezone
        );
        return JSON.stringify({
          ok: true,
          appointment: {
            ...confirmed,
            startsAtIso: formatted.startsAtIso,
            endsAtIso: formatted.endsAtIso,
            localDateTime: formatted.localDateTime
          }
        });
      }

      if (toolName === 'cancel_appointment') {
        const appointmentId = typeof args.appointmentId === 'string' ? args.appointmentId.trim() : '';
        if (!appointmentId) {
          return JSON.stringify({
            ok: false,
            error: 'Identificador do agendamento é obrigatório para cancelar.'
          });
        }

        await this.deps.calendar.cancelAppointment({
          clinicId: ctx.clinicId,
          appointmentId,
          patientId: ctx.patientId,
          reason: typeof args.reason === 'string' ? args.reason : undefined
        });
        ctx.onAppointmentCancelled?.();
        return JSON.stringify({ ok: true });
      }

      if (toolName === 'request_human_handoff') {
        return JSON.stringify({ ok: true, handoffQueued: true });
      }

      return JSON.stringify({ ok: false, error: `Ferramenta desconhecida: ${toolName}` });
    } catch (error) {
      if (error instanceof SlotConflictError) {
        return JSON.stringify({
          ok: false,
          conflict: true,
          message:
            error.message ||
            'Esse horário acabou de ser ocupado ou a pré-reserva expirou. Consulte list_available_slots novamente e ofereça novas opções ao paciente.'
        });
      }
      return JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : 'Erro interno ao consultar agenda.'
      });
    }
  }

  private normalizeIsoInClinicTimezone(rawIso: string, timezone: string): string {
    const trimmed = rawIso.trim();
    const hasExplicitOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
    const parsed = hasExplicitOffset
      ? DateTime.fromISO(trimmed)
      : DateTime.fromISO(trimmed, { zone: timezone });
    if (parsed.isValid) {
      return parsed.setZone(timezone).toISO() ?? trimmed;
    }
    return trimmed;
  }

  private formatSlotInClinicTimezone(
    startsAtIso: string,
    endsAtIso: string,
    timezone: string
  ): { startsAtIso: string; endsAtIso: string; localDateTime: string } {
    const startLocal = DateTime.fromISO(startsAtIso, { zone: 'utc' }).setZone(timezone);
    const endLocal = DateTime.fromISO(endsAtIso, { zone: 'utc' }).setZone(timezone);
    return {
      startsAtIso: startLocal.isValid ? (startLocal.toISO() ?? startsAtIso) : startsAtIso,
      endsAtIso: endLocal.isValid ? (endLocal.toISO() ?? endsAtIso) : endsAtIso,
      localDateTime: startLocal.isValid
        ? startLocal.setLocale('pt-BR').toFormat("ccc dd/MM 'às' HH:mm")
        : startsAtIso
    };
  }

  private async findActivePatientHolds(clinicId: string, patientId: string) {
    return this.deps.db
      .select()
      .from(appointments)
      .where(
        and(
          eq(appointments.clinicId, clinicId),
          eq(appointments.patientId, patientId),
          eq(appointments.status, 'HOLD'),
          gt(appointments.holdExpiresAt, new Date())
        )
      )
      .orderBy(desc(appointments.createdAt));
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
