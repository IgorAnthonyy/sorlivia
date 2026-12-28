import type { GuardrailViolation } from '../Domain/GuardrailViolation.js';
import type { HandoffPriority } from '../Domain/HandoffPriority.js';

export interface GuardrailResultDto {
  allowed: boolean;
  violation?: GuardrailViolation;
  handoffPriority?: HandoffPriority;
  reason?: string;
}
