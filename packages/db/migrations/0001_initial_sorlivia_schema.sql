-- =============================================================================
-- SORLIVIA - Migration Inicial (0001)
-- - Habilita extensões pgcrypto e btree_gist
-- - Cria as 7 entidades essenciais + availability_rules + schedule_blocks
-- - Aplica Exclusion Constraint contra double booking em HOLD/CONFIRMADO
-- - Habilita Row-Level Security (RLS) isolando todas as clínicas por clinic_id
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Enums
DO $$ BEGIN
  CREATE TYPE conversation_state AS ENUM (
    'NOVA_CONVERSA', 'QUALIFICACAO', 'APRESENTACAO_AVALIACAO',
    'SELECAO_HORARIO', 'CONFIRMACAO_DADOS', 'AGENDADO',
    'LEMBRETE_PENDENTE', 'REAGENDAMENTO', 'TRANSBORDO_HUMANO',
    'EM_ATENDIMENTO_HUMANO', 'ENCERRADO_INATIVIDADE', 'FORA_DE_ESCOPO', 'OPT_OUT'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE handoff_priority AS ENUM ('P0', 'P1', 'P2');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE message_direction AS ENUM ('INBOUND', 'OUTBOUND');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE message_author AS ENUM ('PATIENT', 'AI', 'HUMAN', 'SYSTEM');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE message_type AS ENUM ('TEXT', 'AUDIO', 'IMAGE', 'DOCUMENT', 'TEMPLATE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE appointment_status AS ENUM ('HOLD', 'CONFIRMADO', 'CANCELADO', 'NO_SHOW');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. clinics
CREATE TABLE IF NOT EXISTS clinics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  technical_responsible_name text NOT NULL,
  technical_responsible_cro text NOT NULL,
  evaluation_price_cents integer NOT NULL,
  evaluation_policy_text text NOT NULL,
  timezone text NOT NULL DEFAULT 'America/Sao_Paulo',
  business_hours_json jsonb NOT NULL,
  emergency_phone text,
  meta_phone_number_id text UNIQUE,
  meta_waba_id text,
  meta_access_token_encrypted text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. professionals
CREATE TABLE IF NOT EXISTS professionals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name text NOT NULL,
  cro text NOT NULL,
  specialties text[] NOT NULL,
  default_evaluation_minutes integer NOT NULL DEFAULT 45,
  calendar_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  calendar_mirror_enabled boolean NOT NULL DEFAULT true,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Regras de disponibilidade por profissional
CREATE TABLE IF NOT EXISTS availability_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES professionals(id) ON DELETE CASCADE,
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time_local time NOT NULL,
  end_time_local time NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time_local > start_time_local)
);

-- Bloqueios pontuais (almoço, férias, folgas)
CREATE TABLE IF NOT EXISTS schedule_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES professionals(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

-- 3. patients
CREATE TABLE IF NOT EXISTS patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  full_name text,
  phone_encrypted text NOT NULL,
  phone_hash text NOT NULL,
  lgpd_notice_shown_at timestamptz,
  opt_out boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS patients_clinic_phone_hash_uidx
  ON patients (clinic_id, phone_hash);

-- 4. conversations
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  state conversation_state NOT NULL DEFAULT 'NOVA_CONVERSA',
  ai_paused boolean NOT NULL DEFAULT false,
  assigned_human_user_id uuid,
  handoff_priority handoff_priority,
  handoff_reason text,
  summary text,
  origin text NOT NULL DEFAULT 'ORGANIC',
  meta_window_expires_at timestamptz,
  last_patient_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. messages
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  wamid text,
  direction message_direction NOT NULL,
  author message_author NOT NULL,
  type message_type NOT NULL,
  content_text text,
  media_storage_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS messages_clinic_wamid_uidx
  ON messages (clinic_id, wamid)
  WHERE wamid IS NOT NULL;

-- 6. appointments + Trava física contra Double Booking (Exclusion Constraint)
CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL REFERENCES professionals(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  specialty text NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status appointment_status NOT NULL DEFAULT 'HOLD',
  hold_expires_at timestamptz,
  reminder_24h_sent_at timestamptz,
  reminder_2h_sent_at timestamptz,
  external_calendar_id text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CONSTRAINT appointments_no_overlap_active EXCLUDE USING gist (
    professional_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status IN ('HOLD', 'CONFIRMADO'))
);

-- 7. audit_events (trilha imutável LGPD)
CREATE TABLE IF NOT EXISTS audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  actor_type text NOT NULL,
  actor_id text NOT NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =============================================================================
-- Row-Level Security (RLS) por clinic_id (compatível com JWT claims do Supabase)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.current_clinic_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'clinic_id', '')::uuid;
$$;

ALTER TABLE clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE professionals ENABLE ROW LEVEL SECURITY;
ALTER TABLE availability_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS clinics_tenant_isolation ON clinics;
CREATE POLICY clinics_tenant_isolation ON clinics
  USING (id = public.current_clinic_id());

DROP POLICY IF EXISTS professionals_tenant_isolation ON professionals;
CREATE POLICY professionals_tenant_isolation ON professionals
  USING (clinic_id = public.current_clinic_id());

DROP POLICY IF EXISTS availability_rules_tenant_isolation ON availability_rules;
CREATE POLICY availability_rules_tenant_isolation ON availability_rules
  USING (clinic_id = public.current_clinic_id());

DROP POLICY IF EXISTS schedule_blocks_tenant_isolation ON schedule_blocks;
CREATE POLICY schedule_blocks_tenant_isolation ON schedule_blocks
  USING (clinic_id = public.current_clinic_id());

DROP POLICY IF EXISTS patients_tenant_isolation ON patients;
CREATE POLICY patients_tenant_isolation ON patients
  USING (clinic_id = public.current_clinic_id());

DROP POLICY IF EXISTS conversations_tenant_isolation ON conversations;
CREATE POLICY conversations_tenant_isolation ON conversations
  USING (clinic_id = public.current_clinic_id());

DROP POLICY IF EXISTS messages_tenant_isolation ON messages;
CREATE POLICY messages_tenant_isolation ON messages
  USING (clinic_id = public.current_clinic_id());

DROP POLICY IF EXISTS appointments_tenant_isolation ON appointments;
CREATE POLICY appointments_tenant_isolation ON appointments
  USING (clinic_id = public.current_clinic_id());

DROP POLICY IF EXISTS audit_events_tenant_isolation ON audit_events;
CREATE POLICY audit_events_tenant_isolation ON audit_events
  USING (clinic_id = public.current_clinic_id());
