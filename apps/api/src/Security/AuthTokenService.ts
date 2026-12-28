import crypto from 'node:crypto';
import { DEFAULT_AUTH_TOKEN_TTL_SECONDS } from '@sorlivia/core';
import type { AuthUserClaims } from '../Dtos/AuthUserDto.js';

interface TokenPayload extends AuthUserClaims {
  iat: number;
  exp: number;
}

export class AuthTokenService {
  private readonly secret: string;

  constructor(secret?: string, nodeEnv?: string) {
    const env = (nodeEnv ?? process.env.NODE_ENV ?? 'development').trim().toLowerCase();
    const resolved = (
      secret ??
      process.env.AUTH_SECRET ??
      process.env.PII_ENCRYPTION_KEY_HEX ??
      ''
    ).trim();

    if (!resolved && env === 'production') {
      throw new Error('Segredo AUTH_SECRET ausente em produção.');
    }

    this.secret = resolved || 'sorlivia-dev-auth-secret';
  }

  public signToken(claims: AuthUserClaims, ttlSeconds = DEFAULT_AUTH_TOKEN_TTL_SECONDS): string {
    const nowSec = Math.floor(Date.now() / 1000);
    const payload: TokenPayload = {
      ...claims,
      iat: nowSec,
      exp: nowSec + ttlSeconds
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const signature = crypto
      .createHmac('sha256', this.secret)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${signature}`;
  }

  public verifyToken(token: string): AuthUserClaims | null {
    const parts = token.split('.');
    if (parts.length !== 2) {
      return null;
    }
    const [encoded, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.secret)
      .update(encoded)
      .digest('base64url');

    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    try {
      const parsed = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8')
      ) as Partial<TokenPayload>;

      if (
        !parsed.userId ||
        !parsed.email ||
        !parsed.fullName ||
        (parsed.role !== 'SORLIVIA_ADMIN' && parsed.role !== 'CLINIC_MANAGER') ||
        typeof parsed.exp !== 'number' ||
        parsed.exp < Math.floor(Date.now() / 1000)
      ) {
        return null;
      }

      return {
        userId: parsed.userId,
        email: parsed.email,
        fullName: parsed.fullName,
        role: parsed.role,
        clinicId: parsed.clinicId ?? null
      };
    } catch {
      return null;
    }
  }
}
