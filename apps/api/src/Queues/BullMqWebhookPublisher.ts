import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import type {
  MetaInboundMessageJob,
  WebhookQueuePublisher
} from '../Interfaces/WebhookQueuePublisher.js';

export class BullMqWebhookPublisher implements WebhookQueuePublisher {
  private readonly queue: Queue<MetaInboundMessageJob>;
  private readonly connection: Redis;

  constructor(redisUrl: string) {
    this.connection = new Redis(redisUrl, {
      maxRetriesPerRequest: null
    });
    this.queue = new Queue<MetaInboundMessageJob>('sorlivia-webhook-ingest', {
      connection: this.connection,
      defaultJobOptions: {
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 2000
        },
        removeOnComplete: 1000,
        removeOnFail: false
      }
    });
  }

  public async enqueueInboundMessage(job: MetaInboundMessageJob): Promise<void> {
    await this.queue.add('meta-inbound-message', job, {
      jobId: `wamid_${job.wamid}`
    });
  }

  public async close(): Promise<void> {
    await this.queue.close();
    await this.connection.quit();
  }
}
