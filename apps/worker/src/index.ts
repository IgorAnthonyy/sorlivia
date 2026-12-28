import 'dotenv/config';
import { createSorliviaRuntime } from '@sorlivia/adapters';
import { DEFAULT_TIMEZONE, GOOGLE_SYNC_INTERVAL_MS } from '@sorlivia/core';
import { createDbClient } from '@sorlivia/db';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import {
  AiAutoReleaseProcessor,
  parseAutoReleaseHours
} from './Jobs/AiAutoReleaseProcessor.js';
import { DailyBackupProcessor } from './Jobs/DailyBackupProcessor.js';
import { GoogleCalendarSyncProcessor } from './Jobs/GoogleCalendarSyncProcessor.js';
import { HoldExpirationProcessor } from './Jobs/HoldExpirationProcessor.js';
import { IngestDebounceProcessor } from './Jobs/IngestDebounceProcessor.js';
import { ReminderProcessor } from './Jobs/ReminderProcessor.js';
import { QUEUE_NAMES } from './Queues/QueueNames.js';

interface BufferedInboundItem {
  wamid: string;
  messageType: string;
  textBody?: string;
  mediaId?: string;
}

async function main() {
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const databaseUrl = process.env.DATABASE_URL;
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

  const dbHandle = databaseUrl ? createDbClient(databaseUrl) : null;
  const runtime = dbHandle ? createSorliviaRuntime(dbHandle.db) : null;

  const debounceQueue = new Queue(QUEUE_NAMES.DEBOUNCE_DISPATCH, { connection });
  const backupQueue = new Queue(QUEUE_NAMES.DAILY_BACKUP, { connection });
  const autoReleaseQueue = new Queue(QUEUE_NAMES.AI_AUTO_RELEASE, { connection });
  const googleSyncQueue = new Queue(QUEUE_NAMES.GOOGLE_CALENDAR_SYNC, { connection });

  await backupQueue.upsertJobScheduler(
    'sorlivia-daily-pg-dump',
    { pattern: '0 3 * * *', tz: process.env.DEFAULT_TIMEZONE ?? DEFAULT_TIMEZONE },
    { name: 'daily-encrypted-backup', data: {} }
  );

  await autoReleaseQueue.upsertJobScheduler(
    'sorlivia-ai-auto-release-inactivity',
    { every: 15 * 60 * 1000 },
    { name: 'ai-auto-release-inactivity', data: {} }
  );

  await googleSyncQueue.upsertJobScheduler(
    'sorlivia-google-calendar-sync-5m',
    { every: GOOGLE_SYNC_INTERVAL_MS },
    { name: 'google-calendar-sync', data: {} }
  );

  const ingestProcessor = new IngestDebounceProcessor(connection, debounceQueue);
  const holdProcessor = new HoldExpirationProcessor(dbHandle?.db ?? null);
  const reminderProcessor = new ReminderProcessor({
    db: dbHandle?.db ?? null,
    whatsapp: runtime?.whatsapp ?? null,
    phoneCrypto: runtime?.phoneCrypto ?? null,
    whatsappProvider: runtime?.whatsappProvider
  });
  const backupProcessor = new DailyBackupProcessor();
  const autoReleaseProcessor = new AiAutoReleaseProcessor(dbHandle?.db ?? null, {
    inactivityHours: parseAutoReleaseHours(process.env.AI_AUTO_RELEASE_HOURS)
  });
  const googleSyncProcessor = new GoogleCalendarSyncProcessor(
    dbHandle?.db ?? null,
    runtime?.googleCalendar ?? null
  );

  const workers = [
    new Worker(QUEUE_NAMES.WEBHOOK_INGEST, (job) => ingestProcessor.handle(job), { connection }),
    new Worker(
      QUEUE_NAMES.DEBOUNCE_DISPATCH,
      async (job) => {
        const { phoneNumberId, fromPhone, bufferKey, firstSeenKey } = job.data as {
          phoneNumberId: string;
          fromPhone: string;
          bufferKey: string;
          firstSeenKey: string;
        };

        const rawItems = await connection.lrange(bufferKey, 0, -1);
        await connection.del(bufferKey, firstSeenKey);

        if (!runtime || rawItems.length === 0) {
          return;
        }

        const parsed = rawItems.map((item) => JSON.parse(item) as BufferedInboundItem);
        const combinedText = parsed
          .map((p) => p.textBody)
          .filter(Boolean)
          .join('\n')
          .trim();
        const lastItem = parsed[parsed.length - 1];
        const kind =
          lastItem.messageType === 'audio' ||
          lastItem.messageType === 'image' ||
          lastItem.messageType === 'document'
            ? lastItem.messageType
            : 'text';

        let mediaBuffer: Buffer | undefined;
        let mediaMimeType: string | undefined;
        if (lastItem.mediaId && kind !== 'text') {
          try {
            const downloaded = await runtime.whatsapp.downloadMedia({
              clinicId: phoneNumberId,
              mediaId: lastItem.mediaId
            });
            mediaBuffer = downloaded.buffer;
            mediaMimeType = downloaded.mimeType;
          } catch (err) {
            console.error('[DebounceFlush] Falha ao baixar mídia da Meta:', err);
          }
        }

        await runtime.pipeline.processInboundMessage({
          phoneNumberId,
          patientPhone: fromPhone,
          wamid: lastItem.wamid,
          kind,
          text: combinedText || undefined,
          mediaBuffer,
          mediaMimeType
        });
      },
      { connection }
    ),
    new Worker(QUEUE_NAMES.HOLD_EXPIRATION, (job) => holdProcessor.handle(job), { connection }),
    new Worker(QUEUE_NAMES.REMINDERS, (job) => reminderProcessor.handle(job), { connection }),
    new Worker(QUEUE_NAMES.DAILY_BACKUP, (job) => backupProcessor.handle(job), { connection }),
    new Worker(QUEUE_NAMES.AI_AUTO_RELEASE, (job) => autoReleaseProcessor.handle(job), {
      connection
    }),
    new Worker(QUEUE_NAMES.GOOGLE_CALENDAR_SYNC, (job) => googleSyncProcessor.handle(job), {
      connection
    })
  ];

  console.log(
    `Worker @sorlivia/worker iniciado (provider=${runtime?.whatsappProvider ?? 'sem-db'}) com 7 filas ativas.`
  );

  const shutdown = async () => {
    await Promise.all(workers.map((w) => w.close()));
    await debounceQueue.close();
    await backupQueue.close();
    await autoReleaseQueue.close();
    await googleSyncQueue.close();
    await connection.quit();
    if (dbHandle) {
      await dbHandle.close();
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Erro ao iniciar @sorlivia/worker:', error);
  process.exit(1);
});
