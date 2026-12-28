import type { Job } from 'bullmq';
import {
  DEFAULT_AUTO_RELEASE_HOURS,
  resolveAutoReleaseNextState,
  type ConversationState
} from '@sorlivia/core';
import {
  and,
  auditEvents,
  conversations,
  eq,
  lt,
  sql,
  type SorliviaDb
} from '@sorlivia/db';

export interface AiAutoReleaseOptions {
  inactivityHours?: number;
  nowFn?: () => Date;
}

export interface AiAutoReleaseResult {
  releasedCount: number;
  releasedIds: string[];
}

export function parseAutoReleaseHours(raw?: string): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_AUTO_RELEASE_HOURS;
  }
  return parsed;
}

export class AiAutoReleaseProcessor {
  private readonly inactivityHours: number;
  private readonly nowFn: () => Date;

  constructor(
    private readonly db: SorliviaDb | null = null,
    options?: AiAutoReleaseOptions
  ) {
    this.inactivityHours =
      options?.inactivityHours && options.inactivityHours > 0
        ? options.inactivityHours
        : parseAutoReleaseHours(process.env.AI_AUTO_RELEASE_HOURS);
    this.nowFn = options?.nowFn ?? (() => new Date());
  }

  public async handle(_job?: Job): Promise<AiAutoReleaseResult> {
    if (!this.db) {
      return { releasedCount: 0, releasedIds: [] };
    }

    const now = this.nowFn();
    const cutoff = new Date(now.getTime() - this.inactivityHours * 60 * 60 * 1000);
    const cutoffIso = cutoff.toISOString();

    const eligible = await this.db
      .select({
        id: conversations.id,
        clinicId: conversations.clinicId,
        state: conversations.state
      })
      .from(conversations)
      .where(
        and(
          eq(conversations.aiPaused, true),
          lt(conversations.updatedAt, cutoff),
          sql`COALESCE(${conversations.lastPatientMessageAt}, ${conversations.updatedAt}) < ${cutoffIso}::timestamptz`
        )
      );

    const releasedIds: string[] = [];

    for (const conv of eligible) {
      const nextState = resolveAutoReleaseNextState(conv.state as ConversationState);

      const updated = await this.db
        .update(conversations)
        .set({
          aiPaused: false,
          handoffPriority: null,
          handoffReason: null,
          state: nextState,
          updatedAt: now
        })
        .where(and(eq(conversations.id, conv.id), eq(conversations.aiPaused, true)))
        .returning({ id: conversations.id });

      if (updated.length === 0) {
        continue;
      }

      await this.db.insert(auditEvents).values({
        clinicId: conv.clinicId,
        actorType: 'SYSTEM',
        actorId: 'worker-auto-release',
        action: 'AUTO_RELEASE_INACTIVITY',
        targetType: 'conversation',
        targetId: conv.id,
        metadata: {
          previousState: conv.state,
          nextState,
          inactivityHours: this.inactivityHours
        }
      });

      releasedIds.push(conv.id);
    }

    if (releasedIds.length > 0) {
      console.log(
        `[AiAutoRelease] Destravadas silenciosamente ${releasedIds.length} conversa(s) após ${this.inactivityHours}h de inatividade.`
      );
    }

    return {
      releasedCount: releasedIds.length,
      releasedIds
    };
  }
}
