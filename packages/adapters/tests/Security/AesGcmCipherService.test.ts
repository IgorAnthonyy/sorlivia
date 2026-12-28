import { describe, expect, it } from 'vitest';
import { AesGcmCipherService } from '../../src/Security/AesGcmCipherService.js';

describe('AesGcmCipherService', () => {
  const validHexKey = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  it('encrypts and decrypts payloads using AES-256-GCM', () => {
    const cipher = new AesGcmCipherService({ hexKey: validHexKey, nodeEnv: 'production' });
    const encrypted = cipher.encrypt('segredo-sorlivia');
    expect(encrypted).not.toContain('segredo-sorlivia');
    expect(cipher.decrypt(encrypted)).toBe('segredo-sorlivia');
  });

  it('fails fast in production when key is missing or invalid', () => {
    expect(
      () => new AesGcmCipherService({ hexKey: '', nodeEnv: 'production' })
    ).toThrow(/PII_ENCRYPTION_KEY_HEX/);

    expect(
      () => new AesGcmCipherService({ hexKey: 'short-key', nodeEnv: 'production' })
    ).toThrow(/PII_ENCRYPTION_KEY_HEX/);
  });

  it('allows development fallback outside production and rejects malformed ciphertexts', () => {
    const cipher = new AesGcmCipherService({ hexKey: undefined, nodeEnv: 'development' });
    const encrypted = cipher.encrypt('dev-value');
    expect(cipher.decrypt(encrypted)).toBe('dev-value');
    expect(() => cipher.decrypt('invalid-format')).toThrow(/Formato criptografado inválido/);
  });
});
