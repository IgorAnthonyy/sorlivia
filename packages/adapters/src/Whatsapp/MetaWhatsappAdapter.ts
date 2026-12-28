import type { WhatsappPort } from '@sorlivia/core';

export interface MetaWhatsappConfig {
  accessToken: string;
  apiVersion?: string;
  fetchFn?: typeof fetch;
}

export class MetaWhatsappAdapter implements WhatsappPort {
  private readonly accessToken: string;
  private readonly apiVersion: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: MetaWhatsappConfig) {
    this.accessToken = config.accessToken;
    this.apiVersion = config.apiVersion ?? 'v21.0';
    this.fetchFn = config.fetchFn ?? fetch;
  }

  public async sendTextMessage(params: {
    clinicId: string;
    phoneNumberId: string;
    recipientPhone: string;
    text: string;
  }): Promise<{ wamid: string }> {
    const response = await this.fetchFn(
      `https://graph.facebook.com/${this.apiVersion}/${params.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: params.recipientPhone,
          type: 'text',
          text: { body: params.text }
        })
      }
    );

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`Meta Cloud API sendTextMessage falhou (${response.status}): ${body.slice(0, 200)}`);
    }

    const data = (await response.json()) as { messages?: Array<{ id?: string }> };
    return { wamid: data.messages?.[0]?.id ?? `meta_${Date.now()}` };
  }

  public async sendUtilityTemplate(params: {
    clinicId: string;
    phoneNumberId: string;
    recipientPhone: string;
    templateName: string;
    languageCode: string;
    bodyParameters: string[];
  }): Promise<{ wamid: string }> {
    const response = await this.fetchFn(
      `https://graph.facebook.com/${this.apiVersion}/${params.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: params.recipientPhone,
          type: 'template',
          template: {
            name: params.templateName,
            language: { code: params.languageCode },
            components: [
              {
                type: 'body',
                parameters: params.bodyParameters.map((text) => ({ type: 'text', text }))
              }
            ]
          }
        })
      }
    );

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`Meta Cloud API sendUtilityTemplate falhou (${response.status}): ${body.slice(0, 200)}`);
    }

    const data = (await response.json()) as { messages?: Array<{ id?: string }> };
    return { wamid: data.messages?.[0]?.id ?? `meta_tpl_${Date.now()}` };
  }

  public async downloadMedia(params: {
    clinicId: string;
    mediaId: string;
  }): Promise<{ buffer: Buffer; mimeType: string }> {
    const metaRes = await this.fetchFn(
      `https://graph.facebook.com/${this.apiVersion}/${params.mediaId}`,
      {
        headers: { Authorization: `Bearer ${this.accessToken}` }
      }
    );

    if (!metaRes.ok) {
      throw new Error(`Falha ao consultar metadados de mídia Meta (${metaRes.status})`);
    }

    const metaData = (await metaRes.json()) as { url?: string; mime_type?: string };
    if (!metaData.url) {
      throw new Error('Meta não retornou URL temporária de download da mídia.');
    }

    const fileRes = await this.fetchFn(metaData.url, {
      headers: { Authorization: `Bearer ${this.accessToken}` }
    });

    if (!fileRes.ok) {
      throw new Error(`Falha ao baixar binário de mídia Meta (${fileRes.status})`);
    }

    const arrayBuffer = await fileRes.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType: metaData.mime_type ?? 'application/octet-stream'
    };
  }
}
