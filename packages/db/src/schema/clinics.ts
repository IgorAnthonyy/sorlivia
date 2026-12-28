import { integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const clinics = pgTable('clinics', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  technicalResponsibleName: text('technical_responsible_name').notNull(),
  technicalResponsibleCro: text('technical_responsible_cro').notNull(),
  evaluationPriceCents: integer('evaluation_price_cents').notNull(),
  evaluationPolicyText: text('evaluation_policy_text').notNull(),
  timezone: text('timezone').notNull().default('America/Sao_Paulo'),
  businessHoursJson: jsonb('business_hours_json').notNull(),
  emergencyPhone: text('emergency_phone'),
  metaPhoneNumberId: text('meta_phone_number_id').unique(),
  metaWabaId: text('meta_waba_id'),
  metaAccessTokenEncrypted: text('meta_access_token_encrypted'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});
