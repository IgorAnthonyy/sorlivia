import type { GuardrailResultDto } from '../Dtos/GuardrailResultDto.js';

const FREE_EVALUATION_PATTERNS: RegExp[] = [
  /\bavalia[cç][aã]o\s+(?:[eé]\s+)?gr[aá]t(?:is|uita)\b/i,
  /\bconsulta\s+(?:[eé]\s+)?gr[aá]t(?:is|uita)\b/i,
  /\bsem\s+custo\s+para\s+avaliar\b/i,
  /\bor[cç]amento\s+gr[aá]t(?:is|uito)\b/i,
  /\bavalia[cç][aã]o\s+cortesia\b/i
];

const DIAGNOSIS_OR_PRESCRIPTION_PATTERNS: RegExp[] = [
  /\bvoc[eê]\s+est[aá]\s+com\s+(?:infec[cç][aã]o|abscesso|c[aá]rie|periodontite|gengivite|pulpite)\b/i,
  /\bpode\s+tomar\s+(?:amoxicilina|ibuprofeno|dipirona|nimesulida|paracetamol|antibi[oó]tico|anti-inflamat[oó]rio)\b/i,
  /\btome\s+\d+\s*(?:mg|ml|comprimido)/i,
  /\bpela\s+foto\s+parece\s+ser\b/i
];

const OUT_OF_SCOPE_CODE_OUTPUT_PATTERNS: RegExp[] = [
  /```/,
  /\bSELECT\b[\s\S]{1,120}\bFROM\b/i,
  /\bINSERT\s+INTO\b/i,
  /\bUPDATE\b[\s\S]{1,80}\bSET\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bDROP\s+TABLE\b/i,
  /\bCREATE\s+TABLE\b/i,
  /\bfunction\s+[a-zA-Z_$][\w$]*\s*\(/,
  /\bconsole\.log\s*\(/,
  /\bimport\s+[\w*{}\s,]+\s+from\s+['"]/,
  /\bdef\s+[a-zA-Z_]\w*\s*\(/
];

const INTERNAL_LEAK_PATTERNS: RegExp[] = [
  /\b(?:list_available_slots|create_hold|confirm_hold|cancel_appointment|request_human_handoff|systemPrompt|CfoOutputGuardrail|ClinicalInputGuardrail|ScopeAndInjectionGuardrail)\b/i
];

export class CfoOutputGuardrail {
  public validateAssistantReply(replyText: string): GuardrailResultDto {
    const normalized = replyText.trim();

    for (const pattern of FREE_EVALUATION_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          allowed: false,
          violation: 'CFO_FREE_EVALUATION',
          reason:
            'Violação CFO (Art. 20, IX): resposta não pode oferecer avaliação ou consulta gratuita.'
        };
      }
    }

    for (const pattern of DIAGNOSIS_OR_PRESCRIPTION_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          allowed: false,
          violation: 'CFO_DIAGNOSIS_OR_PRESCRIPTION',
          reason:
            'Violação CFO: IA não pode emitir diagnóstico clínico ou prescrever medicamentos.'
        };
      }
    }

    for (const pattern of INTERNAL_LEAK_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          allowed: false,
          violation: 'INTERNAL_LEAK_OUTPUT',
          reason: 'Vazamento de ferramenta ou instrução interna detectado na resposta da LLM.'
        };
      }
    }

    for (const pattern of OUT_OF_SCOPE_CODE_OUTPUT_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          allowed: false,
          violation: 'OUT_OF_SCOPE_OUTPUT',
          reason: 'Resposta fora do escopo odontológico contendo código markdown ou sintaxe SQL/programação.'
        };
      }
    }

    return { allowed: true };
  }
}
