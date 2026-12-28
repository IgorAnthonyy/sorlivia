import type { AppointmentStatus } from '../Domain/AppointmentStatus.js';
import type { ConversationState } from '../Domain/ConversationState.js';

const HANDOFF_STATES: ReadonlySet<ConversationState> = new Set([
  'TRANSBORDO_HUMANO',
  'EM_ATENDIMENTO_HUMANO'
]);

export type ReminderKind = 'REMINDER_24H' | 'REMINDER_2H' | 'NO_CONFIRMATION_ALERT_1H';

export interface ReminderEligibilityInput {
  kind: ReminderKind;
  appointmentStatus?: AppointmentStatus | null;
  reminder24hSentAt?: Date | null;
  reminder2hSentAt?: Date | null;
  patientOptOut?: boolean;
  clinicPresent: boolean;
  patientPresent: boolean;
}

export interface ReminderEligibilityResult {
  eligible: boolean;
  reason?: string;
}

export function resolveStateAfterAppointmentCancellation(
  remainingConfirmedAppointmentsCount: number
): ConversationState {
  return remainingConfirmedAppointmentsCount > 0 ? 'AGENDADO' : 'QUALIFICACAO';
}

export function resolveAutoReleaseNextState(currentState: ConversationState): ConversationState {
  return HANDOFF_STATES.has(currentState) ? 'ENCERRADO_INATIVIDADE' : currentState;
}

export function evaluateReminderEligibility(
  input: ReminderEligibilityInput
): ReminderEligibilityResult {
  if (input.kind !== 'REMINDER_24H' && input.kind !== 'REMINDER_2H') {
    return { eligible: false, reason: 'unsupported_kind' };
  }

  if (input.appointmentStatus !== 'CONFIRMADO') {
    return { eligible: false, reason: 'not_confirmed' };
  }

  if (input.kind === 'REMINDER_24H' && input.reminder24hSentAt) {
    return { eligible: false, reason: 'already_sent' };
  }

  if (input.kind === 'REMINDER_2H' && input.reminder2hSentAt) {
    return { eligible: false, reason: 'already_sent' };
  }

  if (!input.clinicPresent || !input.patientPresent || input.patientOptOut) {
    return { eligible: false, reason: 'opt_out_or_missing' };
  }

  return { eligible: true };
}
