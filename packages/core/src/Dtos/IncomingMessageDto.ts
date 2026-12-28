export interface IncomingMessageDto {
  clinicId: string;
  conversationId: string;
  wamid: string;
  kind: 'text' | 'audio' | 'image' | 'document';
  text?: string;
  mediaKey?: string;
  receivedAtIso: string;
  aiPaused: boolean;
}
