import type { ConversationState } from '../Domain/ConversationState.js';
import type { HandoffPriority } from '../Domain/HandoffPriority.js';

export interface StateTransitionResultDto {
  previousState: ConversationState;
  nextState: ConversationState;
  aiPaused: boolean;
  shouldCallLlm: boolean;
  handoffPriority?: HandoffPriority;
  handoffReason?: string;
  systemReply?: string;
  guardrailBlocked?: boolean;
}
