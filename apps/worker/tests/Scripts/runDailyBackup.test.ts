import fs from 'node:fs/promises';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand
} from '@aws-sdk/client-s3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildPgDumpEnv,
  ensureS3BucketExists,
  runEncryptedDailyBackup,
  sanitizeBackupErrorMessage
} from '../../src/Scripts/runDailyBackup.js';

describe('runDailyBackup', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('buildPgDumpEnv extrai PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE/PGSSLMODE sem expor URL em args', () => {
    const env = buildPgDumpEnv(
      'postgresql://postgres:super%40secret@db.example.com:6543/sorlivia_prod?sslmode=require',
      {}
    );

    expect(env.PGHOST).toBe('db.example.com');
    expect(env.PGPORT).toBe('6543');
    expect(env.PGUSER).toBe('postgres');
    expect(env.PGPASSWORD).toBe('super@secret');
    expect(env.PGDATABASE).toBe('sorlivia_prod');
    expect(env.PGSSLMODE).toBe('require');
  });

  it('sanitizeBackupErrorMessage remove URLs postgres e senhas de mensagens de erro', () => {
    const sanitized = sanitizeBackupErrorMessage(
      'Command failed: pg_dump postgresql://admin:senha123@db.internal:5432/app PGPASSWORD=outra_senha'
    );
    expect(sanitized).not.toContain('senha123');
    expect(sanitized).not.toContain('outra_senha');
    expect(sanitized).toContain('[REDACTED_DB_URL]');
    expect(sanitized).toContain('PGPASSWORD=[REDACTED]');
  });

  it('ensureS3BucketExists cria bucket automaticamente quando HeadBucket retorna 404 NotFound', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce({ name: 'NotFound', $metadata: { httpStatusCode: 404 } })
      .mockResolvedValueOnce({});

    await ensureS3BucketExists({ send }, 'sorlivia-db-backups');

    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toBeInstanceOf(HeadBucketCommand);
    expect(send.mock.calls[1][0]).toBeInstanceOf(CreateBucketCommand);
  });

  it('runEncryptedDailyBackup não passa URL nos args do pg_dump, cria bucket se ausente e sanitiza erro', async () => {
    process.env.DATABASE_URL = 'postgresql://user:MinhaSenhaSecreta@localhost:5432/sorlivia';
    process.env.BACKUP_ENCRYPTION_KEY_HEX =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.S3_BACKUP_BUCKET = 'sorlivia-db-backups';

    const capturedArgs: string[] = [];
    const send = vi
      .fn()
      .mockRejectedValueOnce({ name: 'NoSuchBucket', $metadata: { httpStatusCode: 404 } })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});

    const result = await runEncryptedDailyBackup({
      execPgDump: async (args, env) => {
        capturedArgs.push(...args);
        expect(env.PGPASSWORD).toBe('MinhaSenhaSecreta');
        const outIdx = args.indexOf('-f');
        await fs.writeFile(args[outIdx + 1], Buffer.from('PGDMP-TEST-DATA'));
      },
      s3Client: { send }
    });

    expect(capturedArgs.join(' ')).not.toContain('MinhaSenhaSecreta');
    expect(capturedArgs.join(' ')).not.toContain('postgresql://');
    expect(result.objectKey).toMatch(/^postgres\/daily\/sorlivia-.*\.dump\.enc$/);
    expect(result.bytes).toBeGreaterThan(28);
    expect(send.mock.calls[2][0]).toBeInstanceOf(PutObjectCommand);

    await expect(
      runEncryptedDailyBackup({
        execPgDump: async () => {
          throw new Error(
            'pg_dump failed for postgresql://user:MinhaSenhaSecreta@localhost:5432/sorlivia'
          );
        },
        s3Client: { send: vi.fn() }
      })
    ).rejects.toThrow('Falha ao executar pg_dump: pg_dump failed for [REDACTED_DB_URL]');
  });
});
