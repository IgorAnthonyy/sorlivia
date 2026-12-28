export const PgErrorCodes = {
  UNIQUE_VIOLATION: '23505',
  EXCLUSION_VIOLATION: '23P01'
} as const;

export function extractPgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }
  const err = error as { code?: unknown; cause?: { code?: unknown } };
  if (typeof err.code === 'string') {
    return err.code;
  }
  if (err.cause && typeof err.cause.code === 'string') {
    return err.cause.code;
  }
  return undefined;
}
