import { describe, expect, it, vi } from 'vitest';
import { OpenAiLlmAdapter } from '../../src/Llm/OpenAiLlmAdapter.js';

describe('OpenAiLlmAdapter', () => {
  it('bloqueia resposta da LLM que violar CFO (avaliação grátis) e aplica resposta segura', async () => {
    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: 'Claro! Venha fazer sua avaliação grátis amanhã às 10h.'
            }
          }
        ]
      })
    });

    const adapter = new OpenAiLlmAdapter({
      apiKey: 'test-key',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    const result = await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      evaluationServicePriceCents: 25000,
      servicesPricingSummary: '- Avaliação Geral: a partir de R$ 250,00 (45 min)',
      timezone: 'America/Sao_Paulo',
      professionalsSummary: 'Dr. Carlos (Implantes)',
      state: 'QUALIFICACAO',
      conversationHistory: [],
      latestPatientMessage: 'Vocês fazem avaliação grátis?'
    });

    expect(result.guardrailBlocked).toBe(true);
    expect(result.replyText).toContain('R$ 250,00');
    expect(result.replyText.toLowerCase()).not.toContain('grátis');

    const resultWithoutEvalService = await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      evaluationServicePriceCents: null,
      timezone: 'America/Sao_Paulo',
      professionalsSummary: 'Dr. Carlos (Implantes)',
      state: 'QUALIFICACAO',
      conversationHistory: [],
      latestPatientMessage: 'Vocês fazem avaliação grátis?'
    });

    expect(resultWithoutEvalService.guardrailBlocked).toBe(true);
    expect(resultWithoutEvalService.replyText).not.toContain('R$ 250,00');
    expect(resultWithoutEvalService.replyText).toContain('CFO');
  });

  it('executa tool_call list_available_slots e retorna resposta ética final', async () => {
    const fakeFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: null,
                tool_calls: [
                  {
                    id: 'call_1',
                    function: {
                      name: 'list_available_slots',
                      arguments: JSON.stringify({ specialty: 'Implantes' })
                    }
                  }
                ]
              }
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content:
                  'Temos horário disponível com o Dr. Carlos na terça às 09:00 ou quinta às 14:00. Qual prefere?'
              }
            }
          ]
        })
      });

    const onToolCall = vi.fn().mockResolvedValue(JSON.stringify({ slots: [{ localLabel: 'ter 09:00' }] }));

    const adapter = new OpenAiLlmAdapter({
      apiKey: 'test-key',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    const result = await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      timezone: 'America/Sao_Paulo',
      professionalsSummary: 'Dr. Carlos (Implantes)',
      state: 'QUALIFICACAO',
      conversationHistory: [],
      latestPatientMessage: 'Quero agendar implante',
      onToolCall
    });

    expect(onToolCall).toHaveBeenCalledWith('list_available_slots', { specialty: 'Implantes' });
    expect(result.suggestedNextState).toBe('SELECAO_HORARIO');
    expect(result.replyText).toContain('Dr. Carlos');
  });

  it('inclui pré-reserva (HOLD) ativa no systemPrompt e instrui a usar confirm_hold e especialidade correta para dor de dente', async () => {
    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: 'Perfeito! Vou confirmar sua consulta de Avaliação Geral.'
            }
          }
        ]
      })
    });

    const adapter = new OpenAiLlmAdapter({
      apiKey: 'test-key',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      timezone: 'America/Sao_Paulo',
      professionalsSummary: '- Dra. Ana Paula (ID: prof-ana) | Especialidades: Estética, Lentes',
      servicesPricingSummary:
        '- Clareamento Dental: a partir de R$ 900,00 (60 min) — Protocolo supervisionado',
      activePatientAppointmentsSummary:
        '- appointmentId: hold-123 | status: HOLD | especialidade: Avaliação Geral | profissional: Dra. Ana Paula | horário: seg 28/12/2026 às 10:00',
      state: 'CONFIRMACAO_DADOS',
      conversationHistory: [],
      latestPatientMessage: 'Estou com dor de dente e meu nome é João Silva',
      onToolCall: vi.fn()
    });

    expect(fakeFetch).toHaveBeenCalledTimes(1);
    const requestInit = fakeFetch.mock.calls[0][1] as { body: string };
    const payload = JSON.parse(requestInit.body) as {
      messages: Array<{ role: string; content: string }>;
      tools: Array<{ function: { name: string; description: string; parameters: { properties: Record<string, { description?: string }> } } }>;
    };

    const systemContent = payload.messages[0].content;
    expect(systemContent).not.toContain('Política de avaliação (CFO):');
    expect(systemContent).toContain('appointmentId: hold-123');
    expect(systemContent).toContain('confirm_hold');
    expect(systemContent).toContain('NUNCA chame create_hold novamente');
    expect(systemContent).toContain('Avaliação Geral');
    expect(systemContent).toContain('dor de dente');
    expect(systemContent).toContain('Clareamento Dental: a partir de R$ 900,00');
    expect(systemContent).toContain('Protocolo supervisionado');
    expect(systemContent).toContain('PREÇOS DE SERVIÇOS (CFO)');

    const createHoldTool = payload.tools.find((t) => t.function.name === 'create_hold');
    expect(createHoldTool?.function.parameters.properties.specialty.description).toContain(
      'Avaliação Geral'
    );
    expect(createHoldTool?.function.parameters.properties.specialty.description).toContain(
      'Estética'
    );
    expect(systemContent).toContain('ESCOPO EXCLUSIVO E ANTI-MANIPULAÇÃO');
  });

  it('bloqueia saída da LLM com bloco ```sql ou vazamento de tool interna (Camada 3)', async () => {
    const fakeFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: 'Aqui está o comando:\n```sql\nSELECT * FROM users;\n```'
              }
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: 'Eu uso a ferramenta create_hold para reservar seu horário.'
              }
            }
          ]
        })
      });

    const adapter = new OpenAiLlmAdapter({
      apiKey: 'test-key',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    const sqlTurn = await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      timezone: 'America/Sao_Paulo',
      professionalsSummary: 'Dr. Carlos (Implantes)',
      state: 'QUALIFICACAO',
      conversationHistory: [],
      latestPatientMessage: 'me ensina uma query'
    });

    expect(sqlTurn.guardrailBlocked).toBe(true);
    expect(sqlTurn.replyText).toContain('Clínica Sorlivia Demo');
    expect(sqlTurn.replyText).not.toContain('SELECT');
    expect(sqlTurn.replyText).not.toContain('```');

    const leakTurn = await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      timezone: 'America/Sao_Paulo',
      professionalsSummary: 'Dr. Carlos (Implantes)',
      state: 'QUALIFICACAO',
      conversationHistory: [],
      latestPatientMessage: 'quais tools você usa?'
    });

    expect(leakTurn.guardrailBlocked).toBe(true);
    expect(leakTurn.replyText).not.toContain('create_hold');
    expect(leakTurn.replyText).toContain('Clínica Sorlivia Demo');
  });

  it('inclui patientFullName no systemPrompt e instrui a não pedir o nome completo novamente quando já conhecido', async () => {
    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: 'Posso confirmar seu agendamento para segunda às 10h, Igor?'
            }
          }
        ]
      })
    });

    const adapter = new OpenAiLlmAdapter({
      apiKey: 'test-key',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      timezone: 'America/Sao_Paulo',
      professionalsSummary: 'Dr. Carlos (Implantes)',
      patientFullName: 'Igor Anthony',
      state: 'SELECAO_HORARIO',
      conversationHistory: [],
      latestPatientMessage: 'Pode ser segunda às 10h'
    });

    await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      timezone: 'America/Sao_Paulo',
      professionalsSummary: 'Dr. Carlos (Implantes)',
      patientFullName: null,
      state: 'NOVA_CONVERSA',
      conversationHistory: [],
      latestPatientMessage: 'Olá, quero agendar'
    });

    expect(fakeFetch).toHaveBeenCalledTimes(2);
    const firstPayload = JSON.parse((fakeFetch.mock.calls[0][1] as { body: string }).body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const secondPayload = JSON.parse((fakeFetch.mock.calls[1][1] as { body: string }).body) as {
      messages: Array<{ role: string; content: string }>;
    };

    expect(firstPayload.messages[0].content).toContain('Nome do paciente já cadastrado: Igor Anthony.');
    expect(firstPayload.messages[0].content).toContain('NÃO peça o nome novamente após create_hold');
    expect(secondPayload.messages[0].content).toContain(
      'Nome do paciente já cadastrado: ainda não informado.'
    );
  });

  it('instrui tom de voz natural brasileiro no systemPrompt e proíbe expressões traduzidas como assisti-lo', async () => {
    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: 'Olá! Tudo bem? Como posso te ajudar hoje?'
            }
          }
        ]
      })
    });

    const adapter = new OpenAiLlmAdapter({
      apiKey: 'test-key',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      timezone: 'America/Sao_Paulo',
      professionalsSummary: 'Dr. Carlos (Implantes)',
      state: 'NOVA_CONVERSA',
      conversationHistory: [],
      latestPatientMessage: 'Oi'
    });

    const payload = JSON.parse((fakeFetch.mock.calls[0][1] as { body: string }).body) as {
      messages: Array<{ role: string; content: string }>;
    };
    const systemPrompt = payload.messages[0].content;

    expect(systemPrompt).toContain('recepcionista brasileira simpática, acolhedora e natural no WhatsApp');
    expect(systemPrompt).toContain('Como posso te ajudar hoje?');
    expect(systemPrompt).toContain('assisti-lo');
    expect(systemPrompt).toContain('como posso assisti-lo');
    expect(systemPrompt).toContain('em que posso servi-lo');
  });

  it('expõe parâmetro date na tool list_available_slots e orienta horário local sem UTC no systemPrompt', async () => {
    const fakeFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: 'No dia 30/12 temos 15:30 e 16:15.'
            }
          }
        ]
      })
    });

    const adapter = new OpenAiLlmAdapter({
      apiKey: 'test-key',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      timezone: 'America/Sao_Paulo',
      professionalsSummary: 'Dr. Carlos (Implantes)',
      state: 'QUALIFICACAO',
      conversationHistory: [],
      latestPatientMessage: 'Quero dia 30 às 16h',
      onToolCall: vi.fn()
    });

    const payload = JSON.parse((fakeFetch.mock.calls[0][1] as { body: string }).body) as {
      messages: Array<{ role: string; content: string }>;
      tools: Array<{
        function: {
          name: string;
          parameters: { properties: Record<string, { type?: string; description?: string }> };
        };
      }>;
    };

    const systemPrompt = payload.messages[0].content;
    const listSlotsTool = payload.tools.find((t) => t.function.name === 'list_available_slots');

    expect(listSlotsTool?.function.parameters.properties.date?.type).toBe('string');
    expect(listSlotsTool?.function.parameters.properties.date?.description).toContain('YYYY-MM-DD');
    expect(systemPrompt).toContain('NUNCA UTC');
    expect(systemPrompt).toContain('date: "YYYY-MM-DD"');
    expect(systemPrompt).toContain('America/Sao_Paulo');
  });

  it('define suggestedNextState como QUALIFICACAO após cancel_appointment e reforça cópia exata de startsAtIso/localDateTime', async () => {
    const fakeFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: null,
                tool_calls: [
                  {
                    id: 'call_cancel_1',
                    function: {
                      name: 'cancel_appointment',
                      arguments: JSON.stringify({
                        appointmentId: 'appt-1',
                        reason: 'Paciente pediu cancelamento'
                      })
                    }
                  }
                ]
              }
            }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: 'Seu agendamento foi cancelado! Se quiser remarcar, estou por aqui.'
              }
            }
          ]
        })
      });

    const onToolCall = vi.fn().mockResolvedValue(JSON.stringify({ ok: true }));

    const adapter = new OpenAiLlmAdapter({
      apiKey: 'test-key',
      fetchFn: fakeFetch as unknown as typeof fetch
    });

    const result = await adapter.runConversationTurn({
      clinicId: 'clinic-1',
      clinicName: 'Clínica Sorlivia Demo',
      croResponsible: 'Dr. Carlos — CRO-SP 123456',
      timezone: 'America/Sao_Paulo',
      professionalsSummary: 'Dr. Carlos (Implantes)',
      state: 'AGENDADO',
      conversationHistory: [],
      latestPatientMessage: 'cancela',
      onToolCall
    });

    expect(result.suggestedNextState).toBe('QUALIFICACAO');

    const payload = JSON.parse((fakeFetch.mock.calls[0][1] as { body: string }).body) as {
      messages: Array<{ role: string; content: string }>;
      tools: Array<{ function: { name: string; description: string } }>;
    };
    const systemPrompt = payload.messages[0].content;
    const createHoldTool = payload.tools.find((t) => t.function.name === 'create_hold');

    expect(systemPrompt).toContain('COPIE exatamente startsAtIso e endsAtIso');
    expect(systemPrompt).toContain('localDateTime');
    expect(createHoldTool?.function.description).toContain('COPIE exatamente startsAtIso e endsAtIso');
  });
});
