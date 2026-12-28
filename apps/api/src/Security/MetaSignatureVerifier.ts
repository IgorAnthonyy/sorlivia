import crypto from 'node:crypto';

export class MetaSignatureVerifier {
  public verify(rawBody: Buffer, signatureHeader: string | undefined, appSecret: string): boolean {
    if (!signatureHeader || !appSecret) {
      return false;
    }

    const prefix = 'sha256=';
    if (!signatureHeader.startsWith(prefix)) {
      return false;
    }

    const receivedHex = signatureHeader.slice(prefix.length);
    const expectedHex = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');

    const receivedBuffer = Buffer.from(receivedHex, 'hex');
    const expectedBuffer = Buffer.from(expectedHex, 'hex');

    if (receivedBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
  }
}
