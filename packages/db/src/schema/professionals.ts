import { boolean, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { clinics } from './clinics.js';

export const professionals = pgTable('professionals', {
  id: uuid('id').defaultRandom().primaryKey(),
  clinicId: uuid('clinic_id')
    .notNull()
    .references(() => clinics.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  cro: text('cro').notNull(),
  specialties: text('specialties').array().notNull(),
  defaultEvaluationMinutes: integer('default_evaluation_minutes').notNull().default(45),
  calendarToken: uuid('calendar_token').defaultRandom().notNull().unique(),
  calendarMirrorEnabled: boolean('calendar_mirror_enabled').notNull().default(true),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});
