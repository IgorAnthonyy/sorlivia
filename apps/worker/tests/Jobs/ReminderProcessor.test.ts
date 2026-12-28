import { PhoneCryptoService } from '@sorlivia/adapters';
import type { WhatsappPort } from '@sorlivia/core';
import {
  appointments,
  auditEvents,
  clinics,
  conversations,
  messages,
  patients,
  professionals,
  type SorliviaDb
} from '@sorlivia/db';
import type { Job } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import { ReminderProcessor, type ReminderJobData } from '../../src/Jobs/ReminderProcessor.js';

function createReminderTestFixture(overrides?: {
  appointmentStatus?: string;
  reminder24hSentAt?: Date | null;
  reminder2hSentAt?: Date | null;
  patientOptOut?: boolean;
  aiPaused?: boolean;
}) {
  const phoneCrypto = new PhoneCryptoService(
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
  );
  const fixedNow = new Date('2026-12-28T13:00:00.000Z');

  const apptRow = {
    id: 'appt-1',
    clinicId: 'clinic-1',
    professionalId: 'prof-1',
    patientId: 'pat-1',
    specialty: 'Implantes',
    startsAt: new Date('2026-12-29T13:00:00.000Z'),
    endsAt: new Date('2026-12-29T13:45:00.000Z'),
    status: overrides?.appointmentStatus ?? 'CONFIRMADO',
    reminder24hSentAt: overrides?.reminder24hSentAt ?? null,
    reminder2hSentAt: overrides?.reminder2hSentAt ?? null
  };

  const clinicRow = {
    id: 'clinic-1',
    name: 'Clínica Sorlivia Demo',
    timezone: 'America/Sao_Paulo',
    metaPhoneNumberId: 'meta-phone-123'
  };

  const patientRow = {
    id: 'pat-1',
    fullName: 'Maria Silva',
    phoneEncrypted: phoneCrypto.encryptPhone('5511988887777'),
    optOut: overrides?.patientOptOut ?? false
  };

  const profRow = {
    id: 'prof-1',
    name: 'Dr. Carlos Mendes'
  };

  const convRow = {
    id: 'conv-1',
    clinicId: 'clinic-1',
    patientId: 'pat-1',
    state: 'AGENDADO',
    aiPaused: overrides?.aiPaused ?? false
  };

  const insertedMessages: Array<Record<string, unknown>> = [];
  const insertedAudits: Array<Record<string, unknown>> = [];
  const updatedConversations: Array<Record<string, unknown>> = [];
  const updatedAppointments: Array<Record<string, unknown>> = [];

  const fakeDb = {
    select: vi.fn().mockReturnValue({
      from: vi.fn((table: unknown) => ({
        where: vi.fn().mockReturnValue({
          orderBy: vi.fn().mockReturnValue({
            limit: vi.fn().mockImplementation(async () => {
              if (table === conversations) return [convRow];
              return [];
            })
          }),
          limit: vi.fn().mockImplementation(async () => {
            if (table === appointments) return [apptRow];
            if (table === clinics) return [clinicRow];
            if (table === patients) return [patientRow];
            if (table === professionals) return [profRow];
            return [];
          })
        })
      }))
    }),
    insert: vi.fn((table: unknown) => ({
      values: vi.fn().mockImplementation(async (vals: Record<string, unknown>) => {
        if (table === messages) insertedMessages.push(vals);
        if (table === auditEvents) insertedAudits.push(vals);
        return [];
      })
    })),
    update: vi.fn((table: unknown) => ({
      set: vi.fn((vals: Record<string, unknown>) => ({
        where: vi.fn().mockImplementation(async () => {
          if (table === conversations) updatedConversations.push(vals);
          if (table === appointments) updatedAppointments.push(vals);
          return [];
        })
      }))
    }))
  } as unknown as SorliviaDb;

  const whatsapp: WhatsappPort = {
    sendTextMessage: vi.fn().mockResolvedValue({ wamid: 'wamid-sim-1' }),
    sendUtilityTemplate: vi.fn().mockResolvedValue({ wamid: 'wamid-meta-1' }),
    downloadMedia: vi.fn()
  };

  return {
    fakeDb,
    whatsapp,
    phoneCrypto,
    fixedNow,
    insertedMessages,
    insertedAudits,
    updatedConversations,
    updatedAppointments
  };
}

describe('ReminderProcessor', () => {
  it('envia lembrete 24h real em modo simulator, grava mensagem/auditoria e atualiza conversa e reminder24hSentAt', async () => {
    const f = createReminderTestFixture();
    const processor = new ReminderProcessor({
      db: f.fakeDb,
      whatsapp: f.whatsapp,
      phoneCrypto: f.phoneCrypto,
      whatsappProvider: 'simulator',
      nowFn: () => f.fixedNow
    });

    const result = await processor.handle({
      data: { clinicId: 'clinic-1', appointmentId: 'appt-1', kind: 'REMINDER_24H' }
    } as Job<ReminderJobData>);

    expect(result).toEqual({ sent: true, wamid: 'wamid-sim-1' });
    expect(f.whatsapp.sendTextMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        clinicId: 'clinic-1',
        recipientPhone: '5511988887777',
        text: expect.stringContaining('29/12/2026 às 10:00')
      })
    );
    expect(f.insertedMessages).toHaveLength(1);
    expect(f.insertedMessages[0]).toMatchObject({
      direction: 'OUTBOUND',
      author: 'SYSTEM',
      wamid: 'wamid-sim-1'
    });
    expect(f.updatedConversations).toEqual([{ state: 'LEMBRETE_PENDENTE', updatedAt: f.fixedNow }]);
    expect(f.updatedAppointments).toEqual([{ reminder24hSentAt: f.fixedNow, updatedAt: f.fixedNow }]);
    expect(f.insertedAudits[0]).toMatchObject({
      actorType: 'SYSTEM',
      actorId: 'worker-reminders',
      action: 'REMINDER_24H_SENT',
      targetId: 'appt-1'
    });
  });

  it('envia template de utilidade sorlivia_lembrete_consulta em modo meta para REMINDER_2H', async () => {
    const f = createReminderTestFixture();
    const processor = new ReminderProcessor({
      db: f.fakeDb,
      whatsapp: f.whatsapp,
      phoneCrypto: f.phoneCrypto,
      whatsappProvider: 'meta',
      nowFn: () => f.fixedNow
    });

    const result = await processor.handle({
      data: { clinicId: 'clinic-1', appointmentId: 'appt-1', kind: 'REMINDER_2H' }
    } as Job<ReminderJobData>);

    expect(result).toEqual({ sent: true, wamid: 'wamid-meta-1' });
    expect(f.whatsapp.sendUtilityTemplate).toHaveBeenCalledWith({
      clinicId: 'clinic-1',
      phoneNumberId: 'meta-phone-123',
      recipientPhone: '5511988887777',
      templateName: 'sorlivia_lembrete_consulta',
      languageCode: 'pt_BR',
      bodyParameters: [
        'Maria',
        'Clínica Sorlivia Demo',
        'Implantes',
        'Dr. Carlos Mendes',
        '29/12/2026',
        '10:00'
      ]
    });
    expect(f.updatedAppointments).toEqual([{ reminder2hSentAt: f.fixedNow, updatedAt: f.fixedNow }]);
    expect(f.insertedAudits[0]).toMatchObject({ action: 'REMINDER_2H_SENT' });
  });

  it('respeita optOut, status CANCELADO e idempotência quando lembrete já foi enviado', async () => {
    const optOutFixture = createReminderTestFixture({ patientOptOut: true });
    const p1 = new ReminderProcessor({
      db: optOutFixture.fakeDb,
      whatsapp: optOutFixture.whatsapp,
      phoneCrypto: optOutFixture.phoneCrypto,
      whatsappProvider: 'simulator'
    });
    const res1 = await p1.handle({
      data: { clinicId: 'clinic-1', appointmentId: 'appt-1', kind: 'REMINDER_24H' }
    } as Job<ReminderJobData>);
    expect(res1).toEqual({ sent: false, reason: 'opt_out_or_missing' });
    expect(optOutFixture.whatsapp.sendTextMessage).not.toHaveBeenCalled();

    const cancelledFixture = createReminderTestFixture({ appointmentStatus: 'CANCELADO' });
    const p2 = new ReminderProcessor({
      db: cancelledFixture.fakeDb,
      whatsapp: cancelledFixture.whatsapp,
      phoneCrypto: cancelledFixture.phoneCrypto,
      whatsappProvider: 'simulator'
    });
    const res2 = await p2.handle({
      data: { clinicId: 'clinic-1', appointmentId: 'appt-1', kind: 'REMINDER_24H' }
    } as Job<ReminderJobData>);
    expect(res2).toEqual({ sent: false, reason: 'not_confirmed' });

    const alreadySentFixture = createReminderTestFixture({ reminder24hSentAt: new Date() });
    const p3 = new ReminderProcessor({
      db: alreadySentFixture.fakeDb,
      whatsapp: alreadySentFixture.whatsapp,
      phoneCrypto: alreadySentFixture.phoneCrypto,
      whatsappProvider: 'simulator'
    });
    const res3 = await p3.handle({
      data: { clinicId: 'clinic-1', appointmentId: 'appt-1', kind: 'REMINDER_24H' }
    } as Job<ReminderJobData>);
    expect(res3).toEqual({ sent: false, reason: 'already_sent' });
  });
});
