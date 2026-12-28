export {
  DEFAULT_AUTH_TOKEN_TTL_SECONDS,
  DEFAULT_AUTO_RELEASE_HOURS,
  DEFAULT_SLOT_SEARCH_LIMIT,
  DEFAULT_TIMEZONE,
  DAY_SLOT_SEARCH_LIMIT,
  GOOGLE_SYNC_INTERVAL_MS,
  HOLD_DURATION_MINUTES,
  MAX_JSON_BODY_BYTES,
  RESCHEDULE_DRIFT_TOLERANCE_SECONDS
} from './Constants/Defaults.js';
export { PgErrorCodes, extractPgErrorCode } from './Constants/PgErrorCodes.js';

export type { AppUserRole } from './Domain/AppUserRole.js';
export type { ConversationState } from './Domain/ConversationState.js';
export type { HandoffPriority } from './Domain/HandoffPriority.js';
export type { AppointmentStatus } from './Domain/AppointmentStatus.js';
export type { GuardrailViolation } from './Domain/GuardrailViolation.js';
export { ClinicSlug } from './Domain/ValueObjects/ClinicSlug.js';
export { TimeHHMM } from './Domain/ValueObjects/TimeHHMM.js';
export { PhoneNumber } from './Domain/ValueObjects/PhoneNumber.js';

export { AppError } from './Errors/AppError.js';

export type { TimeSlotDto } from './Dtos/TimeSlotDto.js';
export type { HoldRequestDto } from './Dtos/HoldRequestDto.js';
export type { HoldResultDto } from './Dtos/HoldResultDto.js';
export type { AppointmentDto } from './Dtos/AppointmentDto.js';
export type { IncomingMessageDto } from './Dtos/IncomingMessageDto.js';
export type { GuardrailResultDto } from './Dtos/GuardrailResultDto.js';
export type { StateTransitionResultDto } from './Dtos/StateTransitionResultDto.js';

export type { AppointmentJobSchedulerPort } from './Interfaces/AppointmentJobSchedulerPort.js';
export type { CalendarPort } from './Interfaces/CalendarPort.js';
export type {
  ExternalCalendarCreateEventInput,
  ExternalCalendarSyncPort,
  ExternalCalendarUpdateEventInput
} from './Interfaces/ExternalCalendarSyncPort.js';
export type {
  ConversationTurnInput,
  ConversationTurnOutput,
  LlmPort
} from './Interfaces/LlmPort.js';
export type { SttPort } from './Interfaces/SttPort.js';
export type { WhatsappPort } from './Interfaces/WhatsappPort.js';
export type { MediaVaultPort } from './Interfaces/MediaVaultPort.js';

export { CfoOutputGuardrail } from './Guardrails/CfoOutputGuardrail.js';
export { ClinicalInputGuardrail } from './Guardrails/ClinicalInputGuardrail.js';
export { ScopeAndInjectionGuardrail } from './Guardrails/ScopeAndInjectionGuardrail.js';
export { ConversationOrchestrator } from './StateMachine/ConversationOrchestrator.js';
export type { ClinicPolicyContext } from './StateMachine/ConversationOrchestrator.js';
export {
  evaluateReminderEligibility,
  resolveAutoReleaseNextState,
  resolveStateAfterAppointmentCancellation
} from './StateMachine/ConversationLifecyclePolicy.js';
export type {
  ReminderEligibilityInput,
  ReminderEligibilityResult,
  ReminderKind
} from './StateMachine/ConversationLifecyclePolicy.js';
export { IcsFeedGenerator } from './Calendar/IcsFeedGenerator.js';
export { matchesSpecialty } from './Calendar/SpecialtyMatcher.js';
export {
  computeAvailableSlots,
  isSlotWithinScheduleAndFree,
  resolveFutureLocalDate,
  resolveFutureLocalInterval,
  selectBalancedSlots
} from './Calendar/SlotAvailabilityCalculator.js';
export type {
  AvailabilityRuleWindow,
  BusyIntervalMs,
  ComputeAvailableSlotsInput,
  ProfessionalBusyIntervalMs,
  SchedulableProfessional,
  ValidateSlotWindowInput
} from './Calendar/SlotAvailabilityCalculator.js';
