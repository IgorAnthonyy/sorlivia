import crypto from 'node:crypto';

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/userinfo.email'
].join(' ');

export interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

export interface GoogleOAuthClientConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  stateSecret: string;
  fetchFn: typeof fetch;
}

export class GoogleOAuthClient {
  constructor(private readonly config: GoogleOAuthClientConfig) {}

  public isConfigured(): boolean {
    return Boolean(this.config.clientId && this.config.clientSecret);
  }

  public getAuthUrl(clinicId: string): string {
    if (!this.isConfigured()) {
      throw new Error(
        'Google Agenda OAuth não está configurado no servidor. Defina GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no .env.'
      );
    }

    const state = this.signState(clinicId);
    const params = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      response_type: 'code',
      scope: GOOGLE_SCOPES,
      access_type: 'offline',
      prompt: 'consent',
      state
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  public signState(clinicId: string): string {
    const payload = Buffer.from(
      JSON.stringify({ clinicId, exp: Date.now() + 15 * 60_000 }),
      'utf8'
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.config.stateSecret)
      .update(payload)
      .digest('base64url');
    return `${payload}.${sig}`;
  }

  public verifyState(state: string): string {
    const parts = state.split('.');
    if (parts.length !== 2) {
      throw new Error('Parâmetro state OAuth inválido.');
    }
    const [payload, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.config.stateSecret)
      .update(payload)
      .digest('base64url');

    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new Error('Assinatura do state OAuth inválida.');
    }

    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      clinicId?: string;
      exp?: number;
    };
    if (!parsed.clinicId || !parsed.exp || parsed.exp < Date.now()) {
      throw new Error('Sessão de conexão com o Google expirada. Tente novamente.');
    }
    return parsed.clinicId;
  }

  public async exchangeCodeForTokens(code: string): Promise<GoogleTokenResponse> {
    const tokenRes = await this.config.fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        redirect_uri: this.config.redirectUri,
        grant_type: 'authorization_code'
      }).toString()
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(
        `Falha ao trocar código OAuth do Google: ${tokenJson.error_description ?? tokenJson.error ?? tokenRes.status}`
      );
    }

    const grantedScopes = (tokenJson.scope ?? '').split(/\s+/).filter(Boolean);
    if (!grantedScopes.includes('https://www.googleapis.com/auth/calendar.events')) {
      throw new Error(
        'Você precisa marcar as caixas de permissão do Google Agenda na tela do Google para permitir a sincronização. Tente conectar novamente e clique em Selecionar tudo.'
      );
    }

    return tokenJson;
  }

  public async fetchUserEmail(accessToken: string): Promise<string | null> {
    try {
      const userInfoRes = await this.config.fetchFn(
        'https://www.googleapis.com/oauth2/v2/userinfo',
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (userInfoRes.ok) {
        const info = (await userInfoRes.json()) as { email?: string };
        return info.email ?? null;
      }
      return null;
    } catch {
      return null;
    }
  }

  public async refreshAccessToken(refreshToken: string): Promise<GoogleTokenResponse | null> {
    if (!this.isConfigured()) {
      return null;
    }

    const refreshRes = await this.config.fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token'
      }).toString()
    });

    const refreshed = (await refreshRes.json().catch(() => ({}))) as GoogleTokenResponse;
    if (!refreshRes.ok || !refreshed.access_token) {
      return null;
    }
    return refreshed;
  }
}
