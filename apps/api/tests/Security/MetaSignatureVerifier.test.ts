import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { MetaSignatureVerifier } from '../../src/Security/MetaSignatureVerifier.js';

describe('MetaSignatureVerifier', () => {
  const verifier = new MetaSignatureVerifier();
  const secret = 'sorlivia-test-secret';

  it('valida corretamente assinatura HMAC sha256 sobre rawBody', () => {
    const rawBody = Buffer.from(JSON.stringify({ object: 'whatsapp_business_account' }), 'utf8');
    const signature = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;

    expect(verifier.verify(rawBody, signature, secret)).toBe(true);
  });

  it('rejeita assinatura adulterada ou ausente', () => {
    const rawBody = Buffer.from('{"hello":"world"}', 'utf8');

    expect(verifier.verify(rawBody, undefined, secret)).toBe(false);
    expect(verifier.verify(rawBody, 'sha256=deadbeef', secret)).toBe(false);
  });
});
