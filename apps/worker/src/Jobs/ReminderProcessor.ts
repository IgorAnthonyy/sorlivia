import type { PhoneCryptoService } from '@sorlivia/adapters';
import {
  DEFAULT_TIMEZONE,
  evaluateReminderEligibility,
  type AppointmentStatus,
  type ReminderKind,
  type WhatsappPort
} from '@sorlivia/core';
import {
  and,
  appointments,
  auditEvents,
  clinics,
  conversations,
  desc,
  eq,
  messages,
  patients,
  professionals,
  type SorliviaDb
} from '@sorlivia/db';
import type { Job } from 'bullmq';
import { DateTime } from 'luxon';

export interface ReminderJobData {
  clinicId: string;
  appointmentId: string;
  kind: ReminderKind;
}

export interface ReminderProcessorDeps {
  db: SorliviaDb | null;
  whatsapp: WhatsappPort | null;
  phoneCrypto: PhoneCryptoService | null;
  whatsappProvider?: 'simulator' | 'meta';
  nowFn?: () => Date;
}

export interface ReminderExecutionResult {
  sent: boolean;
  reason?: string;
  wamid?: string;
}

export class ReminderProcessor {
  private readonly nowFn: () => Date;

  constructor(
    private readonly deps: ReminderProcessorDeps = {
      db: null,
      whatsapp: null,
      phoneCrypto: null
    }
  ) {
    this.nowFn = deps.nowFn ?? (() => new Date());
  }

  public async handle(job: Job<ReminderJobData>): Promise<ReminderExecutionResult> {
    const { clinicId, appointmentId, kind } = job.data;

    if (!this.deps.db || !this.deps.whatsapp || !this.deps.phoneCrypto) {
      if (kind !== 'REMINDER_24H' && kind !== 'REMINDER_2H') {
        return { sent: false, reason: 'unsupported_kind' };
      }
      return { sent: false, reason: 'unconfigured' };
    }

    const [appt] = await this.deps.db
      .select()
      .from(appointments)
      .where(and(eq(appointments.id, appointmentId), eq(appointments.clinicId, clinicId)))
      .limit(1);

    const preCheck = evaluateReminderEligibility({
      kind,
      appointmentStatus: (appt?.status as AppointmentStatus | undefined) ?? null,
      reminder24hSentAt: appt?.reminder24hSentAt ?? null,
      reminder2hSentAt: appt?.reminder2hSentAt ?? null,
      clinicPresent: true,
      patientPresent: true
    });
    if (!preCheck.eligible || !appt) {
      return { sent: false, reason: preCheck.reason };
    }

    const [[clinic], [patient], [professional], [conversation]] = await Promise.all([
      this.deps.db.select().from(clinics).where(eq(clinics.id, clinicId)).limit(1),
      this.deps.db.select().from(patients).where(eq(patients.id, appt.patientId)).limit(1),
      this.deps.db
        .select()
        .from(professionals)
        .where(eq(professionals.id, appt.professionalId))
        .limit(1),
      this.deps.db
        .select()
        .from(conversations)
        .where(
          and(eq(conversations.clinicId, clinicId), eq(conversations.patientId, appt.patientId))
        )
        .orderBy(desc(conversations.updatedAt))
        .limit(1)
    ]);

    const fullCheck = evaluateReminderEligibility({
      kind,
      appointmentStatus: appt.status as AppointmentStatus,
      reminder24hSentAt: appt.reminder24hSentAt,
      reminder2hSentAt: appt.reminder2hSentAt,
      patientOptOut: patient?.optOut,
      clinicPresent: Boolean(clinic),
      patientPresent: Boolean(patient)
    });
    if (!fullCheck.eligible || !clinic || !patient) {
      return { sent: false, reason: fullCheck.reason };
    }

    const provider = this.deps.whatsappProvider ?? 'simulator';

    if (provider === 'meta' && !clinic.metaPhoneNumberId?.trim()) {
      console.warn('[Reminders] Clínica sem metaPhoneNumberId configurado para envio via Meta.');
      return { sent: false, reason: 'missing_phone_number_id' };
    }

    const phoneNumberId = clinic.metaPhoneNumberId?.trim() || 'simulator';
    const recipientPhone = this.deps.phoneCrypto.decryptPhone(patient.phoneEncrypted);
    const localStart = DateTime.fromJSDate(appt.startsAt, { zone: 'utc' })
      .setZone(clinic.timezone || DEFAULT_TIMEZONE)
      .setLocale('pt-BR');
    const dateLabel = localStart.toFormat('dd/MM/yyyy');
    const timeLabel = localStart.toFormat('HH:mm');
    const firstName = patient.fullName?.trim().split(/\s+/)[0] || 'Paciente';
    const profName = professional?.name ?? 'nossa equipe';
    const timeframeLabel = kind === 'REMINDER_24H' ? 'amanhã' : 'em 2 horas';

    const messageText = `Olá, ${firstName}! Lembrete da ${clinic.name}: sua consulta de ${appt.specialty} com ${profName} está marcada para ${timeframeLabel} (${dateLabel} às ${timeLabel}). Por favor, responda para confirmar ou avisar se precisar remarcar.`;

    const sent =
      provider === 'meta'
        ? await this.deps.whatsapp.sendUtilityTemplate({
            clinicId,
            phoneNumberId,
            recipientPhone,
            templateName: 'sorlivia_lembrete_consulta',
            languageCode: 'pt_BR',
            bodyParameters: [firstName, clinic.name, appt.specialty, profName, dateLabel, timeLabel]
          })
        : await this.deps.whatsapp.sendTextMessage({
            clinicId,
            phoneNumberId,
            recipientPhone,
            text: messageText
          });

    const now = this.nowFn();

    if (conversation) {
      await this.deps.db.insert(messages).values({
        clinicId,
        conversationId: conversation.id,
        wamid: sent.wamid,
        direction: 'OUTBOUND',
        author: 'SYSTEM',
        type: 'TEXT',
        contentText: messageText
      });

      if (!conversation.aiPaused) {
        await this.deps.db
          .update(conversations)
          .set({
            state: 'LEMBRETE_PENDENTE',
            updatedAt: now
          })
          .where(eq(conversations.id, conversation.id));
      }
    }

    await this.deps.db
      .update(appointments)
      .set(
        kind === 'REMINDER_24H'
          ? { reminder24hSentAt: now, updatedAt: now }
          : { reminder2hSentAt: now, updatedAt: now }
      )
      .where(and(eq(appointments.id, appt.id), eq(appointments.clinicId, clinicId)));

    await this.deps.db.insert(auditEvents).values({
      clinicId,
      actorType: 'SYSTEM',
      actorId: 'worker-reminders',
      action: kind === 'REMINDER_24H' ? 'REMINDER_24H_SENT' : 'REMINDER_2H_SENT',
      targetType: 'appointment',
      targetId: appt.id,
      metadata: {
        kind,
        wamid: sent.wamid,
        provider
      }
    });

    return { sent: true, wamid: sent.wamid };
  }
}
