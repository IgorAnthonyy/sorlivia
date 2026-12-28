import type {
  AppUserAdminRecord,
  CreateAppUserInput,
  UpdateAppUserInput
} from '../Dtos/AppUserAdminDto.js';
import type {
  AvailabilityRuleRecord,
  CreateAvailabilityRuleInput
} from '../Dtos/AvailabilityRuleDto.js';
import type {
  ClinicAdminRecord,
  CreateClinicInput,
  UpdateClinicInput
} from '../Dtos/ClinicAdminDto.js';
import type {
  CreateClinicServiceInput,
  ClinicServiceRecord,
  UpdateClinicServiceInput
} from '../Dtos/ClinicServiceDto.js';
import type { PaginatedResult, PaginationQueryParams } from '../Dtos/PaginationMetaDto.js';
import type {
  CreateProfessionalInput,
  ProfessionalAdminRecord,
  UpdateProfessionalInput
} from '../Dtos/ProfessionalAdminDto.js';
import type {
  CreateScheduleBlockInput,
  ScheduleBlockRecord
} from '../Dtos/ScheduleBlockDto.js';

export interface AdminManagementService {
  listClinics(
    filterClinicId?: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ClinicAdminRecord>>;
  createClinic(input: CreateClinicInput): Promise<ClinicAdminRecord>;
  updateClinic(id: string, input: UpdateClinicInput): Promise<ClinicAdminRecord>;
  deleteClinic(id: string): Promise<{ deleted: boolean; message: string }>;

  listProfessionals(
    clinicId: string,
    publicBaseUrl: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ProfessionalAdminRecord>>;
  createProfessional(
    clinicId: string,
    input: CreateProfessionalInput,
    publicBaseUrl: string
  ): Promise<ProfessionalAdminRecord>;
  updateProfessional(
    id: string,
    input: UpdateProfessionalInput,
    publicBaseUrl: string
  ): Promise<ProfessionalAdminRecord>;
  deleteProfessional(
    id: string
  ): Promise<{ deleted: boolean; deactivated: boolean; message: string }>;
  rotateProfessionalIcsToken(
    id: string,
    publicBaseUrl: string
  ): Promise<{ id: string; calendarToken: string; icsUrl: string }>;

  listAvailabilityRules(
    professionalId: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<AvailabilityRuleRecord>>;
  createAvailabilityRule(
    professionalId: string,
    input: CreateAvailabilityRuleInput
  ): Promise<AvailabilityRuleRecord>;
  deleteAvailabilityRule(ruleId: string): Promise<{ deleted: boolean }>;

  listScheduleBlocks(
    clinicId: string,
    professionalId?: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ScheduleBlockRecord>>;
  createScheduleBlock(
    clinicId: string,
    input: CreateScheduleBlockInput
  ): Promise<ScheduleBlockRecord[]>;
  deleteScheduleBlock(blockId: string): Promise<{ deleted: boolean }>;

  listServices(
    clinicId: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ClinicServiceRecord>>;
  createService(clinicId: string, input: CreateClinicServiceInput): Promise<ClinicServiceRecord>;
  updateService(id: string, input: UpdateClinicServiceInput): Promise<ClinicServiceRecord>;
  deleteService(id: string): Promise<{ deleted: boolean; message: string }>;

  listUsers(pagination?: PaginationQueryParams): Promise<PaginatedResult<AppUserAdminRecord>>;
  createUser(input: CreateAppUserInput): Promise<AppUserAdminRecord>;
  updateUser(id: string, input: UpdateAppUserInput): Promise<AppUserAdminRecord>;
  deleteUser(id: string, actorUserId: string): Promise<{ deleted: boolean; message: string }>;

  getProfessionalClinicId(id: string): Promise<string | null>;
  getAvailabilityRuleClinicId(id: string): Promise<string | null>;
  getScheduleBlockClinicId(id: string): Promise<string | null>;
  getServiceClinicId(id: string): Promise<string | null>;
}
