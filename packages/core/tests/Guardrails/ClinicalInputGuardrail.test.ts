import { describe, expect, it } from 'vitest';
import { ClinicalInputGuardrail } from '../../src/Guardrails/ClinicalInputGuardrail.js';

describe('ClinicalInputGuardrail', () => {
  const guardrail = new ClinicalInputGuardrail();

  it('detecta urgência clínica P0 em dor forte / rosto inchado', () => {
    const result = guardrail.evaluateIncomingMessage({
      clinicId: 'clinic-1',
      conversationId: 'conv-1',
      wamid: 'wamid-1',
      kind: 'text',
      text: 'Estou com uma dor muito forte e o rosto inchado desde ontem',
      receivedAtIso: '2026-12-25T22:00:00.000Z',
      aiPaused: false
    });

    expect(result.allowed).toBe(false);
    expect(result.violation).toBe('CLINICAL_URGENCY_P0');
    expect(result.handoffPriority).toBe('P0');
  });

  it('encaminha foto bucal ou exame para P1 sem liberar para IA', () => {
    const result = guardrail.evaluateIncomingMessage({
      clinicId: 'clinic-1',
      conversationId: 'conv-1',
      wamid: 'wamid-2',
      kind: 'image',
      mediaKey: 'clinical/clinic-1/img-1.jpg',
      receivedAtIso: '2026-12-25T22:01:00.000Z',
      aiPaused: false
    });

    expect(result.allowed).toBe(false);
    expect(result.violation).toBe('CLINICAL_MEDIA_P1');
    expect(result.handoffPriority).toBe('P1');
  });

  it('identifica pedido explícito de OPT_OUT', () => {
    const result = guardrail.evaluateIncomingMessage({
      clinicId: 'clinic-1',
      conversationId: 'conv-1',
      wamid: 'wamid-3',
      kind: 'text',
      text: 'PARAR',
      receivedAtIso: '2026-12-25T22:02:00.000Z',
      aiPaused: false
    });

    expect(result.allowed).toBe(false);
    expect(result.violation).toBe('PATIENT_OPT_OUT');
  });

  it.each([
    'Eu estou com muita dor de dente, eu preciso com urgência. Um dentista tem como?',
    'estou com muita dor',
    'meu dente está doendo muito',
    'é uma emergência',
    'gengiva inchada com pus'
  ])('detecta urgência clínica P0 na expressão natural: "%s"', (text) => {
    const result = guardrail.evaluateIncomingMessage({
      clinicId: 'clinic-1',
      conversationId: 'conv-1',
      wamid: 'wamid-p0',
      kind: 'text',
      text,
      receivedAtIso: '2026-12-28T20:50:00.000Z',
      aiPaused: false
    });

    expect(result.allowed).toBe(false);
    expect(result.violation).toBe('CLINICAL_URGENCY_P0');
    expect(result.handoffPriority).toBe('P0');
  });

  it('detecta pedido de atendimento humano (P1)', () => {
    const result = guardrail.evaluateIncomingMessage({
      clinicId: 'clinic-1',
      conversationId: 'conv-1',
      wamid: 'wamid-p1',
      kind: 'text',
      text: 'quero atendimento humano',
      receivedAtIso: '2026-12-28T20:51:00.000Z',
      aiPaused: false
    });

    expect(result.allowed).toBe(false);
    expect(result.handoffPriority).toBe('P1');
  });

  it.each([
    'Quero agendar um clareamento dental',
    'Quero marcar uma avaliação geral',
    'Sinto uma leve sensibilidade com gelado, queria agendar uma avaliação'
  ])('não gera falso positivo em mensagem rotineira: "%s"', (text) => {
    const result = guardrail.evaluateIncomingMessage({
      clinicId: 'clinic-1',
      conversationId: 'conv-1',
      wamid: 'wamid-ok',
      kind: 'text',
      text,
      receivedAtIso: '2026-12-28T20:52:00.000Z',
      aiPaused: false
    });

    expect(result.allowed).toBe(true);
    expect(result.handoffPriority).toBeUndefined();
  });
});
