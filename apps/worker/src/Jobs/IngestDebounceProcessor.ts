import type { Job, Queue } from 'bullmq';
import type { Redis } from 'ioredis';

export interface InboundWebhookPayload {
  phoneNumberId: string;
  wamid: string;
  fromPhone: string;
  messageType: string;
  textBody?: string;
  mediaId?: string;
  timestamp: string;
}

const DEBOUNCE_INITIAL_MS = 6000;
const DEBOUNCE_EXTEND_MS = 5000;
const DEBOUNCE_MAX_MS = 20000;

export class IngestDebounceProcessor {
  constructor(
    private readonly redis: Redis,
    private readonly debounceQueue: Queue
  ) {}

  public async handle(job: Job<InboundWebhookPayload>): Promise<void> {
    const { phoneNumberId, fromPhone, wamid, messageType, textBody, mediaId } = job.data;
    const bufferKey = `debounce:buf:${phoneNumberId}:${fromPhone}`;
    const firstSeenKey = `debounce:first:${phoneNumberId}:${fromPhone}`;

    await this.redis.rpush(
      bufferKey,
      JSON.stringify({ wamid, messageType, textBody, mediaId, receivedAt: Date.now() })
    );
    await this.redis.expire(bufferKey, 120);

    const now = Date.now();
    const existingFirst = await this.redis.get(firstSeenKey);
    const firstSeen = existingFirst ? Number(existingFirst) : now;
    if (!existingFirst) {
      await this.redis.set(firstSeenKey, String(now), 'EX', 120);
    }

    const elapsed = now - firstSeen;
    const remainingBudget = Math.max(0, DEBOUNCE_MAX_MS - elapsed);
    const delayMs = existingFirst
      ? Math.min(DEBOUNCE_EXTEND_MS, remainingBudget)
      : Math.min(DEBOUNCE_INITIAL_MS, remainingBudget);

    const debounceJobId = `debounce_${phoneNumberId}_${fromPhone}`;
    const existingJob = await this.debounceQueue.getJob(debounceJobId);
    if (existingJob) {
      await existingJob.remove();
    }

    await this.debounceQueue.add(
      'flush-conversation-buffer',
      { phoneNumberId, fromPhone, bufferKey, firstSeenKey },
      { jobId: debounceJobId, delay: delayMs }
    );
  }
}
