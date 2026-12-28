import { DateTime } from 'luxon';
import {
  and,
  appointments,
  asc,
  clinicServices,
  desc,
  eq,
  inArray,
  messages,
  professionals,
  type SorliviaDb
} from '@sorlivia/db';

export interface BuiltConversationContext {
  professionalsList: Array<typeof professionals.$inferSelect>;
  professionalsSummary: string;
  servicesPricingSummary?: string;
  evaluationServicePriceCents: number | null;
  activePatientAppointmentsSummary?: string;
  conversationHistory: Array<{ role: 'patient' | 'assistant'; content: string }>;
}

export class ConversationContextBuilder {
  constructor(private readonly db: SorliviaDb) {}

  public async build(params: {
    clinicId: string;
    conversationId: string;
    patientId: string;
    timezone: string;
  }): Promise<BuiltConversationContext> {
    const [historyRows, profRows, patientAppointmentRows, serviceRows] = await Promise.all([
      this.db
        .select()
        .from(messages)
        .where(eq(messages.conversationId, params.conversationId))
        .orderBy(asc(messages.createdAt)),
      this.db
        .select()
        .from(professionals)
        .where(and(eq(professionals.clinicId, params.clinicId), eq(professionals.active, true))),
      this.db
        .select()
        .from(appointments)
        .where(
          and(
            eq(appointments.clinicId, params.clinicId),
            eq(appointments.patientId, params.patientId),
            inArray(appointments.status, ['HOLD', 'CONFIRMADO'])
          )
        )
        .orderBy(desc(appointments.createdAt)),
      this.db
        .select()
        .from(clinicServices)
        .where(and(eq(clinicServices.clinicId, params.clinicId), eq(clinicServices.active, true)))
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
                .setZone(params.timezone)
                .setLocale('pt-BR')
                .toFormat("ccc dd/MM/yyyy 'às' HH:mm");
              const holdValidity =
                appt.status === 'HOLD' && appt.holdExpiresAt
                  ? ` | Validade do HOLD até ${DateTime.fromJSDate(appt.holdExpiresAt, { zone: 'utc' })
                      .setZone(params.timezone)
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

    return {
      professionalsList: profRows,
      professionalsSummary,
      servicesPricingSummary,
      evaluationServicePriceCents: evaluationService?.minPriceCents ?? null,
      activePatientAppointmentsSummary,
      conversationHistory
    };
  }
}
