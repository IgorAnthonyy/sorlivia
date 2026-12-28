import type { ConversationState } from '../Domain/ConversationState.js';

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
}
