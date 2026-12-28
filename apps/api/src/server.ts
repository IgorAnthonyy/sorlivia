import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import type { AuthUserClaims } from './Dtos/AuthUserDto.js';
import type { AdminManagementService } from './Interfaces/AdminManagementService.js';
import type { AuthService } from './Interfaces/AuthService.js';
import type { CalendarFeedRepository } from './Interfaces/CalendarFeedRepository.js';
import type { GoogleCalendarIntegrationService } from './Interfaces/GoogleCalendarIntegrationService.js';
import type { PanelService } from './Interfaces/PanelService.js';
import type { SimulatorService } from './Interfaces/SimulatorService.js';
import type { WebhookQueuePublisher } from './Interfaces/WebhookQueuePublisher.js';
import { registerAdminRoutes } from './Routes/AdminRoutes.js';
import { registerAuthRoutes } from './Routes/AuthRoutes.js';
import { registerCalendarFeedRoutes } from './Routes/CalendarFeedRoutes.js';
import { registerGoogleIntegrationRoutes } from './Routes/GoogleIntegrationRoutes.js';
import { registerHealthRoutes } from './Routes/HealthRoutes.js';
import { registerMetaWebhookRoutes } from './Routes/MetaWebhookRoutes.js';
import { registerPanelRoutes } from './Routes/PanelRoutes.js';
import { registerSimulatorRoutes } from './Routes/SimulatorRoutes.js';
import { AuthTokenService } from './Security/AuthTokenService.js';

declare module 'fastify' {
  interface FastifyRequest {
    rawBodyBuffer?: Buffer;
    authUser?: AuthUserClaims;
  }
}

export interface BuildServerOptions {
  metaVerifyToken: string;
  metaAppSecret: string;
  webhookPublisher: WebhookQueuePublisher;
  calendarFeedRepository: CalendarFeedRepository;
  authService?: AuthService;
  authTokenService?: AuthTokenService;
  googleCalendarService?: GoogleCalendarIntegrationService;
  simulatorService?: SimulatorService;
  panelService?: PanelService;
  adminService?: AdminManagementService;
  enableSimulatorRoutes?: boolean;
  publicApiUrl?: string;
  appWebUrl?: string;
  corsOrigin?: string;
  loggerLevel?: string;
}

export async function buildServer(options: BuildServerOptions): Promise<FastifyInstance> {
  const tokenService = options.authTokenService ?? new AuthTokenService();

  const app = Fastify({
    bodyLimit: 15 * 1024 * 1024,
    logger: {
      level: options.loggerLevel ?? 'info',
      redact: {
        paths: [
          'req.headers.authorization',
          '*.phone',
          '*.fromPhone',
          '*.textBody',
          '*.mediaBase64',
          '*.password'
        ],
        censor: '[REDACTED_LGPD]'
      }
    }
  });

  await app.register(cors, {
    origin: options.corsOrigin ? options.corsOrigin.split(',') : true
  });

  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (request, body, done) => {
    const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
    request.rawBodyBuffer = buffer;
    if (buffer.length === 0) {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(buffer.toString('utf8')));
    } catch (error) {
      done(error as Error);
    }
  });

  await registerHealthRoutes(app);
  await registerMetaWebhookRoutes(app, {
    verifyToken: options.metaVerifyToken,
    appSecret: options.metaAppSecret,
    publisher: options.webhookPublisher
  });
  await registerCalendarFeedRoutes(app, options.calendarFeedRepository);

  if (options.authService) {
    await registerAuthRoutes(app, options.authService, tokenService);
  }

  if (options.googleCalendarService) {
    await registerGoogleIntegrationRoutes(app, options.googleCalendarService, {
      tokenService,
      appWebUrl: options.appWebUrl ?? 'http://localhost:3000'
    });
  }

  if (options.simulatorService && options.enableSimulatorRoutes !== false) {
    await registerSimulatorRoutes(app, options.simulatorService, tokenService);
  }

  if (options.panelService) {
    await registerPanelRoutes(app, options.panelService, {
      publicApiUrl: options.publicApiUrl ?? 'http://localhost:3001',
      tokenService
    });
  }

  if (options.adminService) {
    await registerAdminRoutes(app, options.adminService, {
      publicApiUrl: options.publicApiUrl ?? 'http://localhost:3001',
      tokenService
    });
  }

  return app;
}
