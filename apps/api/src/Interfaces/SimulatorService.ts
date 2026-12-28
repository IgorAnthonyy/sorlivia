export interface SimulatorMessageInput {
  clinicId?: string;
  phone: string;
  patientName?: string;
  kind: 'text' | 'audio' | 'image';
  text?: string;
  mediaBase64?: string;
  mimeType?: string;
}

export interface SimulatorConversationSnapshot {
  phone: string;
  patientName: string | null;
  conversationId: string | null;
  state: string;
  aiPaused: boolean;
  handoffPriority: string | null;
  handoffReason: string | null;
  summary: string | null;
  messages: Array<{
    id: string;
    direction: string;
    author: string;
    type: string;
    contentText: string | null;
    mediaStorageKey: string | null;
    createdAt: string;
  }>;
  appointments: Array<{
    id: string;
    professionalName: string;
    specialty: string;
    startsAt: string;
    endsAt: string;
    status: string;
  }>;
}

export interface SimulatorService {
  sendMessage(input: SimulatorMessageInput): Promise<{
    snapshot: SimulatorConversationSnapshot;
    transcript?: string;
    guardrailBlocked?: boolean;
  }>;

  getConversationByPhone(phone: string, clinicId?: string): Promise<SimulatorConversationSnapshot>;

  resetConversation(phone: string, clinicId?: string): Promise<{ reset: boolean }>;
}
