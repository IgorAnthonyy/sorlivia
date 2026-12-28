import { pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { clinics } from './clinics.js';
import { conversations } from './conversations.js';
import { messageAuthorEnum, messageDirectionEnum, messageTypeEnum } from './enums.js';

export const messages = pgTable(
  'messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'cascade' }),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    wamid: text('wamid'),
    direction: messageDirectionEnum('direction').notNull(),
    author: messageAuthorEnum('author').notNull(),
    type: messageTypeEnum('type').notNull(),
    contentText: text('content_text'),
    mediaStorageKey: text('media_storage_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [uniqueIndex('messages_clinic_wamid_uidx').on(table.clinicId, table.wamid)]
);
