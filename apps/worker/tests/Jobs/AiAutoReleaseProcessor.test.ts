import type { SorliviaDb } from '@sorlivia/db';
import { describe, expect, it, vi } from 'vitest';
import {
  AiAutoReleaseProcessor,
  parseAutoReleaseHours
} from '../../src/Jobs/AiAutoReleaseProcessor.js';

describe('AiAutoReleaseProcessor', () => {
  it('usa 24 horas como padrão quando AI_AUTO_RELEASE_HOURS é inválido ou ausente', () => {
    expect(parseAutoReleaseHours(undefined)).toBe(24);
    expect(parseAutoReleaseHours('')).toBe(24);
    expect(parseAutoReleaseHours('0')).toBe(24);
    expect(parseAutoReleaseHours('-5')).toBe(24);
    expect(parseAutoReleaseHours('abc')).toBe(24);
    expect(parseAutoReleaseHours('12')).toBe(12);
  });

  it('destrava silenciosamente conversas pausadas além do prazo e grava auditoria sem enviar mensagem', async () => {
    const fixedNow = new Date('2026-12-27T12:00:00.000Z');
    const updatedPayloads: Array<Record<string, unknown>> = [];
    const insertedAuditPayloads: Array<Record<string, unknown>> = [];

    const eligibleRows = [
      { id: 'conv-1', clinicId: 'clinic-1', state: 'TRANSBORDO_HUMANO' },
      { id: 'conv-2', clinicId: 'clinic-1', state: 'EM_ATENDIMENTO_HUMANO' },
      { id: 'conv-3', clinicId: 'clinic-2', state: 'QUALIFICACAO' }
    ];

    const whereSpy = vi.fn().mockResolvedValue(eligibleRows);
    const fakeDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: whereSpy
        })
      }),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockImplementation((payload: Record<string, unknown>) => {
          updatedPayloads.push(payload);
          return {
            where: vi.fn().mockReturnValue({
              returning: vi.fn().mockResolvedValue([{ id: 'updated' }])
            })
          };
        })
      }),
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockImplementation(async (payload: Record<string, unknown>) => {
          insertedAuditPayloads.push(payload);
          return [];
        })
      })
    } as unknown as SorliviaDb;

    const processor = new AiAutoReleaseProcessor(fakeDb, {
      inactivityHours: 24,
      nowFn: () => fixedNow
    });

    const result = await processor.handle();

    expect(result.releasedCount).toBe(3);
    expect(result.releasedIds).toEqual(['conv-1', 'conv-2', 'conv-3']);

    const collectedTokens: string[] = [];
    const seen = new Set<unknown>();
    const visit = (node: unknown) => {
      if (!node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) {
        for (const item of node) visit(item);
        return;
      }
      const rec = node as Record<string, unknown>;
      if (Array.isArray(rec.value)) {
        for (const v of rec.value) {
          if (typeof v === 'string') collectedTokens.push(v);
        }
      }
      if (Array.isArray(rec.queryChunks)) {
        for (const chunk of rec.queryChunks) {
          if (typeof chunk === 'string') {
            collectedTokens.push(chunk);
          } else {
            visit(chunk);
          }
        }
      }
    };
    visit(whereSpy.mock.calls[0][0]);
    const serializedSql = collectedTokens.join(' ');
    expect(serializedSql).toContain('2026-12-26T12:00:00.000Z');
    expect(serializedSql).toContain('::timestamptz');

    expect(updatedPayloads).toEqual([
      {
        aiPaused: false,
        handoffPriority: null,
        handoffReason: null,
        state: 'ENCERRADO_INATIVIDADE',
        updatedAt: fixedNow
      },
      {
        aiPaused: false,
        handoffPriority: null,
        handoffReason: null,
        state: 'ENCERRADO_INATIVIDADE',
        updatedAt: fixedNow
      },
      {
        aiPaused: false,
        handoffPriority: null,
        handoffReason: null,
        state: 'QUALIFICACAO',
        updatedAt: fixedNow
      }
    ]);

    expect(insertedAuditPayloads).toHaveLength(3);
    expect(insertedAuditPayloads[0]).toEqual({
      clinicId: 'clinic-1',
      actorType: 'SYSTEM',
      actorId: 'worker-auto-release',
      action: 'AUTO_RELEASE_INACTIVITY',
      targetType: 'conversation',
      targetId: 'conv-1',
      metadata: {
        previousState: 'TRANSBORDO_HUMANO',
        nextState: 'ENCERRADO_INATIVIDADE',
        inactivityHours: 24
      }
    });
    expect(insertedAuditPayloads[2]).toEqual({
      clinicId: 'clinic-2',
      actorType: 'SYSTEM',
      actorId: 'worker-auto-release',
      action: 'AUTO_RELEASE_INACTIVITY',
      targetType: 'conversation',
      targetId: 'conv-3',
      metadata: {
        previousState: 'QUALIFICACAO',
        nextState: 'QUALIFICACAO',
        inactivityHours: 24
      }
    });
  });

  it('não altera nada nem grava auditoria quando não há conversas inativas elegíveis', async () => {
    const updateMock = vi.fn();
    const insertMock = vi.fn();

    const fakeDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([])
        })
      }),
      update: updateMock,
      insert: insertMock
    } as unknown as SorliviaDb;

    const processor = new AiAutoReleaseProcessor(fakeDb, { inactivityHours: 24 });
    const result = await processor.handle();

    expect(result).toEqual({ releasedCount: 0, releasedIds: [] });
    expect(updateMock).not.toHaveBeenCalled();
    expect(insertMock).not.toHaveBeenCalled();
  });
});
