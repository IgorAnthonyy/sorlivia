import crypto from 'node:crypto';
import type { WhatsappPort } from '@sorlivia/core';

export class SimulatedWhatsappAdapter implements WhatsappPort {
  public async sendTextMessage(_params: {
    clinicId: string;
    phoneNumberId: string;
    recipientPhone: string;
    text: string;
  }): Promise<{ wamid: string }> {
    return { wamid: `sim_out_${crypto.randomUUID()}` };
  }

  public async sendUtilityTemplate(_params: {
    clinicId: string;
    phoneNumberId: string;
    recipientPhone: string;
    templateName: string;
    languageCode: string;
    bodyParameters: string[];
  }): Promise<{ wamid: string }> {
    return { wamid: `sim_tpl_${crypto.randomUUID()}` };
  }

  public async downloadMedia(_params: {
    clinicId: string;
    mediaId: string;
  }): Promise<{ buffer: Buffer; mimeType: string }> {
    return {
      buffer: Buffer.alloc(0),
      mimeType: 'application/octet-stream'
    };
  }
}
