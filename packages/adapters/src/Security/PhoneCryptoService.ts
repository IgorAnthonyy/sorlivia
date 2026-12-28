import crypto from 'node:crypto';
import { PhoneNumber } from '@sorlivia/core';
import { AesGcmCipherService } from './AesGcmCipherService.js';

export class PhoneCryptoService {
  private readonly cipher: AesGcmCipherService;

  constructor(hexKey?: string, nodeEnv?: string) {
    this.cipher = new AesGcmCipherService({
      hexKey,
      nodeEnv,
      envVarName: 'PII_ENCRYPTION_KEY_HEX'
    });
  }

  public normalizePhone(rawPhone: string): string {
    return PhoneNumber.normalize(rawPhone);
  }

  public hashPhone(clinicId: string, rawPhone: string): string {
    const normalized = this.normalizePhone(rawPhone);
    return crypto.createHash('sha256').update(`${clinicId}:${normalized}`).digest('hex');
  }

  public encryptPhone(rawPhone: string): string {
    return this.cipher.encrypt(this.normalizePhone(rawPhone));
  }

  public decryptPhone(ciphertext: string): string {
    return this.cipher.decrypt(ciphertext, 'Formato de telefone criptografado inválido.');
  }
}
