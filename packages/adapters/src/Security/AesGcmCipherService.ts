import crypto from 'node:crypto';

const DEV_FALLBACK_SEED = 'sorlivia-dev-fallback-key';
const HEX_64_REGEX = /^[0-9a-fA-F]{64}$/;

export interface AesGcmCipherOptions {
  hexKey?: string;
  nodeEnv?: string;
  envVarName?: string;
}

export class AesGcmCipherService {
  private readonly key: Buffer;
  private readonly keyHex: string;

  constructor(options: AesGcmCipherOptions = {}) {
    const env = (options.nodeEnv ?? process.env.NODE_ENV ?? 'development').trim().toLowerCase();
    const rawHex = options.hexKey?.trim();
    const hasValidHex = Boolean(rawHex && HEX_64_REGEX.test(rawHex));

    if (!hasValidHex && env === 'production') {
      const varName = options.envVarName ?? 'PII_ENCRYPTION_KEY_HEX';
      throw new Error(
        `Chave criptográfica ${varName} ausente ou inválida (esperado 64 caracteres hexadecimais em produção).`
      );
    }

    this.keyHex = hasValidHex
      ? rawHex!
      : crypto.createHash('sha256').update(DEV_FALLBACK_SEED).digest('hex');
    this.key = Buffer.from(this.keyHex, 'hex');
  }

  public getKeyHex(): string {
    return this.keyHex;
  }

  public encrypt(plaintext: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  public decrypt(ciphertext: string, invalidFormatMessage = 'Formato criptografado inválido.'): string {
    const parts = ciphertext.split(':');
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
      throw new Error(invalidFormatMessage);
    }
    const [ivHex, authTagHex, encryptedHex] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedHex, 'hex')),
      decipher.final()
    ]);
    return decrypted.toString('utf8');
  }
}
