export interface PanelInboxItem {
  id: string;
  patientName: string;
  state: string;
  aiPaused: boolean;
  handoffPriority: 'P0' | 'P1' | 'P2' | null;
  handoffReason: string | null;
  summary: string | null;
  updatedAt: string;
  messages: Array<{
    id: string;
    author: string;
    type: string;
    contentText: string | null;
    mediaStorageKey: string | null;
    createdAt: string;
  }>;
}

export interface PanelAppointmentItem {
  id: string;
  professionalId: string;
  professionalName: string;
  patientName: string;
  specialty: string;
  startsAt: string;
  endsAt: string;
  status: string;
  holdExpiresAt: string | null;
  reminder24hSentAt: string | null;
  reminder2hSentAt: string | null;
  googleEventId: string | null;
}

export interface PanelProfessionalsResponse {
  clinic: {
    id: string;
    name: string;
    technicalResponsibleName: string;
    technicalResponsibleCro: string;
    evaluationPriceCents: number;
    evaluationPolicyText: string;
    emergencyPhone: string | null;
    timezone: string;
  };
  professionals: Array<{
    id: string;
    name: string;
    cro: string;
    specialties: string[];
    defaultEvaluationMinutes: number;
    calendarToken: string;
    icsUrl: string;
    active: boolean;
  }>;
}

export interface PanelService {
  getInbox(clinicId?: string): Promise<{
    clinicId: string | null;
    clinicName: string;
    seeded: boolean;
    conversations: PanelInboxItem[];
  }>;

  takeoverConversation(conversationId: string): Promise<{ id: string; aiPaused: boolean; state: string }>;

  releaseConversation(conversationId: string): Promise<{ id: string; aiPaused: boolean; state: string }>;

  replyAsHuman(
    conversationId: string,
    text: string
  ): Promise<{ messageId: string; aiPaused: boolean }>;

  getAppointments(clinicId?: string): Promise<{
    timezone: string;
    appointments: PanelAppointmentItem[];
  }>;

  getProfessionals(publicBaseUrl: string, clinicId?: string): Promise<PanelProfessionalsResponse | null>;

  getConversationClinicId(conversationId: string): Promise<string | null>;
}
