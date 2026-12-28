# Sorlivia — Atendimento Inteligente 24h & Micro-SaaS de Agenda Clínica

Plataforma **Micro-SaaS multi-clínica** de **Atendimento 24h no WhatsApp (texto e áudio)** e **Agenda Multi-Profissional** para clínicas odontológicas particulares (1 a 4 cadeiras), construída com conformidade **CFO** e **LGPD** desde a arquitetura.

> **Contexto técnico para IAs e QA:** consulte [`PROJECT_CONTEXT.md`](./PROJECT_CONTEXT.md) para o mapa completo do monorepo, rotas, banco de dados, regras críticas de segurança/CFO e o protocolo obrigatório de limpeza pós-teste.
>
> A documentação executiva consolidada do projeto (estudo de mercado, conformidade, arquitetura, stack, custos e implementação Micro-SaaS) encontra-se em `../Sorlivia-DocumentacaoProjeto.pdf` (Versão 4.0).

---

## Principais Recursos Implementados

### 1. Atendimento Inteligente 24h (Texto, Áudio e Guardrails em 3 Camadas)
- **Motor de IA (`OpenAI gpt-4o-mini`) + Transcrição de Áudio (`Groq Whisper Large v3 Turbo` com fallback OpenAI):** responde pacientes em português acolhedor, consulta horários livres reais e executa pré-reserva (`HOLD` de 15 min), confirmação (`CONFIRMADO`) e cancelamento.
- **Fonte única de valores (`Serviços & Preços`):** cada clínica cadastra seus serviços com **preço mínimo** e descrição; a IA responde sempre com transparência (*"a partir de R$ X, sujeito à avaliação clínica presencial"*), sem duplicidade de campos e sem oferecer *"avaliação grátis"* (CFO).
- **Blindagem de Escopo e Anti-Prompt Injection em 3 Camadas:**
  1. **Camada 1 (Entrada determinística, custo zero de LLM):** `ScopeAndInjectionGuardrail` intercepta tentativas de *jailbreak/prompt injection* e pedidos de programação/SQL antes de chamar a OpenAI.
  2. **Camada 2 (Prompt com trava rígida de domínio):** restringe a IA exclusivamente a atendimento e agendamento odontológico.
  3. **Camada 3 (Filtro determinístico de saída):** `CfoOutputGuardrail` bloqueia *"avaliação grátis"*, diagnósticos, prescrições, blocos de código markdown, comandos SQL e vazamento de nomes internos de ferramentas.
- **Transbordo Humano Determinístico (`P0 / P1 / P2`):**
  - **P0 (Urgência Clínica):** dor forte aguda, inchaço facial, sangramento, dente quebrado ou complicação pós-operatória pausam a IA imediatamente (`ai_paused = true`), exibem o telefone de urgência da clínica e abrem alerta prioritário.
  - **P1 (Ética CFO / Mídia Clínica / Pedido Humano):** fotos bucais e exames vão direto para o cofre S3 privado (nunca enviados à IA) com transbordo imediato.
  - **P2 (Fallback Técnico):** áudio inaudível repetido ou ausência de horários livres.
  - **`OPT_OUT`:** descadastro imediato ao enviar *"PARAR"*, bloqueando proativos até novo contato espontâneo.

### 2. Agenda Central Multi-Profissional + Google Agenda OAuth2 por Clínica
- **Zero Double Booking físico no banco:** `Exclusion Constraint` (`appointments_no_overlap_active` com `btree_gist`) no PostgreSQL impede sobreposição de horários por profissional em status `HOLD` ou `CONFIRMADO`.
- **Google Agenda em 2 vias por clínica (`clinic_google_integrations`):**
  - Cada clínica conecta sua própria conta Google com 1 clique em **Dados & Google Agenda** e escolhe qual agenda sincronizar.
  - **Validação obrigatória de escopo:** recusa conexões parciais sem permissão `calendar.events` com aviso claro em português.
  - **Google -> Sorlivia:** eventos ocupados na Google Agenda da clínica são descontados automaticamente das opções oferecidas pela IA e exibidos na tela **Agenda da Clínica**.
  - **Sorlivia -> Google:** agendamentos confirmados criam evento automaticamente na Google Agenda da clínica (título enxuto LGPD) e cancelamentos removem o evento (`google_event_id`).
- **Espelho `.ics` revogável por dentista:** feed somente leitura `GET /api/calendar-feed/:token.ics` com rotação de token em 1 clique.

### 3. Micro-SaaS Multi-Clínica, Autenticação e Isolamento (RBAC + Anti-IDOR)
- **Token assinado no servidor (`HMAC-SHA256`, validade 24h):** emitido em `POST /api/auth/login`, enviado em `Authorization: Bearer <token>` e validado em tempo constante (`crypto.timingSafeEqual`).
- **Dois perfis bem separados:**
  - **`SORLIVIA_ADMIN` (Gestor da Plataforma):** acessa `/admin/clinicas` e `/admin/usuarios`, cria clínicas e gestores e alterna com 1 clique entre o Painel Sorlivia e o painel operacional de qualquer clínica.
  - **`CLINIC_MANAGER` (Gestor da Clínica):** restrito estritamente ao próprio `clinicId` tanto no frontend (guard de rota com redirecionamento imediato `?denied=1`) quanto no backend (`403 Forbidden` em tentativas cross-tenant e validação de posse por `:id` anti-IDOR em serviços, profissionais, regras, bloqueios e conversas).
- **Páginas Legais Públicas (LGPD + CFO + Verificação Meta/Google):** `/privacidade`, `/termos` e `/cookies` acessíveis sem login, com links no `/login` e na sidebar e banner discreto de aviso de cookies na primeira visita.

### 4. Simulador WhatsApp Local (Sem Depender da Meta nos Testes)
- Com `WHATSAPP_PROVIDER=simulator`, é possível testar ponta a ponta no navegador: envio de texto, **gravação ou upload de áudio** (cofre RustFS + Groq Whisper), **upload de foto clínica** (guardrail P1 sem envio à IA), atalhos rápidos de cenário e resposta humana ao vivo pela Inbox mantendo a IA pausada.

---

## Arquitetura e Estrutura do Monorepo

```text
sorlivia/
├── packages/
│   ├── core/          # Domínio, Ports (Interfaces), DTOs, Guardrails (CFO, Clínico, Escopo/Injection),
│   │                  # Máquina de Estados determinística (ConversationOrchestrator) e Feed .ics
│   ├── db/            # Schema Drizzle ORM (12 tabelas + enums), Migrations SQL (0001 e 0002) e Seed idempotente
│   └── adapters/      # Implementações concretas: InternalCalendarAdapter, GoogleCalendarService,
│                      # OpenAiLlmAdapter, GroqSttAdapter, S3MediaVaultAdapter, MetaWhatsappAdapter,
│                      # SimulatedWhatsappAdapter, PhoneCryptoService e ConversationPipelineService
├── apps/
│   ├── api/           # API Fastify (Auth HMAC, Admin Micro-SaaS, Painel, Simulador, Google OAuth2,
│   │                  # Webhooks Meta com validação HMAC rawBody e Feed .ics)
│   ├── worker/        # Worker BullMQ (Debounce 6s/+5s até 20s, expiração de HOLD 15 min,
│   │                  # lembretes 24h/2h e backup diário pg_dump criptografado AES-256-GCM -> S3)
│   └── web/           # Painel Web Next.js 14 (App Router + Tailwind CSS) com 15 rotas separadas por perfil
├── Dockerfile         # Build multi-stage (targets: api, worker com postgresql16-client, web)
├── docker-compose.yml # Orquestração local completa (redis, rustfs, api, worker, web)
└── .env.example       # Modelo documentado de variáveis de ambiente
```

---

## Mapa de Rotas Web (Next.js App Router)

| Rota | Perfil permitido | Finalidade |
| :--- | :--- | :--- |
| `/` | Qualquer | Redireciona automaticamente para `/login`, `/admin/clinicas` ou `/clinica/[id]/inbox` |
| `/login` | Público | Tela de autenticação com links legais no rodapé |
| `/privacidade` | Público | Política de Privacidade (LGPD, Controladora/Operadora, ZDR e direitos do titular) |
| `/termos` | Público | Termos de Uso da plataforma SaaS e responsabilidades CFO |
| `/cookies` | Público | Política de Cookies e Armazenamento Local |
| `/admin/clinicas` | `SORLIVIA_ADMIN` | Gestão global de clínicas com atalho **"Abrir Clínica"** |
| `/admin/usuarios` | `SORLIVIA_ADMIN` | Criação, edição e gestão de administradores e gestores de clínicas |
| `/clinica/[clinicId]/inbox` | Dono da clínica / Admin | Fila priorizada `P0/P1/P2`, botão **Assumir / Devolver IA** e chat humano |
| `/clinica/[clinicId]/agenda` | Dono da clínica / Admin | Agenda unificada (agendamentos Sorlivia + eventos da Google Agenda da clínica) |
| `/clinica/[clinicId]/simulador` | Dono da clínica / Admin | Chat Simulador WhatsApp (texto, áudio, imagem e atalhos de teste) |
| `/clinica/[clinicId]/servicos` | Dono da clínica / Admin | Catálogo de Serviços & Preços mínimos (fonte única de valores da IA) |
| `/clinica/[clinicId]/doutores` | Dono da clínica / Admin | Cadastro de dentistas, especialidades, duração e link `.ics` revogável |
| `/clinica/[clinicId]/horarios` | Dono da clínica / Admin | Grade semanal por dentista e bloqueios/feriados (individual ou clínica inteira) |
| `/clinica/[clinicId]/configuracoes` | Dono da clínica / Admin | Dados CFO/LGPD da clínica + conexão OAuth2 da Google Agenda |

---

## Principais Endpoints da API (`apps/api`, porta `3001`)

| Grupo | Endpoints principais | Proteção |
| :--- | :--- | :--- |
| **Saúde & Público** | `GET /health`, `GET /api/calendar-feed/:token.ics` | Público / Token `.ics` revogável |
| **Meta Webhook** | `GET /webhooks/meta`, `POST /webhooks/meta` | Verify token + `X-Hub-Signature-256` (`rawBody`) |
| **Autenticação** | `POST /api/auth/login`, `GET /api/auth/me` | Senha `scrypt` / Token `Bearer` HMAC-SHA256 |
| **Admin Global** | `GET/POST/PATCH/DELETE /api/admin/clinics`, `GET/POST/PATCH/DELETE /api/admin/users` | Exclusivo `SORLIVIA_ADMIN` (edição da própria clínica permitida ao gestor) |
| **Gestão da Clínica** | `/api/admin/clinics/:clinicId/{services,professionals,schedule-blocks}`, `/api/admin/{services,professionals,availability-rules,schedule-blocks}/:id`, `POST /api/admin/professionals/:id/rotate-ics-token` | RBAC + Anti-IDOR por `clinicId` |
| **Painel Operacional** | `GET /api/panel/{inbox,appointments,professionals}`, `POST /api/panel/conversations/:id/{takeover,release,reply}` | RBAC + Anti-IDOR por `clinicId` |
| **Google Agenda OAuth2** | `GET /api/integrations/google/{status,auth-url,callback,calendars,events}`, `PATCH /api/integrations/google/select-calendar`, `DELETE /api/integrations/google/disconnect` | `state` HMAC assinado + RBAC por `clinicId` |
| **Simulador Local** | `POST /api/simulator/messages`, `GET /api/simulator/conversations/:phone`, `POST /api/simulator/reset` | Ativo em `WHATSAPP_PROVIDER=simulator` / dev + RBAC |

---

## Banco de Dados (`packages/db` — PostgreSQL / Supabase São Paulo)

O esquema é versionado em duas migrations SQL idempotentes em `packages/db/migrations/`:
1. **`0001_initial_sorlivia_schema.sql`:** habilita `pgcrypto` e `btree_gist`, cria as tabelas centrais (`clinics`, `professionals`, `availability_rules`, `schedule_blocks`, `patients`, `conversations`, `messages`, `appointments`, `audit_events`), a Exclusion Constraint `appointments_no_overlap_active`, idempotência `(clinic_id, wamid)` e políticas de **Row-Level Security (RLS)** por `clinic_id`.
2. **`0002_microsaas_services_users_google.sql`:** adiciona `clinic_services` (catálogo de serviços com preço mínimo), `app_users` (autenticação `SORLIVIA_ADMIN` / `CLINIC_MANAGER`), `clinic_google_integrations` (tokens Google OAuth2 criptografados AES-256-GCM por clínica) e `appointments.google_event_id`.

---

## Pré-requisitos

- **Node.js 20 LTS** (ex.: `nvm use 20.19.6`) e **npm 10+**
- **Docker Desktop** (sobe Redis, RustFS S3 local, API, Worker e Painel Web)
- Projeto no **Supabase** (região `South America (São Paulo) — sa-east-1`)
- Chaves de API da **OpenAI** (`gpt-4o-mini`) e **Groq** (`whisper-large-v3-turbo` com Zero Data Retention)
- *(Opcional)* Credencial OAuth 2.0 no **Google Cloud Console** para conectar a Google Agenda por clínica
- *(Para produção no WhatsApp real)* Aplicativo verificado no **Meta for Developers**

---

## Como Rodar Localmente (Docker Compose + Supabase)

### 1. Configurar variáveis de ambiente (`.env`)
```powershell
Copy-Item .env.example .env
```
Preencha no `.env` (nunca versione este arquivo):
- **Supabase:** `DATABASE_URL` e `DIRECT_DATABASE_URL` (no Windows/Docker, prefira a URI **Session pooler** IPv4 do botão *Connect* do Supabase), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`.
- **IA e Áudio:** `OPENAI_API_KEY` e `GROQ_API_KEY`.
- **Modo local de testes:** mantenha `WHATSAPP_PROVIDER=simulator`, `CORS_ORIGIN=http://localhost:3000` e o bloco `S3_*` apontando para o **RustFS** (`rustfsadmin` / `rustfsadmin`).
- **Chaves de criptografia e sessão (`PII_ENCRYPTION_KEY_HEX`, `BACKUP_ENCRYPTION_KEY_HEX`, `AUTH_SECRET`):** gere códigos aleatórios de 64 caracteres hex:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex')); console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

### 2. Aplicar Migrations e Seed no Supabase
1. No **SQL Editor** do Supabase, execute na ordem:
   - `packages/db/migrations/0001_initial_sorlivia_schema.sql`
   - `packages/db/migrations/0002_microsaas_services_users_google.sql`
2. Rode o seed idempotente (cria a **Clínica Sorlivia Demo**, Dr. Carlos Mendes, Dra. Ana Beatriz Silva, 5 serviços com preço mínimo e os 2 usuários iniciais):
   ```powershell
   nvm use 20.19.6
   npm run db:seed
   ```
   **Logins de demonstração criados pelo seed:**
   - **Gestor Sorlivia (`SORLIVIA_ADMIN`):** `admin@sorlivia.com` / `sorlivia123`
   - **Gestor Clínica Demo (`CLINIC_MANAGER`):** `gestor@sorlivia.com` / `clinica123`

### 3. Configurar Google Agenda OAuth2 (1 única vez para toda a plataforma)
As chaves `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no `.env` identificam o aplicativo **Sorlivia** perante o Google; cada clínica cliente conecta sua própria conta Google com 1 clique pela tela **Configurações**, sem mexer em Google Cloud:
1. No [Google Cloud Console](https://console.cloud.google.com), ative a **Google Calendar API**.
2. Em **Google Auth Platform > Público-alvo**, configure como **Externo** e adicione os e-mails de teste em **Usuários de teste**.
3. Em **Clientes > Criar cliente** (*Aplicativo da Web*), adicione em **URIs de redirecionamento autorizados**:
   `http://localhost:3001/api/integrations/google/callback`
4. Cole `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` e `APP_WEB_URL=http://localhost:3000` no `.env`.
5. Ao conectar pela primeira vez, marque as caixas de permissão do **Google Agenda** (*Selecionar tudo*) na tela de consentimento do Google.

### 4. Subir a Pilha Completa via Docker
```powershell
docker compose up -d --build
```
Serviços disponíveis após o build:
- **Painel Web & Simulador WhatsApp:** `http://localhost:3000`
- **API Fastify (Healthcheck):** `http://localhost:3001/health`
- **RustFS Console Web (cofre S3 local):** `http://localhost:9001`

Para reconstruir serviços específicos após alterações:
```powershell
docker compose up -d --build api worker web
```

---

## Comandos de Desenvolvimento e Testes (Sem Docker)

```powershell
nvm use 20.19.6
npm install
npm run typecheck   # Valida tipagem TypeScript nos 6 workspaces
npm run build       # Compila core, db, adapters, api, worker e Next.js web
npm test            # Executa a suíte automatizada (51 testes: core, adapters e api)
npm run db:backup   # Dispara backup criptografado AES-256-GCM (pg_dump -> S3)
```

Para subir cada serviço individualmente fora do Docker (requer Redis ativo):
```powershell
npm run dev:api
npm run dev:worker
npm run dev:web
```

---

## Virada para Produção (Cloudflare R2, Railway, Vercel e Meta Cloud API)

- **Storage S3 (zero mudança de código):** troque `S3_ENDPOINT`, `S3_REGION=auto`, `S3_ACCESS_KEY_ID` e `S3_SECRET_ACCESS_KEY` do RustFS local para o **Cloudflare R2** no `.env`.
- **Canal WhatsApp Oficial:** após concluir a verificação empresarial na Meta e cadastrar o webhook HTTPS com `META_WEBHOOK_VERIFY_TOKEN`, altere `WHATSAPP_PROVIDER=meta`.
- **Google OAuth em Produção:** atualize `GOOGLE_REDIRECT_URI` e `APP_WEB_URL` para o domínio HTTPS oficial e utilize as rotas públicas `/privacidade` e `/termos` na tela de verificação do Google e da Meta.
- **Backup Diário Automático:** o worker executa `pg_dump` criptografado com AES-256-GCM diariamente às 03:00 (`America/Sao_Paulo`) e envia para `S3_BACKUP_BUCKET`, protegendo o banco mesmo no plano gratuito do Supabase.
