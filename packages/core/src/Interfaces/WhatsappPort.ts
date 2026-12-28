export interface WhatsappPort {
  sendTextMessage(params: {
    clinicId: string;
    phoneNumberId: string;
    recipientPhone: string;
    text: string;
  }): Promise<{ wamid: string }>;

  sendUtilityTemplate(params: {
    clinicId: string;
    phoneNumberId: string;
    recipientPhone: string;
    templateName: string;
    languageCode: string;
    bodyParameters: string[];
  }): Promise<{ wamid: string }>;

  downloadMedia(params: {
    clinicId: string;
    mediaId: string;
  }): Promise<{ buffer: Buffer; mimeType: string }>;
}
