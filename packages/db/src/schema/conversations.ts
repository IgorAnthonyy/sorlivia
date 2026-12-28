import { boolean, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { clinics } from './clinics.js';
import { patients } from './patients.js';
import { conversationStateEnum, handoffPriorityEnum } from './enums.js';

export const conversations = pgTable('conversations', {
  id: uuid('id').defaultRandom().primaryKey(),
  clinicId: uuid('clinic_id')
    .notNull()
    .references(() => clinics.id, { onDelete: 'cascade' }),
  patientId: uuid('patient_id')
    .notNull()
    .references(() => patients.id, { onDelete: 'cascade' }),
  state: conversationStateEnum('state').notNull().default('NOVA_CONVERSA'),
  aiPaused: boolean('ai_paused').notNull().default(false),
  assignedHumanUserId: uuid('assigned_human_user_id'),
  handoffPriority: handoffPriorityEnum('handoff_priority'),
  handoffReason: text('handoff_reason'),
  summary: text('summary'),
  origin: text('origin').notNull().default('ORGANIC'),
  metaWindowExpiresAt: timestamp('meta_window_expires_at', { withTimezone: true }),
  lastPatientMessageAt: timestamp('last_patient_message_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});
