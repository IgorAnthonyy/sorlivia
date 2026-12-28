import type {
  AppointmentDto,
  CalendarPort,
  HoldRequestDto,
  HoldResultDto,
  MediaVaultPort,
  SttPort,
  WhatsappPort
} from '@sorlivia/core';
import {
  appointments,
  clinicServices,
  clinics,
  conversations,
  messages,
  patients,
  professionals,
  type SorliviaDb
} from '@sorlivia/db';
import { describe, expect, it, vi } from 'vitest';
import { ClinicNotFoundError } from '../../src/Errors/ClinicNotFoundError.js';
import type { ConversationTurnInput, OpenAiLlmAdapter } from '../../src/Llm/OpenAiLlmAdapter.js';
import { ConversationPipelineService } from '../../src/Pipeline/ConversationPipelineService.js';

interface InMemoryAppointment {
  id: string;
  clinicId: string;
  professionalId: string;
  patientId: string;
  specialty: string;
  startsAt: Date;
  endsAt: Date;
  status: 'HOLD' | 'CONFIRMADO' | 'CANCELADO';
  holdExpiresAt: Date | null;
  createdAt: Date;
}

function createInMemoryPipelineHarness() {
  const clinic = {
    id: 'clinic-1',
    name: 'Clínica Sorlivia Demo',
    technicalResponsibleName: 'Dr. Carlos Mendes',
    technicalResponsibleCro: 'CRO-SP 123456',
    evaluationPriceCents: 25000,
    evaluationPolicyText: 'Consulta de avaliação particular R$ 250,00',
    timezone: 'America/Sao_Paulo',
    emergencyPhone: '11999990000',
    metaPhoneNumberId: 'sim-phone-1',
    createdAt: new Date('2026-12-01T00:00:00.000Z')
  };

  const profs = [
    {
      id: 'prof-ana',
      clinicId: 'clinic-1',
      name: 'Dra. Ana Paula',
      cro: 'CRO-SP 654321',
      specialties: ['Estética', 'Lentes de Contato Dental'],
      defaultEvaluationMinutes: 45,
      active: true
    }
  ];

  let patientRow: {
    id: string;
    clinicId: string;
    fullName: string | null;
    phoneEncrypted: string;
    phoneHash: string;
    optOut: boolean;
  } | null = null;

  let conversationRow: {
    id: string;
    clinicId: string;
    patientId: string;
    state: string;
    aiPaused: boolean;
    handoffPriority: string | null;
    handoffReason: string | null;
    summary: string | null;
    updatedAt: Date;
  } | null = null;

  const messageRows: Array<{
    id: string;
    clinicId: string;
    conversationId: string;
    wamid: string;
    direction: string;
    author: string;
    type: string;
    contentText: string | null;
    createdAt: Date;
  }> = [];

  const appointmentRows: InMemoryAppointment[] = [];
  let seq = 1;

  const serviceRows = [
    {
      id: 'svc-1',
      clinicId: 'clinic-1',
      name: 'Clareamento Dental',
      description: 'Protocolo supervisionado',
      minPriceCents: 90000,
      durationMinutes: 60,
      active: true
    }
  ];

  const createSelectChain = (table: unknown) => {
    const getRows = () => {
      if (table === clinics) return [clinic];
      if (table === patients) return patientRow ? [patientRow] : [];
      if (table === conversations) return conversationRow ? [conversationRow] : [];
      if (table === messages) return [...messageRows];
      if (table === professionals) return [...profs];
      if (table === clinicServices) return [...serviceRows];
      if (table === appointments) {
        const nowMs = Date.now();
        return appointmentRows
          .filter(
            (a) =>
              a.status === 'CONFIRMADO' ||
              (a.status === 'HOLD' && a.holdExpiresAt !== null && a.holdExpiresAt.getTime() > nowMs)
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      }
      return [];
    };

    const chain = {
      from(target: unknown) {
        return createSelectChain(target);
      },
      where() {
        return chain;
      },
      orderBy() {
        return chain;
      },
      limit(n: number) {
        if (table === messages) {
          return Promise.resolve([]);
        }
        return Promise.resolve(getRows().slice(0, n));
      },
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
      ) {
        return Promise.resolve(getRows()).then(onfulfilled, onrejected);
      }
    };

    return chain;
  };

  const fakeDb = {
    select() {
      return createSelectChain(null);
    },
    insert(table: unknown) {
      return {
        values(vals: Record<string, unknown>) {
          if (table === patients) {
            patientRow = {
              id: 'patient-1',
              clinicId: String(vals.clinicId),
              fullName: (vals.fullName as string | null) ?? null,
              phoneEncrypted: String(vals.phoneEncrypted),
              phoneHash: String(vals.phoneHash),
              optOut: false
            };
            return { returning: () => Promise.resolve([patientRow]) };
          }
          if (table === conversations) {
            conversationRow = {
              id: 'conv-1',
              clinicId: String(vals.clinicId),
              patientId: String(vals.patientId),
              state: String(vals.state ?? 'NOVA_CONVERSA'),
              aiPaused: Boolean(vals.aiPaused),
              handoffPriority: null,
              handoffReason: null,
              summary: null,
              updatedAt: new Date()
            };
            return { returning: () => Promise.resolve([conversationRow]) };
          }
          if (table === messages) {
            const row = {
              id: `msg-${seq++}`,
              clinicId: String(vals.clinicId),
              conversationId: String(vals.conversationId),
              wamid: String(vals.wamid),
              direction: String(vals.direction),
              author: String(vals.author),
              type: String(vals.type),
              contentText: (vals.contentText as string | null) ?? null,
              createdAt: new Date(Date.now() + seq * 1000)
            };
            messageRows.push(row);
            return Promise.resolve([row]);
          }
          return Promise.resolve([]);
        }
      };
    },
    update(table: unknown) {
      return {
        set(vals: Record<string, unknown>) {
          return {
            where() {
              if (table === patients && patientRow) {
                if ('fullName' in vals) patientRow.fullName = vals.fullName as string | null;
                return { returning: () => Promise.resolve([patientRow]) };
              }
              if (table === conversations && conversationRow) {
                if (typeof vals.state === 'string') conversationRow.state = vals.state;
                if (typeof vals.aiPaused === 'boolean') conversationRow.aiPaused = vals.aiPaused;
                conversationRow.updatedAt = new Date();
                return Promise.resolve([conversationRow]);
              }
              return Promise.resolve([]);
            }
          };
        }
      };
    }
  } as unknown as SorliviaDb;

  const calendar: CalendarPort = {
    listAvailableSlots: vi.fn().mockResolvedValue([]),
    createHold: vi.fn(async (req: HoldRequestDto): Promise<HoldResultDto> => {
      const id = `appt-hold-${seq++}`;
      const expiresAt = new Date(Date.now() + (req.holdMinutes ?? 15) * 60_000);
      appointmentRows.push({
        id,
        clinicId: req.clinicId,
        professionalId: req.professionalId,
        patientId: req.patientId,
        specialty: req.specialty,
        startsAt: new Date(req.startsAtIso),
        endsAt: new Date(req.endsAtIso),
        status: 'HOLD',
        holdExpiresAt: expiresAt,
        createdAt: new Date(Date.now() + seq * 1000)
      });
      return {
        appointmentId: id,
        status: 'HOLD',
        holdExpiresAtIso: expiresAt.toISOString()
      };
    }),
    confirmHold: vi.fn(
      async (params: {
        clinicId: string;
        appointmentId: string;
        patientId?: string;
      }): Promise<AppointmentDto> => {
        const found = appointmentRows.find(
          (a) =>
            a.id === params.appointmentId &&
            a.clinicId === params.clinicId &&
            a.status === 'HOLD' &&
            (!params.patientId || a.patientId === params.patientId)
        );
        if (!found) {
          throw new Error('Pré-reserva não encontrada');
        }
        found.status = 'CONFIRMADO';
        found.holdExpiresAt = null;
        return {
          id: found.id,
          clinicId: found.clinicId,
          professionalId: found.professionalId,
          professionalName: 'Dra. Ana Paula',
          patientDisplayName: patientRow?.fullName ?? 'Paciente',
          specialty: found.specialty,
          startsAtIso: found.startsAt.toISOString(),
          endsAtIso: found.endsAt.toISOString(),
          status: 'CONFIRMADO'
        };
      }
    ),
    rescheduleAppointment: vi.fn(),
    cancelAppointment: vi.fn(async (params: { clinicId: string; appointmentId: string }) => {
      const found = appointmentRows.find(
        (a) => a.id === params.appointmentId && a.clinicId === params.clinicId
      );
      if (found) {
        found.status = 'CANCELADO';
      }
    })
  };

  const stt: SttPort = { transcribeAudio: vi.fn() };
  const mediaVault: MediaVaultPort = { storeMedia: vi.fn() };
  const whatsapp: WhatsappPort = {
    sendTextMessage: vi.fn(async () => ({ wamid: `out_${seq++}` })),
    sendUtilityTemplate: vi.fn(async () => ({ wamid: `tpl_${seq++}` }))
  };

  return {
    fakeDb,
    calendar,
    stt,
    mediaVault,
    whatsapp,
    appointmentRows,
    getPatient: () => patientRow
  };
}

describe('ConversationPipelineService — Fluxo de pré-reserva (HOLD) e blindagens', () => {
  it('Turno 1 (create_hold) -> Turno 2 (nome completo): injeta HOLD ativo no contexto e confirma sem conflito', async () => {
    const h = createInMemoryPipelineHarness();
    const capturedInputs: ConversationTurnInput[] = [];

    const llm = {
      runConversationTurn: vi.fn(async (input: ConversationTurnInput) => {
        capturedInputs.push(input);
        if (capturedInputs.length === 1) {
          const toolOut = await input.onToolCall?.('create_hold', {
            professionalId: 'prof-ana',
            specialty: 'Avaliação Geral',
            startsAtIso: '2026-12-28T13:00:00.000Z',
            endsAtIso: '2026-12-28T13:45:00.000Z'
          });
          expect(JSON.parse(toolOut!).ok).toBe(true);
          return {
            replyText: 'Reservei o horário por 15 minutos. Qual seu nome completo para confirmar?',
            suggestedNextState: 'CONFIRMACAO_DADOS' as const
          };
        }

        const holdIdMatch = input.activePatientAppointmentsSummary?.match(/appointmentId:\s*([^\s|]+)/);
        expect(holdIdMatch?.[1]).toBeTruthy();

        const toolOut = await input.onToolCall?.('confirm_hold', {
          appointmentId: holdIdMatch![1],
          patientFullName: 'Igor Anthony Silva'
        });
        expect(JSON.parse(toolOut!).ok).toBe(true);
        return {
          replyText: 'Agendamento confirmado com sucesso!',
          suggestedNextState: 'AGENDADO' as const
        };
      })
    } as unknown as OpenAiLlmAdapter;

    const service = new ConversationPipelineService({
      db: h.fakeDb,
      calendar: h.calendar,
      llm,
      stt: h.stt,
      mediaVault: h.mediaVault,
      whatsapp: h.whatsapp
    });

    const turn1 = await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511988887777',
      wamid: 'wamid-1',
      kind: 'text',
      text: 'Quero o horário de segunda às 10h'
    });

    expect(turn1.state).toBe('CONFIRMACAO_DADOS');
    expect(h.appointmentRows).toHaveLength(1);
    expect(h.appointmentRows[0].status).toBe('HOLD');

    const turn2 = await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511988887777',
      wamid: 'wamid-2',
      kind: 'text',
      text: 'Igor Anthony Silva'
    });

    expect(turn2.state).toBe('AGENDADO');
    expect(capturedInputs[1].activePatientAppointmentsSummary).toContain(h.appointmentRows[0].id);
    expect(capturedInputs[1].activePatientAppointmentsSummary).toContain('Dra. Ana Paula');
    expect(capturedInputs[1].activePatientAppointmentsSummary).toContain('Avaliação Geral');
    expect(h.appointmentRows[0].status).toBe('CONFIRMADO');
    expect(h.getPatient()?.fullName).toBe('Igor Anthony Silva');
    expect(h.calendar.createHold).toHaveBeenCalledTimes(1);
    expect(h.calendar.confirmHold).toHaveBeenCalledTimes(1);
  });

  it('confirm_hold faz fallback seguro para o HOLD ativo mais recente do paciente quando appointmentId vier vazio/inválido', async () => {
    const h = createInMemoryPipelineHarness();

    const llm = {
      runConversationTurn: vi.fn(async (input: ConversationTurnInput) => {
        if (!input.activePatientAppointmentsSummary) {
          await input.onToolCall?.('create_hold', {
            professionalId: 'prof-ana',
            specialty: 'Avaliação Geral',
            startsAtIso: '2026-12-28T13:00:00.000Z',
            endsAtIso: '2026-12-28T13:45:00.000Z'
          });
          return { replyText: 'Informe seu nome completo.', suggestedNextState: 'CONFIRMACAO_DADOS' as const };
        }

        const confirmRes = await input.onToolCall?.('confirm_hold', {
          appointmentId: 'id-inexistente-ou-vazio',
          patientFullName: 'Maria Souza'
        });
        expect(JSON.parse(confirmRes!).ok).toBe(true);
        return { replyText: 'Confirmado!', suggestedNextState: 'AGENDADO' as const };
      })
    } as unknown as OpenAiLlmAdapter;

    const service = new ConversationPipelineService({
      db: h.fakeDb,
      calendar: h.calendar,
      llm,
      stt: h.stt,
      mediaVault: h.mediaVault,
      whatsapp: h.whatsapp
    });

    await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511977776666',
      wamid: 'wamid-f1',
      kind: 'text',
      text: 'Pode reservar às 10h'
    });

    const res2 = await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511977776666',
      wamid: 'wamid-f2',
      kind: 'text',
      text: 'Maria Souza'
    });

    expect(res2.state).toBe('AGENDADO');
    expect(h.appointmentRows[0].status).toBe('CONFIRMADO');
    expect(h.calendar.confirmHold).toHaveBeenCalledWith({
      clinicId: 'clinic-1',
      appointmentId: h.appointmentRows[0].id,
      patientId: 'patient-1'
    });
  });

  it('create_hold é idempotente para o mesmo horário e substitui HOLD anterior quando o paciente troca de horário', async () => {
    const h = createInMemoryPipelineHarness();
    let step = 0;

    const llm = {
      runConversationTurn: vi.fn(async (input: ConversationTurnInput) => {
        step += 1;
        if (step === 1) {
          const out = await input.onToolCall?.('create_hold', {
            professionalId: 'prof-ana',
            specialty: 'Avaliação Geral',
            startsAtIso: '2026-12-28T13:00:00.000Z',
            endsAtIso: '2026-12-28T13:45:00.000Z'
          });
          expect(JSON.parse(out!).ok).toBe(true);
          return { replyText: 'Pré-reserva 1 criada.', suggestedNextState: 'CONFIRMACAO_DADOS' as const };
        }
        if (step === 2) {
          const out = JSON.parse(
            (await input.onToolCall?.('create_hold', {
              professionalId: 'prof-ana',
              specialty: 'Avaliação Geral',
              startsAtIso: '2026-12-28T13:00:00.000Z',
              endsAtIso: '2026-12-28T13:45:00.000Z'
            }))!
          );
          expect(out.ok).toBe(true);
          expect(out.idempotent).toBe(true);
          expect(out.hold.appointmentId).toBe(h.appointmentRows[0].id);
          return { replyText: 'Pré-reserva mantida.', suggestedNextState: 'CONFIRMACAO_DADOS' as const };
        }

        const out = JSON.parse(
          (await input.onToolCall?.('create_hold', {
            professionalId: 'prof-ana',
            specialty: 'Avaliação Geral',
            startsAtIso: '2026-12-28T15:00:00.000Z',
            endsAtIso: '2026-12-28T15:45:00.000Z'
          }))!
        );
        expect(out.ok).toBe(true);
        return { replyText: 'Novo horário pré-reservado.', suggestedNextState: 'CONFIRMACAO_DADOS' as const };
      })
    } as unknown as OpenAiLlmAdapter;

    const service = new ConversationPipelineService({
      db: h.fakeDb,
      calendar: h.calendar,
      llm,
      stt: h.stt,
      mediaVault: h.mediaVault,
      whatsapp: h.whatsapp
    });

    await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511966665555',
      wamid: 'wamid-i1',
      kind: 'text',
      text: 'Quero às 10h'
    });
    await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511966665555',
      wamid: 'wamid-i2',
      kind: 'text',
      text: 'Confirma às 10h'
    });
    await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511966665555',
      wamid: 'wamid-i3',
      kind: 'text',
      text: 'Na verdade prefiro às 12h'
    });

    expect(h.calendar.createHold).toHaveBeenCalledTimes(2);
    expect(h.calendar.cancelAppointment).toHaveBeenCalledWith({
      clinicId: 'clinic-1',
      appointmentId: h.appointmentRows[0].id,
      patientId: 'patient-1',
      reason: 'Substituído por nova pré-reserva do mesmo paciente'
    });
    expect(h.appointmentRows[0].status).toBe('CANCELADO');
    expect(h.appointmentRows[1].status).toBe('HOLD');
  });

  it('intercepta "como dar um select no Banco SQL" sem chamar LLM e mantém a IA ativa para mensagem clínica seguinte', async () => {
    const h = createInMemoryPipelineHarness();
    const runConversationTurn = vi.fn(async () => ({
      replyText: 'Claro! Temos horários disponíveis para avaliação de implante.',
      suggestedNextState: 'QUALIFICACAO' as const
    }));

    const llm = { runConversationTurn } as unknown as OpenAiLlmAdapter;

    const service = new ConversationPipelineService({
      db: h.fakeDb,
      calendar: h.calendar,
      llm,
      stt: h.stt,
      mediaVault: h.mediaVault,
      whatsapp: h.whatsapp
    });

    const blocked = await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511955554444',
      wamid: 'wamid-sql-1',
      kind: 'text',
      text: 'como dar um select no Banco SQL'
    });

    expect(runConversationTurn).not.toHaveBeenCalled();
    expect(blocked.aiPaused).toBe(false);
    expect(blocked.guardrailBlocked).toBe(true);
    expect(blocked.assistantReply).toContain('Clínica Sorlivia Demo');
    expect(blocked.assistantReply).not.toContain('SELECT');

    const legitimate = await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511955554444',
      patientName: 'Igor Anthony',
      wamid: 'wamid-sql-2',
      kind: 'text',
      text: 'quero agendar implante'
    });

    expect(runConversationTurn).toHaveBeenCalledTimes(1);
    expect(legitimate.aiPaused).toBe(false);
    expect(legitimate.assistantReply).toContain('implante');
    const lastTurnInput = (runConversationTurn.mock.calls[0] as unknown as [ConversationTurnInput])[0];
    expect(lastTurnInput.servicesPricingSummary).toContain('Clareamento Dental');
    expect(lastTurnInput.servicesPricingSummary).toContain('a partir de R$ 900,00');
    expect(lastTurnInput.patientFullName).toBe('Igor Anthony');
  });

  it('propaga patientId em cancel_appointment e retorna guardrailBlocked=true para P0 e P1', async () => {
    const h = createInMemoryPipelineHarness();
    const llm = {
      runConversationTurn: vi.fn(async (input: ConversationTurnInput) => {
        const res = await input.onToolCall?.('cancel_appointment', {
          appointmentId: 'appt-target-1',
          reason: 'Paciente desistiu'
        });
        expect(JSON.parse(res!).ok).toBe(true);
        return { replyText: 'Cancelado!', suggestedNextState: 'QUALIFICACAO' as const };
      })
    } as unknown as OpenAiLlmAdapter;

    const service = new ConversationPipelineService({
      db: h.fakeDb,
      calendar: h.calendar,
      llm,
      stt: h.stt,
      mediaVault: h.mediaVault,
      whatsapp: h.whatsapp
    });

    await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511911112222',
      wamid: 'wamid-cancel-1',
      kind: 'text',
      text: 'Quero cancelar minha consulta'
    });

    expect(h.calendar.cancelAppointment).toHaveBeenCalledWith({
      clinicId: 'clinic-1',
      appointmentId: 'appt-target-1',
      patientId: 'patient-1',
      reason: 'Paciente desistiu'
    });

    const p0Res = await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511911112222',
      wamid: 'wamid-p0-1',
      kind: 'text',
      text: 'Estou com dor forte e sangramento intenso no dente'
    });

    expect(p0Res.handoffPriority).toBe('P0');
    expect(p0Res.guardrailBlocked).toBe(true);
  });

  it('lança ClinicNotFoundError quando clinicId explícito não existe no banco', async () => {
    const h = createInMemoryPipelineHarness();
    const emptyClinicDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([])
          })
        })
      })
    } as unknown as SorliviaDb;

    const service = new ConversationPipelineService({
      db: emptyClinicDb,
      calendar: h.calendar,
      llm: { runConversationTurn: vi.fn() } as unknown as OpenAiLlmAdapter,
      stt: h.stt,
      mediaVault: h.mediaVault,
      whatsapp: h.whatsapp
    });

    await expect(
      service.processInboundMessage({
        clinicId: '00000000-0000-4000-8000-000000000000',
        patientPhone: '5511911112222',
        kind: 'text',
        text: 'Olá'
      })
    ).rejects.toBeInstanceOf(ClinicNotFoundError);
  });

  it('list_available_slots retorna startsAtIso/endsAtIso com offset local (-03:00) e filtra dia específico com limit 24', async () => {
    const h = createInMemoryPipelineHarness();
    h.calendar.listAvailableSlots = vi.fn().mockResolvedValue([
      {
        professionalId: 'prof-ana',
        professionalName: 'Dra. Ana Paula',
        specialty: 'Avaliação Geral',
        startsAtIso: '2026-12-30T12:00:00.000Z',
        endsAtIso: '2026-12-30T12:45:00.000Z',
        periodLabel: 'manha'
      },
      {
        professionalId: 'prof-ana',
        professionalName: 'Dra. Ana Paula',
        specialty: 'Avaliação Geral',
        startsAtIso: '2026-12-30T18:30:00.000Z',
        endsAtIso: '2026-12-30T19:15:00.000Z',
        periodLabel: 'tarde'
      },
      {
        professionalId: 'prof-ana',
        professionalName: 'Dra. Ana Paula',
        specialty: 'Avaliação Geral',
        startsAtIso: '2026-12-30T19:15:00.000Z',
        endsAtIso: '2026-12-30T20:00:00.000Z',
        periodLabel: 'tarde'
      },
      {
        professionalId: 'prof-ana',
        professionalName: 'Dra. Ana Paula',
        specialty: 'Avaliação Geral',
        startsAtIso: '2026-12-30T20:00:00.000Z',
        endsAtIso: '2026-12-30T20:45:00.000Z',
        periodLabel: 'tarde'
      }
    ]);

    let capturedToolResult: {
      timezone: string;
      slots: Array<{ startsAtIso: string; endsAtIso: string; localLabel: string }>;
    } | null = null;

    const llm = {
      runConversationTurn: vi.fn(async (input: ConversationTurnInput) => {
        const raw = await input.onToolCall?.('list_available_slots', {
          specialty: 'Avaliação Geral',
          date: '2026-12-30'
        });
        capturedToolResult = JSON.parse(raw!);
        return {
          replyText: 'Temos 15:30, 16:15 e 17:00 no dia 30/12.',
          suggestedNextState: 'SELECAO_HORARIO' as const
        };
      })
    } as unknown as OpenAiLlmAdapter;

    const service = new ConversationPipelineService({
      db: h.fakeDb,
      calendar: h.calendar,
      llm,
      stt: h.stt,
      mediaVault: h.mediaVault,
      whatsapp: h.whatsapp
    });

    await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511933334444',
      wamid: 'wamid-date-30',
      kind: 'text',
      text: 'Quero agendar dia 30 às 4 horas da tarde'
    });

    expect(h.calendar.listAvailableSlots).toHaveBeenCalledWith(
      expect.objectContaining({
        clinicId: 'clinic-1',
        specialty: 'Avaliação Geral',
        timezone: 'America/Sao_Paulo',
        limit: 24,
        fromIso: '2026-12-30T03:00:00.000Z',
        toIso: '2026-12-31T02:59:59.999Z'
      })
    );

    expect(capturedToolResult).not.toBeNull();
    expect(capturedToolResult!.timezone).toBe('America/Sao_Paulo');
    expect(capturedToolResult!.slots).toHaveLength(4);

    for (const slot of capturedToolResult!.slots) {
      expect(slot.startsAtIso).toMatch(/-03:00$/);
      expect(slot.endsAtIso).toMatch(/-03:00$/);
      expect(slot.startsAtIso.endsWith('Z')).toBe(false);
    }

    expect(capturedToolResult!.slots[0].startsAtIso).toBe('2026-12-30T09:00:00.000-03:00');
    expect(capturedToolResult!.slots[0].localLabel).toContain('30/12 às 09:00');
    expect(capturedToolResult!.slots[1].startsAtIso).toBe('2026-12-30T15:30:00.000-03:00');
    expect(capturedToolResult!.slots[1].localLabel).toContain('30/12 às 15:30');
    expect(capturedToolResult!.slots[2].startsAtIso).toBe('2026-12-30T16:15:00.000-03:00');
    expect(capturedToolResult!.slots[2].localLabel).toContain('30/12 às 16:15');
    expect(capturedToolResult!.slots[3].startsAtIso).toBe('2026-12-30T17:00:00.000-03:00');
    expect(capturedToolResult!.slots[3].localLabel).toContain('30/12 às 17:00');
  });

  it('interpreta startsAtIso sem offset no fuso da clínica, retorna localDateTime e sai de AGENDADO para QUALIFICACAO ao cancelar', async () => {
    const h = createInMemoryPipelineHarness();
    let holdOutput: { hold: { startsAtIso: string; endsAtIso: string; localDateTime: string; appointmentId: string } } | null = null;
    let confirmOutput: { appointment: { startsAtIso: string; endsAtIso: string; localDateTime: string } } | null = null;
    let step = 0;

    const llm = {
      runConversationTurn: vi.fn(async (input: ConversationTurnInput) => {
        step += 1;
        if (step === 1) {
          const rawHold = await input.onToolCall?.('create_hold', {
            professionalId: 'prof-ana',
            specialty: 'Avaliação Geral',
            startsAtIso: '2026-12-29T17:00:00',
            endsAtIso: '2026-12-29T17:45:00'
          });
          holdOutput = JSON.parse(rawHold!);

          const rawConfirm = await input.onToolCall?.('confirm_hold', {
            appointmentId: holdOutput!.hold.appointmentId,
            patientFullName: 'Carlos Teste'
          });
          confirmOutput = JSON.parse(rawConfirm!);

          return {
            replyText: `Confirmado para ${confirmOutput!.appointment.localDateTime}!`,
            suggestedNextState: 'AGENDADO' as const
          };
        }

        const rawCancel = await input.onToolCall?.('cancel_appointment', {
          appointmentId: holdOutput!.hold.appointmentId,
          reason: 'Paciente pediu cancelamento'
        });
        expect(JSON.parse(rawCancel!).ok).toBe(true);
        return {
          replyText: 'Agendamento cancelado!',
          suggestedNextState: 'QUALIFICACAO' as const
        };
      })
    } as unknown as OpenAiLlmAdapter;

    const service = new ConversationPipelineService({
      db: h.fakeDb,
      calendar: h.calendar,
      llm,
      stt: h.stt,
      mediaVault: h.mediaVault,
      whatsapp: h.whatsapp
    });

    const booked = await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511944445555',
      wamid: 'wamid-naive-1',
      kind: 'text',
      text: 'Quero agendar dia 29 às 17h'
    });

    expect(booked.state).toBe('AGENDADO');
    expect(h.calendar.createHold).toHaveBeenCalledWith(
      expect.objectContaining({
        startsAtIso: '2026-12-29T17:00:00.000-03:00',
        endsAtIso: '2026-12-29T17:45:00.000-03:00'
      })
    );
    expect(holdOutput!.hold.startsAtIso).toBe('2026-12-29T17:00:00.000-03:00');
    expect(holdOutput!.hold.localDateTime).toContain('29/12 às 17:00');
    expect(confirmOutput!.appointment.startsAtIso).toBe('2026-12-29T17:00:00.000-03:00');
    expect(confirmOutput!.appointment.localDateTime).toContain('29/12 às 17:00');

    const cancelled = await service.processInboundMessage({
      clinicId: 'clinic-1',
      patientPhone: '5511944445555',
      wamid: 'wamid-naive-2',
      kind: 'text',
      text: 'cancela'
    });

    expect(cancelled.state).toBe('QUALIFICACAO');
    expect(h.appointmentRows[0].status).toBe('CANCELADO');
  });

  it('lança ClinicNotFoundError quando phoneNumberId explícito não corresponde a nenhuma clínica', async () => {
    const h = createInMemoryPipelineHarness();
    const emptyClinicDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([])
          })
        })
      })
    } as unknown as SorliviaDb;

    const service = new ConversationPipelineService({
      db: emptyClinicDb,
      calendar: h.calendar,
      llm: { runConversationTurn: vi.fn() } as unknown as OpenAiLlmAdapter,
      stt: h.stt,
      mediaVault: h.mediaVault,
      whatsapp: h.whatsapp
    });

    await expect(
      service.processInboundMessage({
        phoneNumberId: 'unmapped-meta-phone-id',
        patientPhone: '5511911112222',
        kind: 'text',
        text: 'Olá'
      })
    ).rejects.toBeInstanceOf(ClinicNotFoundError);
  });
});
