import type { SorliviaDb } from '@sorlivia/db';
import type { AppointmentJobSchedulerPort, WhatsappPort } from '@sorlivia/core';
import { GoogleCalendarService } from '../Calendar/GoogleCalendarService.js';
import { InternalCalendarAdapter } from '../Calendar/InternalCalendarAdapter.js';
import { OpenAiLlmAdapter } from '../Llm/OpenAiLlmAdapter.js';
import { ConversationPipelineService } from '../Pipeline/ConversationPipelineService.js';
import { BullMqAppointmentScheduler } from '../Queue/BullMqAppointmentScheduler.js';
import { PhoneCryptoService } from '../Security/PhoneCryptoService.js';
import { S3MediaVaultAdapter } from '../Storage/S3MediaVaultAdapter.js';
import { GroqSttAdapter } from '../Stt/GroqSttAdapter.js';
import { MetaWhatsappAdapter } from '../Whatsapp/MetaWhatsappAdapter.js';
import { SimulatedWhatsappAdapter } from '../Whatsapp/SimulatedWhatsappAdapter.js';

export interface SorliviaRuntime {
  whatsappProvider: 'simulator' | 'meta';
  jobScheduler?: AppointmentJobSchedulerPort;
  googleCalendar: GoogleCalendarService;
  calendar: InternalCalendarAdapter;
  llm: OpenAiLlmAdapter;
  stt: GroqSttAdapter;
  mediaVault: S3MediaVaultAdapter;
  whatsapp: WhatsappPort;
  phoneCrypto: PhoneCryptoService;
  pipeline: ConversationPipelineService;
}

export function createSorliviaRuntime(db: SorliviaDb): SorliviaRuntime {
  const whatsappProvider: 'simulator' | 'meta' =
    (process.env.WHATSAPP_PROVIDER ?? 'simulator').toLowerCase() === 'meta' ? 'meta' : 'simulator';

  const jobScheduler = process.env.REDIS_URL
    ? new BullMqAppointmentScheduler(process.env.REDIS_URL)
    : undefined;

  const googleCalendar = new GoogleCalendarService(db, {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI,
    encryptionKeyHex: process.env.PII_ENCRYPTION_KEY_HEX,
    stateSecret: process.env.AUTH_SECRET,
    jobScheduler
  });
  const calendar = new InternalCalendarAdapter(db, googleCalendar, jobScheduler);
  const llm = new OpenAiLlmAdapter({
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_CHAT_MODEL ?? 'gpt-4o-mini'
  });
  const stt = new GroqSttAdapter({
    groqApiKey: process.env.GROQ_API_KEY,
    groqModel: process.env.GROQ_STT_MODEL ?? 'whisper-large-v3-turbo',
    openAiApiKey: process.env.OPENAI_API_KEY,
    openAiFallbackModel: process.env.OPENAI_STT_FALLBACK_MODEL ?? 'gpt-4o-mini-transcribe'
  });
  const mediaVault = new S3MediaVaultAdapter({
    endpoint: process.env.S3_ENDPOINT ?? 'http://localhost:9000',
    region: process.env.S3_REGION ?? 'us-east-1',
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? 'rustfsadmin',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? 'rustfsadmin',
    bucket: process.env.S3_MEDIA_BUCKET ?? 'sorlivia-media-private',
    forcePathStyle: (process.env.S3_FORCE_PATH_STYLE ?? 'true').toLowerCase() === 'true'
  });
  const whatsapp: WhatsappPort =
    whatsappProvider === 'meta'
      ? new MetaWhatsappAdapter({
          accessToken: process.env.META_ACCESS_TOKEN ?? '',
          apiVersion: process.env.META_GRAPH_API_VERSION ?? 'v21.0'
        })
      : new SimulatedWhatsappAdapter();

  const phoneCrypto = new PhoneCryptoService(process.env.PII_ENCRYPTION_KEY_HEX);
  const pipeline = new ConversationPipelineService({
    db,
    calendar,
    llm,
    stt,
    mediaVault,
    whatsapp,
    phoneCrypto
  });

  return {
    whatsappProvider,
    jobScheduler,
    googleCalendar,
    calendar,
    llm,
    stt,
    mediaVault,
    whatsapp,
    phoneCrypto,
    pipeline
  };
}
