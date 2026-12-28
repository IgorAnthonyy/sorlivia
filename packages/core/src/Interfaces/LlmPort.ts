import type { ConversationState } from '../Domain/ConversationState.js';

export interface ConversationTurnInput {
  clinicId: string;
  clinicName: string;
  croResponsible: string;
  evaluationServicePriceCents?: number | null;
  timezone: string;
  professionalsSummary: string;
  servicesPricingSummary?: string;
  activePatientAppointmentsSummary?: string;
  patientFullName?: string | null;
  state: ConversationState;
  conversationHistory: Array<{ role: 'patient' | 'assistant'; content: string }>;
  latestPatientMessage: string;
  onToolCall?: (toolName: string, args: Record<string, unknown>) => Promise<string>;
}

export interface ConversationTurnOutput {
  replyText: string;
  suggestedNextState?: ConversationState;
  handoffRequested?: boolean;
  handoffReason?: string;
  guardrailBlocked?: boolean;
}

export interface LlmPort {
  generateReply(params: {
    clinicId: string;
    clinicName: string;
    croResponsible: string;
    evaluationPriceCents: number;
    state: ConversationState;
    conversationHistory: Array<{ role: 'patient' | 'assistant'; content: string }>;
    latestPatientMessage: string;
  }): Promise<{
    replyText: string;
    suggestedNextState?: ConversationState;
    requestedTool?: string;
  }>;

  runConversationTurn(input: ConversationTurnInput): Promise<ConversationTurnOutput>;
}
