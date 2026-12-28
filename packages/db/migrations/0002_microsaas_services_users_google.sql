-- ============================================================================
-- Sorlivia — Migration 0002: Catálogo de Serviços, Usuários RBAC e Google Agenda
-- Idempotente: pode ser executada com segurança sobre um banco já migrado na 0001.
-- ============================================================================

-- 1. Catálogo de serviços com preço mínimo por clínica
CREATE TABLE IF NOT EXISTS clinic_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  min_price_cents integer NOT NULL CHECK (min_price_cents >= 0),
  duration_minutes integer NOT NULL DEFAULT 45 CHECK (duration_minutes > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS clinic_services_clinic_name_uidx
  ON clinic_services (clinic_id, lower(name));

CREATE INDEX IF NOT EXISTS clinic_services_clinic_active_idx
  ON clinic_services (clinic_id, active);

-- 2. Usuários do painel Micro-SaaS (Gestor Sorlivia vs Gestor de Clínica)
CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('SORLIVIA_ADMIN', 'CLINIC_MANAGER')),
  clinic_id uuid REFERENCES clinics(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_users_clinic_role_chk CHECK (
    (role = 'SORLIVIA_ADMIN' AND clinic_id IS NULL)
    OR (role = 'CLINIC_MANAGER' AND clinic_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS app_users_clinic_idx ON app_users (clinic_id);

-- 3. Integração Google Agenda OAuth por clínica (tokens criptografados AES-256-GCM)
CREATE TABLE IF NOT EXISTS clinic_google_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL UNIQUE REFERENCES clinics(id) ON DELETE CASCADE,
  google_account_email text,
  calendar_id text NOT NULL DEFAULT 'primary',
  calendar_summary text,
  access_token_encrypted text NOT NULL,
  refresh_token_encrypted text NOT NULL,
  token_expires_at timestamptz,
  sync_enabled boolean NOT NULL DEFAULT true,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Rastreamento do evento sincronizado no Google Agenda em appointments
ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS google_event_id text;

-- 5. RLS por clinic_id nas novas tabelas multi-tenant
ALTER TABLE clinic_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinic_google_integrations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'clinic_services' AND policyname = 'clinic_services_tenant_isolation'
  ) THEN
    CREATE POLICY clinic_services_tenant_isolation ON clinic_services
      USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'clinic_google_integrations' AND policyname = 'clinic_google_integrations_tenant_isolation'
  ) THEN
    CREATE POLICY clinic_google_integrations_tenant_isolation ON clinic_google_integrations
      USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);
  END IF;
END $$;
