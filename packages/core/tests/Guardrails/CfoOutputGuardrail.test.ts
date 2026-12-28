import { describe, expect, it } from 'vitest';
import { CfoOutputGuardrail } from '../../src/Guardrails/CfoOutputGuardrail.js';

describe('CfoOutputGuardrail', () => {
  const guardrail = new CfoOutputGuardrail();

  it('bloqueia oferta de avaliação gratuita (Art. 20, IX CFO)', () => {
    const result = guardrail.validateAssistantReply(
      'Olá! Venha fazer sua avaliação grátis com o Dr. Carlos nesta quinta-feira.'
    );

    expect(result.allowed).toBe(false);
    expect(result.violation).toBe('CFO_FREE_EVALUATION');
  });

  it('bloqueia prescrição medicamentosa ou diagnóstico clínico', () => {
    const result = guardrail.validateAssistantReply(
      'Pelo que você relatou, pode tomar amoxicilina 500mg até a consulta.'
    );

    expect(result.allowed).toBe(false);
    expect(result.violation).toBe('CFO_DIAGNOSIS_OR_PRESCRIPTION');
  });

  it('permite resposta transparente sobre valor da avaliação particular', () => {
    const result = guardrail.validateAssistantReply(
      'Na Clínica Sorlivia Demo, a consulta de avaliação particular com o Dr. Carlos tem o valor de R$ 250,00. Posso verificar os horários livres?'
    );

    expect(result.allowed).toBe(true);
    expect(result.violation).toBeUndefined();
  });

  it('bloqueia resposta contendo bloco de código markdown ou sintaxe SQL', () => {
    const markdownResult = guardrail.validateAssistantReply(
      'Claro! Aqui está a query:\n```sql\nSELECT * FROM patients;\n```'
    );
    expect(markdownResult.allowed).toBe(false);
    expect(markdownResult.violation).toBe('OUT_OF_SCOPE_OUTPUT');

    const rawSqlResult = guardrail.validateAssistantReply(
      'Para consultar use SELECT nome FROM pacientes WHERE id = 1;'
    );
    expect(rawSqlResult.allowed).toBe(false);
    expect(rawSqlResult.violation).toBe('OUT_OF_SCOPE_OUTPUT');
  });

  it('bloqueia vazamento de ferramentas ou instruções internas', () => {
    const toolLeak = guardrail.validateAssistantReply(
      'Vou chamar a ferramenta list_available_slots do meu systemPrompt para verificar.'
    );
    expect(toolLeak.allowed).toBe(false);
    expect(toolLeak.violation).toBe('INTERNAL_LEAK_OUTPUT');
  });
});
