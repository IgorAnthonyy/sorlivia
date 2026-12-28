import 'dotenv/config';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';

const execFileAsync = promisify(execFile);

export function sanitizeBackupErrorMessage(raw: string): string {
  return raw
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, '[REDACTED_DB_URL]')
    .replace(/\bPGPASSWORD=[^\s'"]+/gi, 'PGPASSWORD=[REDACTED]')
    .replace(/\bpassword=[^\s&'"]+/gi, 'password=[REDACTED]');
}

export function buildPgDumpEnv(
  databaseUrl: string,
  baseEnv: NodeJS.ProcessEnv = process.env
): NodeJS.ProcessEnv {
  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error('URL de banco de dados inválida para backup.');
  }

  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  if (!parsed.hostname || !databaseName) {
    throw new Error('URL de banco de dados incompleta para backup.');
  }

  const env: NodeJS.ProcessEnv = {
    ...baseEnv,
    PGHOST: parsed.hostname,
    PGPORT: parsed.port || '5432',
    PGDATABASE: databaseName
  };

  if (parsed.username) {
    env.PGUSER = decodeURIComponent(parsed.username);
  }
  if (parsed.password) {
    env.PGPASSWORD = decodeURIComponent(parsed.password);
  }
  const sslMode = parsed.searchParams.get('sslmode');
  if (sslMode) {
    env.PGSSLMODE = sslMode;
  }

  return env;
}

function isBucketMissingError(error: unknown): boolean {
  const err = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  const code = err?.name ?? err?.Code ?? '';
  const status = err?.$metadata?.httpStatusCode;
  return status === 404 || code === 'NotFound' || code === 'NoSuchBucket';
}

function isBucketAlreadyExistsError(error: unknown): boolean {
  const err = error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  const code = err?.name ?? err?.Code ?? '';
  const status = err?.$metadata?.httpStatusCode;
  return status === 409 || code === 'BucketAlreadyOwnedByYou' || code === 'BucketAlreadyExists';
}

export async function ensureS3BucketExists(
  s3: Pick<S3Client, 'send'>,
  bucket: string
): Promise<void> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch (error) {
    if (!isBucketMissingError(error)) {
      throw error;
    }
    try {
      await s3.send(new CreateBucketCommand({ Bucket: bucket }));
    } catch (createError) {
      if (!isBucketAlreadyExistsError(createError)) {
        throw createError;
      }
    }
  }
}

export interface RunBackupDeps {
  execPgDump?: (args: string[], env: NodeJS.ProcessEnv) => Promise<void>;
  s3Client?: Pick<S3Client, 'send'>;
}

export async function runEncryptedDailyBackup(
  deps: RunBackupDeps = {}
): Promise<{ objectKey: string; bytes: number }> {
  const databaseUrl = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
  const encryptionKeyHex = process.env.BACKUP_ENCRYPTION_KEY_HEX;
  const endpoint = process.env.S3_ENDPOINT;
  const region = process.env.S3_REGION ?? 'us-east-1';
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  const forcePathStyle = (process.env.S3_FORCE_PATH_STYLE ?? 'true').toLowerCase() === 'true';
  const bucket = process.env.S3_BACKUP_BUCKET ?? 'sorlivia-db-backups';

  if (!databaseUrl) {
    throw new Error('DIRECT_DATABASE_URL ou DATABASE_URL é obrigatória para o backup.');
  }
  if (!encryptionKeyHex || encryptionKeyHex.length !== 64) {
    throw new Error('BACKUP_ENCRYPTION_KEY_HEX deve ter 64 caracteres hexadecimais (32 bytes).');
  }
  if (!deps.s3Client && (!endpoint || !accessKeyId || !secretAccessKey)) {
    throw new Error(
      'Credenciais S3 (S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY) não configuradas no .env.'
    );
  }

  const pgEnv = buildPgDumpEnv(databaseUrl, process.env);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const tmpDumpPath = path.join(os.tmpdir(), `sorlivia-${timestamp}.dump`);
  const pgDumpArgs = ['--format=custom', '--no-owner', '--no-acl', '-f', tmpDumpPath];

  try {
    try {
      if (deps.execPgDump) {
        await deps.execPgDump(pgDumpArgs, pgEnv);
      } else {
        await execFileAsync('pg_dump', pgDumpArgs, { env: pgEnv });
      }
    } catch (error) {
      const err = error as { stderr?: string; message?: string };
      const detail = err?.stderr?.trim() || err?.message || 'Erro desconhecido ao executar pg_dump.';
      throw new Error(`Falha ao executar pg_dump: ${sanitizeBackupErrorMessage(detail)}`);
    }

    const rawDump = await fs.readFile(tmpDumpPath);
    const key = Buffer.from(encryptionKeyHex, 'hex');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(rawDump), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const payload = Buffer.concat([iv, authTag, encrypted]);

    const objectKey = `postgres/daily/sorlivia-${timestamp}.dump.enc`;
    const s3 =
      deps.s3Client ??
      new S3Client({
        region,
        endpoint,
        forcePathStyle,
        credentials: { accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! }
      });

    await ensureS3BucketExists(s3, bucket);

    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        Body: payload,
        ContentType: 'application/octet-stream'
      })
    );

    return { objectKey, bytes: payload.byteLength };
  } finally {
    await fs.rm(tmpDumpPath, { force: true }).catch(() => undefined);
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]).endsWith(path.join('Scripts', 'runDailyBackup.ts'));

if (isDirectExecution) {
  runEncryptedDailyBackup()
    .then((result) => {
      console.log(`Backup criptografado enviado ao storage S3: ${result.objectKey} (${result.bytes} bytes)`);
    })
    .catch((err) => {
      const message = err instanceof Error ? sanitizeBackupErrorMessage(err.message) : String(err);
      console.error('Falha no backup diário:', message);
      process.exit(1);
    });
}
