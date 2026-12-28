# PROJECT_CONTEXT.md — Sorlivia (Contexto Técnico para Agentes de DEV e QA)

Este documento é a referência técnica rápida e fiel ao código-fonte da **Sorlivia** para agentes de desenvolvimento e QA (`test - igor`).

> **Regras Invioláveis de Operação:**
> - **NUNCA** leia, imprima ou exponha valores reais do arquivo `.env`. Consulte apenas `.env.example`.
> - **NUNCA** derrube ou remova containers Docker em execução sem pedido explícito do usuário.
> - **Mantenha zero comentários desnecessários** no código-fonte (`.ts`/`.tsx`).
> - **SEMPRE** execute o **Protocolo Obrigatório de Limpeza Pós-Teste** (seção 7) ao encerrar qualquer teste ao vivo.

---

## 1. Identidade e Propósito da Sorlivia

A **Sorlivia** é uma plataforma **Micro-SaaS multi-clínica** de **atendimento inteligente 24h no WhatsApp (texto, áudio e foto)** e **agenda odontológica multi-profissional** para clínicas particulares (1 a 4 cadeiras), arquitetada desde a origem com conformidade **CFO** (Conselho Federal de Odontologia) e **LGPD**.

- **Canais:** Simulador WhatsApp local (`WHATSAPP_PROVIDER=simulator`) e Meta Cloud API (`WHATSAPP_PROVIDER=meta`).
- **IA e Áudio:** OpenAI (`gpt-4o-mini`) com tool calling para consulta de horários, pré-reserva (`HOLD`), confirmação (`CONFIRMADO`) e cancelamento; transcrição de áudio via Groq (`whisper-large-v3-turbo`) com fallback OpenAI (`gpt-4o-mini-transcribe`).
- **Mídia e Backups:** Cofre S3 privado (`RustFS` local via Docker ou `Cloudflare R2` em produção).

---

## 2. Mapa do Monorepo (6 Workspaces) e Comandos

| Workspace | Caminho | Responsabilidade |
| --- | --- | --- |
| `@sorlivia/core` | `packages/core` | Domínio (`AppUserRole`, Value Objects `ClinicSlug`/`TimeHHMM`/`PhoneNumber`), constantes (`Defaults`, `PgErrorCodes`), erro base (`AppError`), DTOs, Ports (`LlmPort`, `ExternalCalendarSyncPort`, `CalendarPort`, `WhatsappPort`, `SttPort`, `MediaVaultPort`, `AppointmentJobSchedulerPort`), Guardrails, máquina de estados (`ConversationOrchestrator`, `ConversationLifecyclePolicy`), cálculo puro de agenda (`SpecialtyMatcher`, `SlotAvailabilityCalculator`) e gerador `.ics`. |
| `@sorlivia/db` | `packages/db` | Schema Drizzle ORM (12 tabelas + enums, reexportando `AppUserRole` de `@sorlivia/core`), migrations SQL (`0001` e `0002`), hash de senhas e seed idempotente. |
| `@sorlivia/adapters` | `packages/adapters` | `InternalCalendarAdapter`, módulo Google Calendar (`GoogleCalendarService`, `GoogleOAuthClient`, `GoogleCalendarApiClient`, `GoogleAppointmentReconciler`), pipeline modular (`ConversationPipelineService`, `InboundMediaProcessor`, `ConversationContextBuilder`, `CalendarToolRegistry`), `OpenAiLlmAdapter`, `GroqSttAdapter`, `S3MediaVaultAdapter`, `MetaWhatsappAdapter`, `SimulatedWhatsappAdapter`, `AesGcmCipherService` (fail-fast em produção), `PhoneCryptoService` e `BullMqAppointmentScheduler`. |
| `@sorlivia/api` | `apps/api` | API Fastify (`:3001`) com error handler global (`AppError` + PG), 8 módulos de rotas (com `AdminRoutes` modularizado em 5 sub-rotas e 6 serviços/interfaces segregados sob `Services/Admin/` e `Interfaces/Admin/`), auth HMAC-SHA256 (`AuthTokenService` fail-fast em produção), RBAC, anti-IDOR e paginação SQL. |
| `@sorlivia/worker` | `apps/worker` | Worker BullMQ + Redis com 7 filas (debounce, expiração de HOLD, lembretes, destravamento silencioso da IA, sincronização reversa do Google Agenda e backup diário). |
| `@sorlivia/web` | `apps/web` | Painel Next.js App Router (`:3000`) com 15 rotas, app-shell fixo, custom hooks de estado/API/paginação (`src/hooks/`), helpers centralizados (`src/lib/formatters.ts`), subcomponentes modulares por domínio (tabelas full-width paginadas no backend, modais de criar/editar, `ConfirmDeleteModal`, `RowActionsMenu`, `FeedbackBanner`, skeleton loaders). |

### Comandos Oficiais (executar na raiz do repositório)

```powershell
nvm use 20.19.6
npm run build
npm run typecheck
npm test
npm run db:seed
docker compose up -d --build
```

- Para rebuild seletivo de containers sem derrubar o stack: `docker compose up -d --build api worker web`.
- Serviços locais no Docker: `web` (`:3000`), `api` (`:3001`), `worker`, `postgres` (`:5432`), `redis` (`:6379`), `rustfs` (`:9000` / console `:9001`).

---

## 3. Banco de Dados e Migrations (`packages/db`)

### Migrations SQL (`packages/db/migrations`)
1. `0001_initial_sorlivia_schema.sql`: estrutura core multi-clínica, extensão `btree_gist`, constraint anti-double-booking e políticas de **RLS (Row-Level Security)** por `clinic_id`.
2. `0002_microsaas_services_users_google.sql`: tabelas de Micro-SaaS (`clinic_services`, `app_users`, `clinic_google_integrations`), colunas de integração Google (`google_event_id` em `appointments`) e políticas RLS correspondentes.

### As 12 Tabelas do PostgreSQL
1. `clinics` — cadastro da clínica, responsável técnico/CRO, telefone de urgência, fuso e horários.
2. `clinic_services` — fonte única de serviços, preço mínimo (`min_price_cents`), duração e status ativo.
3. `professionals` — dentistas por clínica, CRO, `specialties` (`text[]`), duração padrão e `calendar_token` (`.ics`).
4. `availability_rules` — grade semanal por profissional (`day_of_week`, `start_time_local`, `end_time_local`).
5. `schedule_blocks` — bloqueios/feriados por clínica ou profissional específico.
6. `clinic_google_integrations` — tokens OAuth2 criptografados, `calendar_id` selecionado e status por clínica.
7. `app_users` — usuários do painel (`SORLIVIA_ADMIN` ou `CLINIC_MANAGER` vinculado a `clinic_id`).
8. `patients` — pacientes com telefone criptografado + `phone_hash` determinístico por clínica e flag `opt_out`.
9. `conversations` — estado da máquina de estados, `ai_paused`, `handoff_priority` (`P0`/`P1`/`P2`), `handoff_reason` e `last_patient_message_at`.
10. `messages` — histórico de mensagens (`INBOUND`/`OUTBOUND`, `PATIENT`/`AI`/`HUMAN`, `TEXT`/`AUDIO`/`IMAGE`, `media_storage_key`).
11. `appointments` — agendamentos (`HOLD`, `CONFIRMADO`, `CANCELADO`, `EXPIRADO`), `hold_expires_at` e `google_event_id`.
12. `audit_events` — trilha de auditoria (`actor_type`, `actor_id`, `action`, metadados).

### Garantias Físicas no Banco
- **Zero Double Booking:** Exclusion Constraint `appointments_no_overlap_active` (usando `btree_gist`) impede sobreposição de `tstzrange(starts_at, ends_at)` para o mesmo `professional_id` quando `status IN ('HOLD', 'CONFIRMADO')`.
- **Isolamento Multi-Tenant:** RLS ativo por `clinic_id` + validação explícita de escopo na camada de API.

---

## 4. Endpoints da API (`:3001`), Rotas Web (`:3000`) e Filas do Worker

### 4.1 As 15 Rotas Web (Next.js App Router — `http://localhost:3000`)

| Grupo | Rotas | Acesso |
| --- | --- | --- |
| Públicas / Legais | `/`, `/login`, `/privacidade`, `/termos`, `/cookies` | Público (sem login; `/` redireciona conforme sessão) |
| Painel Sorlivia | `/admin/clinicas`, `/admin/usuarios` | Exclusivo `SORLIVIA_ADMIN` |
| Painel da Clínica | `/clinica/[clinicId]`, `/clinica/[clinicId]/inbox`, `/clinica/[clinicId]/agenda`, `/clinica/[clinicId]/simulador`, `/clinica/[clinicId]/servicos`, `/clinica/[clinicId]/doutores`, `/clinica/[clinicId]/horarios`, `/clinica/[clinicId]/configuracoes` | `SORLIVIA_ADMIN` (qualquer clínica) ou `CLINIC_MANAGER` (apenas próprio `clinicId`; outro `clinicId` redireciona com `?denied=1`) |

### 4.2 Os 8 Módulos da API (`http://localhost:3001`)

Autenticação: header `Authorization: Bearer <token>` (HMAC-SHA256, 24h) emitido em `POST /api/auth/login`.

1. **Health (`HealthRoutes.ts`)**
   - `GET /health`
2. **Auth (`AuthRoutes.ts`)**
   - `POST /api/auth/login`
   - `GET /api/auth/me`
3. **Meta Webhook (`MetaWebhookRoutes.ts`)**
   - `GET /webhooks/meta` (verificação challenge)
   - `POST /webhooks/meta` (validação HMAC `X-Hub-Signature-256` sobre `rawBodyBuffer`)
4. **Calendar Feed `.ics` (`CalendarFeedRoutes.ts`)**
   - `GET /api/calendar-feed/:token` (feed somente leitura revogável por profissional)
5. **Admin Micro-SaaS (`AdminRoutes.ts`)** — paginação SQL real (`?page=&pageSize=`, clamped `1..100`, retorna `{ <lista>, pagination: { page, pageSize, total, totalPages } }`; sem params retorna lista completa para dropdowns) + RBAC + anti-IDOR `403`:
   - Clínicas: `GET /api/admin/clinics`, `POST /api/admin/clinics` (`SORLIVIA_ADMIN`), `PATCH /api/admin/clinics/:id`, `DELETE /api/admin/clinics/:id` (`SORLIVIA_ADMIN`)
   - Serviços: `GET /api/admin/clinics/:clinicId/services`, `POST /api/admin/clinics/:clinicId/services`, `PATCH /api/admin/services/:id`, `DELETE /api/admin/services/:id`
   - Profissionais: `GET /api/admin/clinics/:clinicId/professionals`, `POST /api/admin/clinics/:clinicId/professionals`, `PATCH /api/admin/professionals/:id`, `DELETE /api/admin/professionals/:id`, `POST /api/admin/professionals/:id/rotate-ics-token`
   - Grade Semanal: `GET /api/admin/professionals/:professionalId/availability-rules`, `POST /api/admin/professionals/:professionalId/availability-rules`, `DELETE /api/admin/availability-rules/:id`
   - Bloqueios: `GET /api/admin/clinics/:clinicId/schedule-blocks`, `POST /api/admin/clinics/:clinicId/schedule-blocks`, `DELETE /api/admin/schedule-blocks/:id`
   - Usuários (`SORLIVIA_ADMIN`): `GET /api/admin/users`, `POST /api/admin/users`, `PATCH /api/admin/users/:id`, `DELETE /api/admin/users/:id`
6. **Painel Operacional (`PanelRoutes.ts`)** — valida `clinicId` e posse da conversa `:id` (anti-IDOR):
   - `GET /api/panel/inbox?clinicId=`
   - `POST /api/panel/conversations/:id/takeover`
   - `POST /api/panel/conversations/:id/release`
   - `POST /api/panel/conversations/:id/reply`
   - `GET /api/panel/appointments?clinicId=`
   - `GET /api/panel/professionals?clinicId=`
7. **Simulador WhatsApp (`SimulatorRoutes.ts`)**:
   - `POST /api/simulator/messages` (`{ clinicId?, phone, patientName?, kind: 'text'|'audio'|'image', text?, mediaBase64?, mimeType? }`)
   - `GET /api/simulator/conversations/:phone?clinicId=`
   - `POST /api/simulator/reset` (`{ clinicId?, phone }`)
8. **Google Agenda OAuth2 (`GoogleIntegrationRoutes.ts`)**:
   - `GET /api/integrations/google/status?clinicId=`
   - `GET /api/integrations/google/auth-url?clinicId=`
   - `GET /api/integrations/google/callback`
   - `GET /api/integrations/google/calendars?clinicId=`
   - `PATCH /api/integrations/google/select-calendar`
   - `DELETE /api/integrations/google/disconnect?clinicId=`
   - `GET /api/integrations/google/events?clinicId=&from=&to=`
   - `POST /api/integrations/google/sync` (`{ clinicId? }` ou `?clinicId=` — reconcilia cancelamentos e remarcações do Google Agenda para a Sorlivia)

### 4.3 As 7 Filas do Worker (`apps/worker/src/Queues/QueueNames.ts`)

| Constante | Nome da Fila BullMQ | Função |
| --- | --- | --- |
| `WEBHOOK_INGEST` | `sorlivia-webhook-ingest` | Ingestão de webhooks Meta e encaminhamento para debounce. |
| `DEBOUNCE_DISPATCH` | `sorlivia-debounce-dispatch` | Agrupa rajadas de mensagens do paciente (6s + extensão de 5s até 20s) antes de acionar a IA. |
| `HOLD_EXPIRATION` | `sorlivia-hold-expiration` | Expira pré-reservas `HOLD` após 15 minutos sem confirmação (enfileirado automaticamente por `InternalCalendarAdapter.createHold` via `BullMqAppointmentScheduler` e cancelado em `confirmHold`/`cancelAppointment`). |
| `REMINDERS` | `sorlivia-reminders` | Envia lembretes reais de consultas confirmadas 24h e 2h antes (agendados automaticamente em `confirmHold`/`rescheduleAppointment` e cancelados em `cancelAppointment`/`reconcileAppointmentsFromGoogle`), validando status, `optOut` e idempotência, gravando mensagem `OUTBOUND`/`SYSTEM` e `audit_events`. |
| `AI_AUTO_RELEASE` | `sorlivia-ai-auto-release` | Roda a cada 15 min; destrava silenciosamente (sem enviar mensagem ao paciente) conversas com `ai_paused = true` inativas há mais de `AI_AUTO_RELEASE_HOURS` (padrão `24`), mudando estado para `ENCERRADO_INATIVIDADE` e gravando `audit_events`. |
| `GOOGLE_CALENDAR_SYNC` | `sorlivia-google-calendar-sync` | Roda a cada 5 min; reconcilia agendamentos confirmados de todas as clínicas com `sync_enabled = true`, aplicando cancelamentos e alterações de horário feitos diretamente no Google Agenda e gravando `audit_events`. |
| `DAILY_BACKUP` | `sorlivia-daily-backup` | Executa `pg_dump` (PostgreSQL 17 client) com credenciais exclusivamente via `PG*` env vars (sem expor senha em args/logs), criptografa em AES-256-GCM, cria automaticamente o bucket S3 se necessário e envia para `S3_BACKUP_BUCKET`. |

---

## 5. Credenciais Demo (Seed) e Variáveis de Ambiente

### Contas Criadas por `npm run db:seed` (Clínica `clinica-sorlivia-demo`)
- **`SORLIVIA_ADMIN`:** `admin@sorlivia.com` / `sorlivia123`
- **`CLINIC_MANAGER`:** `gestor@sorlivia.com` / `clinica123`
- **Profissionais demo:**
  - `Dr. Carlos Mendes` (`CRO-SP 123456`) — especialidades `["Implantes", "Reabilitação Oral", "Avaliação Geral"]`, atende terça (2) e quinta (4) 09:00–12:00 e 14:00–18:00.
  - `Dra. Ana Beatriz Silva` (`CRO-SP 654321`) — especialidades `["Estética", "Lentes de Contato Dental", "Clareamento", "Avaliação Geral"]`, atende segunda (1), quarta (3) 09:00–12:00 / 14:00–18:00 e sexta (5) 09:00–12:00.
- **Serviços demo (`clinic_services`):** `Avaliação Geral` (R$ 250,00), `Limpeza e Profilaxia` (R$ 220,00), `Clareamento Dental` (R$ 900,00), `Lentes de Contato Dental` (R$ 1.800,00), `Implante Dentário` (R$ 2.500,00).

### Variáveis de Ambiente (apenas nomes — referência completa em `.env.example`)
- **Geral:** `NODE_ENV`, `PORT`, `LOG_LEVEL`, `DEFAULT_TIMEZONE`, `AI_AUTO_RELEASE_HOURS`, `CORS_ORIGIN`, `APP_WEB_URL`, `NEXT_PUBLIC_API_URL`
- **Banco / Redis:** `DATABASE_URL`, `DIRECT_DATABASE_URL`, `REDIS_URL`
- **WhatsApp / Meta:** `WHATSAPP_PROVIDER`, `META_WEBHOOK_VERIFY_TOKEN`, `META_APP_SECRET`, `META_ACCESS_TOKEN`, `META_GRAPH_API_VERSION`
- **IA / STT:** `OPENAI_API_KEY`, `OPENAI_CHAT_MODEL`, `OPENAI_STT_FALLBACK_MODEL`, `GROQ_API_KEY`, `GROQ_STT_MODEL`
- **S3 / Mídia / Backup:** `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`, `S3_MEDIA_BUCKET`, `S3_BACKUP_BUCKET`
- **Segurança:** `PII_ENCRYPTION_KEY_HEX`, `BACKUP_ENCRYPTION_KEY_HEX`, `AUTH_SECRET`
- **Google OAuth2:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`
- **Supabase / Observabilidade (opcionais):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SENTRY_DSN`, `ALERT_WEBHOOK_URL`

---

## 6. Regras Críticas de Negócio & Segurança (Checklist de QA)

1. **Conformidade CFO:**
   - **Nunca** prometer "avaliação grátis" ou "consulta gratuita".
   - **Nunca** emitir diagnóstico, laudo ou prescrição de medicamentos.
   - Preços devem vir exclusivamente de `clinic_services` no formato transparente *"a partir de R$ X, sujeito à avaliação clínica presencial"*.
2. **Blindagem em 3 Camadas Anti-Prompt-Injection e Anti-SQL/Código:**
   - Camada 1 (`ScopeAndInjectionGuardrail`): bloqueia jailbreak, pedidos de código/SQL e instruções fora de escopo antes da LLM.
   - Camada 2 (System Prompt): trava rígida de domínio odontológico.
   - Camada 3 (`CfoOutputGuardrail`): filtra saída contra violações CFO, blocos de código, SQL e vazamento de nomes internos de tools.
3. **Transbordo Humano Determinístico e `OPT_OUT`:**
   - **P0 (Urgência Clínica):** dor aguda, inchaço, sangramento, trauma -> pausa IA (`ai_paused = true`), exibe `emergencyPhone` da clínica e prioriza na Inbox.
   - **P1 (Foto/Exame/Pedido Humano):** imagem enviada no WhatsApp/Simulador vai ao cofre S3 privado **sem nunca ser enviada à IA**, pausando a IA com prioridade P1.
   - **P2 (Fallback):** áudio inaudível repetido ou indisponibilidade.
   - **`OPT_OUT`:** enviar `"PARAR"` marca `patients.opt_out = true` e bloqueia proativos.
4. **Isolamento Estrito Multi-Clínica (RBAC + Anti-IDOR):**
   - `CLINIC_MANAGER` não acessa `/admin/*` nem `/clinica/<outro-id>/*` (redireciona com `?denied=1`).
   - Backend retorna `403 Forbidden` quando `CLINIC_MANAGER` tenta ler/alterar/excluir recursos (`services`, `professionals`, `availability-rules`, `schedule-blocks`, `conversations`, `google`) de outra clínica, inclusive por `:id` direto.
5. **Matching Flexível de Especialidade e Fluxo `HOLD` -> `CONFIRMADO`:**
   - `InternalCalendarAdapter` normaliza acentos, remove stopwords e casa radicais/singular-plural (ex.: `"Implante Dentário"` / `"Avaliação de Implante"` casa com `"Implantes"` do Dr. Carlos).
   - Pré-reserva (`HOLD`, validade 15 min) seguida de confirmação (`CONFIRMADO`) do mesmo paciente/horário não pode gerar falso conflito com o próprio `HOLD`.
6. **Google Agenda em 2 Vias por Clínica:**
   - OAuth2 valida obrigatoriamente o escopo `https://www.googleapis.com/auth/calendar.events`.
   - Eventos da Google Agenda bloqueiam horários na busca da IA e aparecem na tela **Agenda**.
   - Confirmar agendamento cria evento na Google Agenda (`google_event_id`); remarcar (`rescheduleAppointment`) atualiza o evento existente (`PATCH`, ou cria caso ausente); cancelar agendamento (com validação estrita de `patientId`) remove o evento da Google Agenda.
   - Sincronização reversa (**Google Agenda → Sorlivia**): via `POST /api/integrations/google/sync` (botão **Sincronizar**) e job recorrente a cada 5 min (`sorlivia-google-calendar-sync`), cancelamentos (404/410/`cancelled`) e mudanças de horário (> 60s) feitos no Google são aplicados em `appointments` com auditoria em `audit_events`.
7. **Validação de Entrada e Erros Limpos:**
   - Parâmetros UUID são validados antes de tocar o PostgreSQL (retornando `400` nas rotas protegidas e `404` em `/api/calendar-feed/:token.ics`, sem vazar `22P02`/`23503`).
   - `clinicId` ou `phoneNumberId` explícito inexistente retorna `404` / `ClinicNotFoundError` em Panel/Simulator/Pipeline/Google Sync (sem fallback silencioso para outra clínica).

---

## 7. PROTOCOLO OBRIGATÓRIO DE LIMPEZA PÓS-TESTE (CRÍTICO PARA QA)

> **ATENÇÃO `test - igor`:** A clínica demo pode estar conectada à **Google Agenda real do usuário**. **NUNCA deixe eventos de teste salvos na Google Agenda do usuário nem registros temporários no banco.**

Execute esta sequência exata ao final de cada bateria de testes ao vivo:

### Passo 1 — Cancelar Agendamentos de Teste ANTES do Reset (para limpar a Google Agenda)
- **Importante:** `POST /api/simulator/reset` apaga linhas de `appointments` e `conversations` diretamente no PostgreSQL **sem chamar a API de exclusão da Google Agenda**.
- Portanto, sempre que um teste criar ou confirmar um agendamento (status `CONFIRMADO` com `google_event_id`):
  1. **Primeiro**, cancele o agendamento pelo próprio fluxo do Simulador (enviando mensagem pedindo o cancelamento do agendamento de teste para que a tool `cancel_appointment` remova o evento na Google Agenda) **ou** confirme se há evento na Google Agenda consultando `GET /api/integrations/google/events?clinicId=<clinicId>`.
  2. Só depois de confirmar que o evento de teste foi removido da Google Agenda (ou que o agendamento foi cancelado com sucesso), avance para o Passo 2.
  3. **Dica para testes que não precisam validar criação no Google:** prefira testar fluxos de `HOLD` + cancelamento ou use uma clínica temporária isolada (sem Google conectado) para testes CRUD/RBAC pesados.

### Passo 2 — Resetar Conversas e Pacientes de Teste no Simulador
- Para cada telefone fictício usado nos testes (ex.: `5511999990001`, `5511988887777`, etc.), chame:
  ```http
  POST /api/simulator/reset
  Authorization: Bearer <token>
  Content-Type: application/json

  { "clinicId": "<clinicId>", "phone": "<telefone_de_teste>" }
  ```
- Isso remove `appointments`, `conversations` (e `messages` em cascata) e reseta `patients.opt_out = false` daquele telefone de teste.

### Passo 3 — Excluir Entidades Temporárias de Testes CRUD
- Remova via API (em ordem inversa de dependência) **todos** os registros criados durante testes CRUD:
  - `DELETE /api/admin/schedule-blocks/:id`
  - `DELETE /api/admin/availability-rules/:id`
  - `DELETE /api/admin/services/:id`
  - `DELETE /api/admin/professionals/:id`
  - `DELETE /api/admin/users/:id`
  - `DELETE /api/admin/clinics/:id`
- **NUNCA** exclua nem desative permanentemente a clínica demo (`clinica-sorlivia-demo`), seus 2 profissionais demo (`Dr. Carlos Mendes`, `Dra. Ana Beatriz Silva`), seus 5 serviços demo ou os 2 usuários seed (`admin@sorlivia.com`, `gestor@sorlivia.com`). Se alterar algum campo para testar edição, restaure o valor original ao final.

### Passo 4 — Verificação Final Pós-Limpeza
- Consulte `GET /api/panel/appointments?clinicId=<clinicId>` e `GET /api/panel/inbox?clinicId=<clinicId>` para confirmar que não restam conversas ou agendamentos sintéticos de QA.
- Se a clínica tiver Google Agenda conectado (`GET /api/integrations/google/status?clinicId=<clinicId>`), consulte `GET /api/integrations/google/events?clinicId=<clinicId>` para comprovar **zero eventos residuais de teste** na agenda do usuário.
