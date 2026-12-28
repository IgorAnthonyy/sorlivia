import { pgEnum } from 'drizzle-orm/pg-core';

export const conversationStateEnum = pgEnum('conversation_state', [
  'NOVA_CONVERSA',
  'QUALIFICACAO',
  'APRESENTACAO_AVALIACAO',
  'SELECAO_HORARIO',
  'CONFIRMACAO_DADOS',
  'AGENDADO',
  'LEMBRETE_PENDENTE',
  'REAGENDAMENTO',
  'TRANSBORDO_HUMANO',
  'EM_ATENDIMENTO_HUMANO',
  'ENCERRADO_INATIVIDADE',
  'FORA_DE_ESCOPO',
  'OPT_OUT'
]);

export const handoffPriorityEnum = pgEnum('handoff_priority', ['P0', 'P1', 'P2']);

export const messageDirectionEnum = pgEnum('message_direction', ['INBOUND', 'OUTBOUND']);

export const messageAuthorEnum = pgEnum('message_author', ['PATIENT', 'AI', 'HUMAN', 'SYSTEM']);

export const messageTypeEnum = pgEnum('message_type', [
  'TEXT',
  'AUDIO',
  'IMAGE',
  'DOCUMENT',
  'TEMPLATE'
]);

export const appointmentStatusEnum = pgEnum('appointment_status', [
  'HOLD',
  'CONFIRMADO',
  'CANCELADO',
  'NO_SHOW'
]);
