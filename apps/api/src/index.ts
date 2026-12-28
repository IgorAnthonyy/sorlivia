import 'dotenv/config';
import { createSorliviaRuntime } from '@sorlivia/adapters';
import { createDbClient } from '@sorlivia/db';
import { BullMqWebhookPublisher } from './Queues/BullMqWebhookPublisher.js';
import { DrizzleCalendarFeedRepository } from './Repositories/DrizzleCalendarFeedRepository.js';
import { AuthTokenService } from './Security/AuthTokenService.js';
import { DrizzleAdminManagementService } from './Services/DrizzleAdminManagementService.js';
import { DrizzleAuthService } from './Services/DrizzleAuthService.js';
import { DrizzlePanelService } from './Services/DrizzlePanelService.js';
import { DrizzleSimulatorService } from './Services/DrizzleSimulatorService.js';
import { buildServer } from './server.js';

async function main() {
  const port = Number(process.env.PORT ?? 3001);
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const databaseUrl = process.env.DATABASE_URL;
  const whatsappProvider = (process.env.WHATSAPP_PROVIDER ?? 'simulator').toLowerCase();
  const enableSimulatorRoutes =
    whatsappProvider === 'simulator' || process.env.NODE_ENV !== 'production';

  const publisher = new BullMqWebhookPublisher(redisUrl);
  const dbHandle = databaseUrl ? createDbClient(databaseUrl) : null;
  const runtime = dbHandle ? createSorliviaRuntime(dbHandle.db) : null;

  const calendarRepository = dbHandle
    ? new DrizzleCalendarFeedRepository(dbHandle.db)
    : {
        findByCalendarToken: async () => null
      };

  const authTokenService = new AuthTokenService(process.env.AUTH_SECRET);
  const authService = dbHandle ? new DrizzleAuthService(dbHandle.db) : undefined;
  const simulatorService =
    dbHandle && runtime ? new DrizzleSimulatorService(dbHandle.db, runtime) : undefined;
  const panelService =
    dbHandle && runtime ? new DrizzlePanelService(dbHandle.db, runtime) : undefined;
  const adminService = dbHandle ? new DrizzleAdminManagementService(dbHandle.db) : undefined;

  const app = await buildServer({
    metaVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN ?? 'dev-verify-token',
    metaAppSecret: process.env.META_APP_SECRET ?? 'dev-app-secret',
    webhookPublisher: publisher,
    calendarFeedRepository: calendarRepository,
    authService,
    authTokenService,
    googleCalendarService: runtime?.googleCalendar,
    simulatorService,
    panelService,
    adminService,
    enableSimulatorRoutes,
    publicApiUrl: process.env.NEXT_PUBLIC_API_URL ?? `http://localhost:${port}`,
    appWebUrl: process.env.APP_WEB_URL ?? 'http://localhost:3000',
    corsOrigin: process.env.CORS_ORIGIN,
    loggerLevel: process.env.LOG_LEVEL ?? 'info'
  });

  const shutdown = async () => {
    await app.close();
    await publisher.close();
    if (dbHandle) {
      await dbHandle.close();
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port, host: '0.0.0.0' });
}

main().catch((error) => {
  console.error('Falha ao iniciar @sorlivia/api:', error);
  process.exit(1);
});
