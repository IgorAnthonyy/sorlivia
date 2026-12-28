export interface MetaInboundMessageJob {
  phoneNumberId: string;
  wamid: string;
  fromPhone: string;
  messageType: string;
  textBody?: string;
  mediaId?: string;
  timestamp: string;
  rawMessage: Record<string, unknown>;
}

export interface WebhookQueuePublisher {
  enqueueInboundMessage(job: MetaInboundMessageJob): Promise<void>;
}
