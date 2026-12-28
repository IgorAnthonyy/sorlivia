import { boolean, integer, pgTable, time, timestamp, uuid } from 'drizzle-orm/pg-core';
import { clinics } from './clinics.js';
import { professionals } from './professionals.js';

export const availabilityRules = pgTable('availability_rules', {
  id: uuid('id').defaultRandom().primaryKey(),
  clinicId: uuid('clinic_id')
    .notNull()
    .references(() => clinics.id, { onDelete: 'cascade' }),
  professionalId: uuid('professional_id')
    .notNull()
    .references(() => professionals.id, { onDelete: 'cascade' }),
  dayOfWeek: integer('day_of_week').notNull(),
  startTimeLocal: time('start_time_local').notNull(),
  endTimeLocal: time('end_time_local').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
});
