export interface MockConversationItem {
  id: string;
  patientName: string;
  priority: 'P0' | 'P1' | 'P2' | 'IA';
  state: string;
  aiPaused: boolean;
  reason: string;
  summary: string;
  updatedAt: string;
  messages: Array<{ author: 'PATIENT' | 'AI' | 'HUMAN'; text: string; time: string }>;
}

export interface MockProfessionalSchedule {
  id: string;
  name: string;
  cro: string;
  specialties: string[];
  icsToken: string;
  appointments: Array<{
    id: string;
    timeRange: string;
    patientDisplay: string;
    specialty: string;
    status: 'CONFIRMADO' | 'HOLD';
    reminderStatus: string;
  }>;
}

export const MOCK_CLINIC = {
  name: 'Clínica Sorlivia Demo',
  technicalResponsible: 'Dr. Carlos Mendes — CRO-SP 123456',
  evaluationPrice: 'R$ 250,00 (avaliação particular — CFO)',
  emergencyPhone: '(11) 99999-0000',
  timezone: 'America/Sao_Paulo'
};

export const MOCK_CONVERSATIONS: MockConversationItem[] = [
  {
    id: 'conv-p0-1',
    patientName: 'Roberto Almeida',
    priority: 'P0',
    state: 'TRANSBORDO_HUMANO',
    aiPaused: true,
    reason: 'Urgência clínica: dor forte + inchaço facial',
    summary:
      'Paciente relata dor aguda no molar inferior e inchaço desde a madrugada. IA acolheu, exibiu telefone de urgência e pausou imediatamente.',
    updatedAt: 'há 2 min',
    messages: [
      {
        author: 'PATIENT',
        text: 'Bom dia, estou com uma dor muito forte e o rosto inchado desde ontem à noite.',
        time: '08:42'
      },
      {
        author: 'AI',
        text: 'Sinto muito que você esteja passando por isso. Já acionei nossa equipe da Clínica Sorlivia Demo com prioridade máxima para te atender agora mesmo. Nosso telefone de urgência é (11) 99999-0000.',
        time: '08:42'
      }
    ]
  },
  {
    id: 'conv-p1-1',
    patientName: 'Fernanda Costa',
    priority: 'P1',
    state: 'TRANSBORDO_HUMANO',
    aiPaused: true,
    reason: 'Envio de radiografia panorâmica (cofre R2)',
    summary:
      'Interesse em implantes com Dr. Carlos. Enviou imagem de radiografia; arquivo salvo no cofre privado R2 sem envio à IA (CFO/LGPD).',
    updatedAt: 'há 11 min',
    messages: [
      { author: 'PATIENT', text: 'Quero saber sobre implante. Posso mandar minha panorâmica?', time: '08:31' },
      { author: 'PATIENT', text: '[Imagem clínica salva no cofre privado R2 — URL 60s]', time: '08:32' },
      {
        author: 'AI',
        text: 'Recebemos sua imagem com segurança. Por normas éticas da Odontologia, apenas o cirurgião-dentista avalia exames clínicos. Já encaminhei para nossa recepção.',
        time: '08:32'
      }
    ]
  },
  {
    id: 'conv-ia-1',
    patientName: 'Mariana Souza',
    priority: 'IA',
    state: 'SELECAO_HORARIO',
    aiPaused: false,
    reason: 'Fluxo normal — Lentes de Contato Dental',
    summary:
      'Aceitou avaliação particular (R$ 250,00) com Dra. Ana Beatriz. Pré-reserva (HOLD 15 min) ativa para quarta-feira às 14:00.',
    updatedAt: 'há 4 min',
    messages: [
      { author: 'PATIENT', text: 'Oi! Queria saber sobre lentes de contato dental com a Dra. Ana.', time: '08:36' },
      {
        author: 'AI',
        text: 'Olá! Aqui é a Clínica Sorlivia Demo (RT Dr. Carlos Mendes, CRO-SP 123456). A consulta de avaliação particular com a Dra. Ana Beatriz tem o valor de R$ 250,00. Temos horários amanhã às 09:00 ou quarta às 14:00. Qual prefere?',
        time: '08:37'
      }
    ]
  }
];

export const MOCK_PROFESSIONALS: MockProfessionalSchedule[] = [
  {
    id: 'prof-carlos',
    name: 'Dr. Carlos Mendes',
    cro: 'CRO-SP 123456',
    specialties: ['Implantes', 'Reabilitação Oral', 'Avaliação Geral'],
    icsToken: 'demo-dr-carlos-token',
    appointments: [
      {
        id: 'a1',
        timeRange: '09:00 - 09:45',
        patientDisplay: 'João S.',
        specialty: 'Avaliação Implante',
        status: 'CONFIRMADO',
        reminderStatus: '24h confirmado'
      },
      {
        id: 'a2',
        timeRange: '14:00 - 14:45',
        patientDisplay: 'Marcos T.',
        specialty: 'Reabilitação Oral',
        status: 'CONFIRMADO',
        reminderStatus: 'Lembrete 2h agendado'
      }
    ]
  },
  {
    id: 'prof-ana',
    name: 'Dra. Ana Beatriz Silva',
    cro: 'CRO-SP 654321',
    specialties: ['Estética', 'Lentes de Contato Dental', 'Clareamento'],
    icsToken: 'demo-dra-ana-token',
    appointments: [
      {
        id: 'a3',
        timeRange: '10:00 - 10:45',
        patientDisplay: 'Carla M.',
        specialty: 'Avaliação Lentes',
        status: 'CONFIRMADO',
        reminderStatus: '24h confirmado'
      },
      {
        id: 'a4',
        timeRange: '14:00 - 14:45',
        patientDisplay: 'Mariana S.',
        specialty: 'Avaliação Lentes',
        status: 'HOLD',
        reminderStatus: 'Pré-reserva expira em 12 min'
      }
    ]
  }
];
