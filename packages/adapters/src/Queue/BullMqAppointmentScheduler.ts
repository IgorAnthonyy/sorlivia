import type { AppointmentJobSchedulerPort } from '@sorlivia/core';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';

const HOLD_EXPIRATION_QUEUE = 'sorlivia-hold-expiration';
const REMINDERS_QUEUE = 'sorlivia-reminders';
const HOUR_MS = 60 * 60 * 1000;

export class BullMqAppointmentScheduler implements AppointmentJobSchedulerPort {
  private readonly connection: Redis;
  private readonly holdExpirationQueue: Queue;
  private readonly remindersQueue: Queue;

  constructor(redisUrl: string) {
    this.connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
    this.holdExpirationQueue = new Queue(HOLD_EXPIRATION_QUEUE, { connection: this.connection });
    this.remindersQueue = new Queue(REMINDERS_QUEUE, { connection: this.connection });
  }

  public async scheduleHoldExpiration(params: {
    clinicId: string;
    appointmentId: string;
    delayMs: number;
  }): Promise<void> {
    try {
      const jobId = `hold-expire-${params.appointmentId}`;
      await this.removeJobIfPresent(this.holdExpirationQueue, jobId);
      await this.holdExpirationQueue.add(
        'hold-expiration',
        {
          clinicId: params.clinicId,
          appointmentId: params.appointmentId
        },
        {
          jobId,
          delay: Math.max(0, params.delayMs),
          removeOnComplete: true,
          removeOnFail: 100
        }
      );
    } catch {
      console.warn('[BullMqAppointmentScheduler] Falha ao agendar expiração de HOLD.');
    }
  }

  public async cancelHoldExpiration(appointmentId: string): Promise<void> {
    try {
      await this.removeJobIfPresent(this.holdExpirationQueue, `hold-expire-${appointmentId}`);
    } catch {
      console.warn('[BullMqAppointmentScheduler] Falha ao cancelar job de expiração de HOLD.');
    }
  }

  public async scheduleAppointmentReminders(params: {
    clinicId: string;
    appointmentId: string;
    startsAtIso: string;
  }): Promise<void> {
    try {
      await this.cancelAppointmentReminders(params.appointmentId);

      const startsAtMs = Date.parse(params.startsAtIso);
      if (Number.isNaN(startsAtMs)) {
        return;
      }

      const nowMs = Date.now();
      const delay24h = startsAtMs - 24 * HOUR_MS - nowMs;
      const delay2h = startsAtMs - 2 * HOUR_MS - nowMs;

      if (delay24h > 0) {
        await this.remindersQueue.add(
          'reminder-24h',
          {
            clinicId: params.clinicId,
            appointmentId: params.appointmentId,
            kind: 'REMINDER_24H'
          },
          {
            jobId: `reminder-${params.appointmentId}-24h`,
            delay: delay24h,
            removeOnComplete: true,
            removeOnFail: 100
          }
        );
      }

      if (delay2h > 0) {
        await this.remindersQueue.add(
          'reminder-2h',
          {
            clinicId: params.clinicId,
            appointmentId: params.appointmentId,
            kind: 'REMINDER_2H'
          },
          {
            jobId: `reminder-${params.appointmentId}-2h`,
            delay: delay2h,
            removeOnComplete: true,
            removeOnFail: 100
          }
        );
      }
    } catch {
      console.warn('[BullMqAppointmentScheduler] Falha ao agendar lembretes da consulta.');
    }
  }

  public async cancelAppointmentReminders(appointmentId: string): Promise<void> {
    try {
      await Promise.all([
        this.removeJobIfPresent(this.remindersQueue, `reminder-${appointmentId}-24h`),
        this.removeJobIfPresent(this.remindersQueue, `reminder-${appointmentId}-2h`)
      ]);
    } catch {
      console.warn('[BullMqAppointmentScheduler] Falha ao cancelar lembretes pendentes.');
    }
  }

  public async close(): Promise<void> {
    await Promise.all([this.holdExpirationQueue.close(), this.remindersQueue.close()]);
    await this.connection.quit();
  }

  private async removeJobIfPresent(queue: Queue, jobId: string): Promise<void> {
    const existing = await queue.getJob(jobId);
    if (existing) {
      await existing.remove().catch(() => undefined);
    }
  }
}
