import crypto from 'node:crypto';

export class PhoneCryptoService {
  private readonly key: Buffer;

  constructor(hexKey?: string) {
    const normalized =
      hexKey && /^[0-9a-fA-F]{64}$/.test(hexKey)
        ? hexKey
        : crypto.createHash('sha256').update('sorlivia-dev-fallback-key').digest('hex');
    this.key = Buffer.from(normalized, 'hex');
  }

  public normalizePhone(rawPhone: string): string {
    return rawPhone.replace(/\D/g, '');
  }

  public hashPhone(clinicId: string, rawPhone: string): string {
    const normalized = this.normalizePhone(rawPhone);
    return crypto.createHash('sha256').update(`${clinicId}:${normalized}`).digest('hex');
  }

  public encryptPhone(rawPhone: string): string {
    const normalized = this.normalizePhone(rawPhone);
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const encrypted = Buffer.concat([cipher.update(normalized, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  public decryptPhone(ciphertext: string): string {
    const parts = ciphertext.split(':');
    if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
      throw new Error('Formato de telefone criptografado inválido.');
    }
    const [ivHex, authTagHex, encryptedHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.key,
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedHex, 'hex')),
      decipher.final()
    ]);
    return decrypted.toString('utf8');
  }
}
