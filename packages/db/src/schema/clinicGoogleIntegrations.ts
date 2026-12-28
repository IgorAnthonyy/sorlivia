import { boolean, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { clinics } from './clinics.js';

export const clinicGoogleIntegrations = pgTable('clinic_google_integrations', {
  id: uuid('id').defaultRandom().primaryKey(),
  clinicId: uuid('clinic_id')
    .notNull()
    .unique()
    .references(() => clinics.id, { onDelete: 'cascade' }),
  googleAccountEmail: text('google_account_email'),
  calendarId: text('calendar_id').notNull().default('primary'),
  calendarSummary: text('calendar_summary'),
  accessTokenEncrypted: text('access_token_encrypted').notNull(),
  refreshTokenEncrypted: text('refresh_token_encrypted').notNull(),
  tokenExpiresAt: timestamp('token_expires_at', { withTimezone: true }),
  syncEnabled: boolean('sync_enabled').notNull().default(true),
  lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});
