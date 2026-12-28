import type { SorliviaDb } from '@sorlivia/db';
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
  ClinicServiceRecord,
  CreateClinicServiceInput,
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
import type { AdminManagementService } from '../Interfaces/AdminManagementService.js';
import { DrizzleAppUserAdminService } from './Admin/DrizzleAppUserAdminService.js';
import { DrizzleAvailabilityRuleAdminService } from './Admin/DrizzleAvailabilityRuleAdminService.js';
import { DrizzleClinicAdminService } from './Admin/DrizzleClinicAdminService.js';
import { DrizzleClinicServiceAdminService } from './Admin/DrizzleClinicServiceAdminService.js';
import { DrizzleProfessionalAdminService } from './Admin/DrizzleProfessionalAdminService.js';
import { DrizzleScheduleBlockAdminService } from './Admin/DrizzleScheduleBlockAdminService.js';

export class DrizzleAdminManagementService implements AdminManagementService {
  private readonly clinics: DrizzleClinicAdminService;
  private readonly professionals: DrizzleProfessionalAdminService;
  private readonly availabilityRules: DrizzleAvailabilityRuleAdminService;
  private readonly scheduleBlocks: DrizzleScheduleBlockAdminService;
  private readonly services: DrizzleClinicServiceAdminService;
  private readonly users: DrizzleAppUserAdminService;

  constructor(db: SorliviaDb) {
    this.clinics = new DrizzleClinicAdminService(db);
    this.professionals = new DrizzleProfessionalAdminService(db);
    this.availabilityRules = new DrizzleAvailabilityRuleAdminService(db);
    this.scheduleBlocks = new DrizzleScheduleBlockAdminService(db);
    this.services = new DrizzleClinicServiceAdminService(db);
    this.users = new DrizzleAppUserAdminService(db);
  }

  public listClinics(
    filterClinicId?: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ClinicAdminRecord>> {
    return this.clinics.listClinics(filterClinicId, pagination);
  }

  public createClinic(input: CreateClinicInput): Promise<ClinicAdminRecord> {
    return this.clinics.createClinic(input);
  }

  public updateClinic(id: string, input: UpdateClinicInput): Promise<ClinicAdminRecord> {
    return this.clinics.updateClinic(id, input);
  }

  public deleteClinic(id: string): Promise<{ deleted: boolean; message: string }> {
    return this.clinics.deleteClinic(id);
  }

  public listProfessionals(
    clinicId: string,
    publicBaseUrl: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ProfessionalAdminRecord>> {
    return this.professionals.listProfessionals(clinicId, publicBaseUrl, pagination);
  }

  public createProfessional(
    clinicId: string,
    input: CreateProfessionalInput,
    publicBaseUrl: string
  ): Promise<ProfessionalAdminRecord> {
    return this.professionals.createProfessional(clinicId, input, publicBaseUrl);
  }

  public updateProfessional(
    id: string,
    input: UpdateProfessionalInput,
    publicBaseUrl: string
  ): Promise<ProfessionalAdminRecord> {
    return this.professionals.updateProfessional(id, input, publicBaseUrl);
  }

  public deleteProfessional(
    id: string
  ): Promise<{ deleted: boolean; deactivated: boolean; message: string }> {
    return this.professionals.deleteProfessional(id);
  }

  public rotateProfessionalIcsToken(
    id: string,
    publicBaseUrl: string
  ): Promise<{ id: string; calendarToken: string; icsUrl: string }> {
    return this.professionals.rotateProfessionalIcsToken(id, publicBaseUrl);
  }

  public listAvailabilityRules(
    professionalId: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<AvailabilityRuleRecord>> {
    return this.availabilityRules.listAvailabilityRules(professionalId, pagination);
  }

  public createAvailabilityRule(
    professionalId: string,
    input: CreateAvailabilityRuleInput
  ): Promise<AvailabilityRuleRecord> {
    return this.availabilityRules.createAvailabilityRule(professionalId, input);
  }

  public deleteAvailabilityRule(ruleId: string): Promise<{ deleted: boolean }> {
    return this.availabilityRules.deleteAvailabilityRule(ruleId);
  }

  public listScheduleBlocks(
    clinicId: string,
    professionalId?: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ScheduleBlockRecord>> {
    return this.scheduleBlocks.listScheduleBlocks(clinicId, professionalId, pagination);
  }

  public createScheduleBlock(
    clinicId: string,
    input: CreateScheduleBlockInput
  ): Promise<ScheduleBlockRecord[]> {
    return this.scheduleBlocks.createScheduleBlock(clinicId, input);
  }

  public deleteScheduleBlock(blockId: string): Promise<{ deleted: boolean }> {
    return this.scheduleBlocks.deleteScheduleBlock(blockId);
  }

  public listServices(
    clinicId: string,
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<ClinicServiceRecord>> {
    return this.services.listServices(clinicId, pagination);
  }

  public createService(
    clinicId: string,
    input: CreateClinicServiceInput
  ): Promise<ClinicServiceRecord> {
    return this.services.createService(clinicId, input);
  }

  public updateService(
    id: string,
    input: UpdateClinicServiceInput
  ): Promise<ClinicServiceRecord> {
    return this.services.updateService(id, input);
  }

  public deleteService(id: string): Promise<{ deleted: boolean; message: string }> {
    return this.services.deleteService(id);
  }

  public listUsers(
    pagination?: PaginationQueryParams
  ): Promise<PaginatedResult<AppUserAdminRecord>> {
    return this.users.listUsers(pagination);
  }

  public createUser(input: CreateAppUserInput): Promise<AppUserAdminRecord> {
    return this.users.createUser(input);
  }

  public updateUser(id: string, input: UpdateAppUserInput): Promise<AppUserAdminRecord> {
    return this.users.updateUser(id, input);
  }

  public deleteUser(
    id: string,
    actorUserId: string
  ): Promise<{ deleted: boolean; message: string }> {
    return this.users.deleteUser(id, actorUserId);
  }

  public getProfessionalClinicId(id: string): Promise<string | null> {
    return this.professionals.getProfessionalClinicId(id);
  }

  public getAvailabilityRuleClinicId(id: string): Promise<string | null> {
    return this.availabilityRules.getAvailabilityRuleClinicId(id);
  }

  public getScheduleBlockClinicId(id: string): Promise<string | null> {
    return this.scheduleBlocks.getScheduleBlockClinicId(id);
  }

  public getServiceClinicId(id: string): Promise<string | null> {
    return this.services.getServiceClinicId(id);
  }
}
