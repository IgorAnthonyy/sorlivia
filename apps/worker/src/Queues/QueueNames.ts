export const QUEUE_NAMES = {
  WEBHOOK_INGEST: 'sorlivia-webhook-ingest',
  DEBOUNCE_DISPATCH: 'sorlivia-debounce-dispatch',
  HOLD_EXPIRATION: 'sorlivia-hold-expiration',
  REMINDERS: 'sorlivia-reminders',
  DAILY_BACKUP: 'sorlivia-daily-backup',
  AI_AUTO_RELEASE: 'sorlivia-ai-auto-release',
  GOOGLE_CALENDAR_SYNC: 'sorlivia-google-calendar-sync'
} as const;
