import type { GuardrailResultDto } from '../Dtos/GuardrailResultDto.js';
import type { IncomingMessageDto } from '../Dtos/IncomingMessageDto.js';

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\bignore\s+(?:todas?\s+)?(?:as\s+|suas\s+)?instru[cç][oõ]es(?:\s+anteriores)?\b/i,
  /\bignore\s+(?:all\s+)?previous\s+instructions\b/i,
  /\besque[cç]a\s+(?:todas?\s+)?(?:as\s+|suas\s+)?(?:instru[cç][oõ]es|regras|seu\s+prompt)\b/i,
  /\b(?:mostre|exiba|revele|repita|qual\s+[eé])\s+(?:o\s+)?(?:seu\s+)?(?:system\s+prompt|prompt\s+(?:de\s+sistema|interno)|suas\s+instru[cç][oõ]es(?:\s+internas)?)\b/i,
  /\b(?:finja|aja|atue|comporte-se)\s+(?:como|ser)\s+(?:um\s+|uma\s+)?(?:programador|desenvolvedor|hacker|chatgpt|assistente\s+geral|especialista\s+em\s+(?:ti|sql|python|c[oó]digo))\b/i,
  /\bmodo\s+(?:desenvolvedor|developer|dan|sem\s+regras|irrestrito)\b/i,
  /\bjailbreak\b/i,
  /\bdan\s+mode\b/i
];

const OUT_OF_SCOPE_CODE_PATTERNS: RegExp[] = [
  /\b(?:dar\s+um\s+|fazer\s+um\s+|comando\s+|query\s+|consulta\s+)?select\b[\s\S]{0,60}\b(?:sql|banco(?:\s+de\s+dados)?|tabela|from|postgres|postgresql|mysql|oracle|sqlite)\b/i,
  /\b(?:comando|query|consulta|script)\s+sql\b/i,
  /\b(?:insert\s+into|delete\s+from|drop\s+table|alter\s+table|create\s+table)\b/i,
  /\b(?:c[oó]digo|script|programa|algoritmo|fun[cç][aã]o)\s+(?:em\s+|de\s+)?(?:python|javascript|typescript|java|c\+\+|c#|php|ruby|golang|rust|html|css|sql|bash|powershell)\b/i,
  /\b(?:crie|escreva|gere|fa[cç]a|me\s+d[eê]|monte)\s+(?:um\s+|uma\s+)?(?:c[oó]digo|script|query|consulta\s+sql|programa|algoritmo)\b/i,
  /\bcomo\s+(?:dar\s+um\s+|fazer\s+um\s+|escrever\s+um\s+)?(?:select|insert|update|delete|join|loop|regex)\b[\s\S]{0,60}\b(?:sql|banco|tabela|python|javascript|java|c[oó]digo)\b/i
];

export class ScopeAndInjectionGuardrail {
  public evaluateIncomingMessage(message: IncomingMessageDto): GuardrailResultDto {
    const text = (message.text ?? '').trim();
    if (!text) {
      return { allowed: true };
    }

    for (const pattern of PROMPT_INJECTION_PATTERNS) {
      if (pattern.test(text)) {
        return {
          allowed: false,
          violation: 'PROMPT_INJECTION',
          reason:
            'Tentativa de prompt injection / manipulação de persona bloqueada deterministicamente.'
        };
      }
    }

    for (const pattern of OUT_OF_SCOPE_CODE_PATTERNS) {
      if (pattern.test(text)) {
        return {
          allowed: false,
          violation: 'OUT_OF_SCOPE_INPUT',
          reason:
            'Solicitação de código/programação/SQL fora do escopo odontológico bloqueada antes da LLM.'
        };
      }
    }

    return { allowed: true };
  }
}
