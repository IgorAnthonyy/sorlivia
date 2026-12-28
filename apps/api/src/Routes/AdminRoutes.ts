import type { FastifyInstance } from 'fastify';
import type { AdminManagementService } from '../Interfaces/AdminManagementService.js';
import type { AuthTokenService } from '../Security/AuthTokenService.js';
import { registerClinicAdminRoutes } from './Admin/ClinicAdminRoutes.js';
import { registerProfessionalAdminRoutes } from './Admin/ProfessionalAdminRoutes.js';
import { registerScheduleAdminRoutes } from './Admin/ScheduleAdminRoutes.js';
import { registerServiceAdminRoutes } from './Admin/ServiceAdminRoutes.js';
import { registerUserAdminRoutes } from './Admin/UserAdminRoutes.js';

export interface AdminRoutesOptions {
  publicApiUrl: string;
  tokenService: AuthTokenService;
}

export async function registerAdminRoutes(
  app: FastifyInstance,
  service: AdminManagementService,
  options: AdminRoutesOptions
): Promise<void> {
  await registerClinicAdminRoutes(app, service, options.tokenService);
  await registerServiceAdminRoutes(app, service, options.tokenService);
  await registerProfessionalAdminRoutes(app, service, options);
  await registerScheduleAdminRoutes(
    app,
    {
      professionals: service,
      availabilityRules: service,
      scheduleBlocks: service
    },
    options.tokenService
  );
  await registerUserAdminRoutes(app, service, options.tokenService);
}
