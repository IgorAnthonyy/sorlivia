import type { AppUserAdminService } from './Admin/AppUserAdminService.js';
import type { AvailabilityRuleAdminService } from './Admin/AvailabilityRuleAdminService.js';
import type { ClinicAdminService } from './Admin/ClinicAdminService.js';
import type { ClinicServiceAdminService } from './Admin/ClinicServiceAdminService.js';
import type { ProfessionalAdminService } from './Admin/ProfessionalAdminService.js';
import type { ScheduleBlockAdminService } from './Admin/ScheduleBlockAdminService.js';

export interface AdminManagementService
  extends ClinicAdminService,
    ProfessionalAdminService,
    AvailabilityRuleAdminService,
    ScheduleBlockAdminService,
    ClinicServiceAdminService,
    AppUserAdminService {}
