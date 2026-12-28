import type {
  AvailabilityRuleRecord,
  CreateAvailabilityRuleInput
} from '../../Dtos/AvailabilityRuleDto.js';
import type { PaginatedResult, PaginationQueryParams } from '../../Dtos/PaginationMetaDto.js';

export interface AvailabilityRuleAdminService {
  listAvailabilityRules(
    professionalId: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<AvailabilityRuleRecord>>;
  createAvailabilityRule(
    professionalId: string,
    input: CreateAvailabilityRuleInput
  ): Promise<AvailabilityRuleRecord>;
  deleteAvailabilityRule(ruleId: string): Promise<{ deleted: boolean }>;
  getAvailabilityRuleClinicId(id: string): Promise<string | null>;
}
