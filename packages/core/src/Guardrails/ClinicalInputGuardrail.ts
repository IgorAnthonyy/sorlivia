import type { GuardrailResultDto } from '../Dtos/GuardrailResultDto.js';
import type { IncomingMessageDto } from '../Dtos/IncomingMessageDto.js';

const URGENCY_P0_PATTERNS: RegExp[] = [
  /\b(?:muit(?:a|[ií]ssima)\s+dor|morrendo\s+de\s+dor)\b/i,
  /\bn[aã]o\s+aguento(?:\s+mais)?(?:\s+de)?\s+dor\b/i,
  /\bn[aã]o\s+consigo\s+dormir\s+(?:de|com)\s+dor\b/i,
  /\bdor\s+(?:(?:de\s+dente|na\s+gengiva|no\s+siso|no\s+rosto|na\s+boca)\s+)?(?:muito\s+)?(?:forte|intensa|insuport[aá]vel|aguda|latejante|horr[ií]vel|terr[ií]vel|absurda|extrema|demais|que\s+n[aã]o\s+passa)\b/i,
  /\b(?:doendo|d[oó]i)\s+(?:muito|demais|horrores|bastante)\b/i,
  /\blatejando\b/i,
  /\b(?:urg[eê]ncia|emerg[eê]ncia|urgente|pronto[- ]?atendimento)\b/i,
  /\bsangra(?:ndo|mento)\s+(?:muito|bastante|sem\s+parar)?/i,
  /\bhemorragia\b/i,
  /\bincha[cç]o\b/i,
  /\b(?:rosto|bochecha|gengiva|boca|mand[ií]bula)\s+inchad[ao]\b/i,
  /\b(?:abscesso|pus)\b/i,
  /\b(?:quebrei|quebrou|bati)\s+o\s+dente\b/i,
  /\bdente\s+(?:quebrado|caiu|arrancado)\b/i,
  /\bfebre\b.*\b(?:dente|gengiva|cirurgia|extra[cç][aã]o|implante)\b/i,
  /\bp[oó]s[- ]?operat[oó]rio\b.*\b(?:dor|sangr|incha|febre)\b/i
];

const OPT_OUT_PATTERNS: RegExp[] = [
  /^\s*(?:parar|pare|sair|cancelar\s+mensagens|n[aã]o\s+quero\s+mais\s+receber)\s*$/i,
  /\bpare\s+de\s+(?:me\s+)?enviar\s+mensagens\b/i,
  /\bdescadastr(?:ar|o)\b/i
];

const HUMAN_REQUEST_P1_PATTERNS: RegExp[] = [
  /\bfalar\s+com\s+(?:(?:um|uma|a|o)\s+)?(?:humano|atendente|recep[cç][aã]o|pessoa|algu[eé]m|secret[aá]ria)\b/i,
  /\batendimento\s+humano\b/i,
  /\b(?:passa|transfere|encaminha)\s+para\s+(?:(?:a|um|uma)\s+)?(?:recep[cç][aã]o|atendente|equipe)\b/i
];

export class ClinicalInputGuardrail {
  public evaluateIncomingMessage(message: IncomingMessageDto): GuardrailResultDto {
    if (message.kind === 'image' || message.kind === 'document') {
      return {
        allowed: false,
        violation: 'CLINICAL_MEDIA_P1',
        handoffPriority: 'P1',
        reason:
          'Mídia clínica/exame recebida: salvar no cofre criptografado e encaminhar à recepção sem enviar à IA.'
      };
    }

    const text = (message.text ?? '').trim();
    if (!text) {
      return { allowed: true };
    }

    for (const pattern of OPT_OUT_PATTERNS) {
      if (pattern.test(text)) {
        return {
          allowed: false,
          violation: 'PATIENT_OPT_OUT',
          reason: 'Paciente solicitou descadastro (OPT_OUT).'
        };
      }
    }

    for (const pattern of URGENCY_P0_PATTERNS) {
      if (pattern.test(text)) {
        return {
          allowed: false,
          violation: 'CLINICAL_URGENCY_P0',
          handoffPriority: 'P0',
          reason: 'Urgência clínica detectada: pausa imediata da IA e alerta P0 na recepção.'
        };
      }
    }

    for (const pattern of HUMAN_REQUEST_P1_PATTERNS) {
      if (pattern.test(text)) {
        return {
          allowed: false,
          violation: 'CFO_DIAGNOSIS_OR_PRESCRIPTION',
          handoffPriority: 'P1',
          reason: 'Paciente solicitou atendimento humano direto.'
        };
      }
    }

    return { allowed: true };
  }
}
