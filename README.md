# Sorlivia — Atendimento Inteligente 24h & Micro-SaaS de Agenda Clínica

Plataforma **Micro-SaaS multi-clínica** de **Atendimento 24h no WhatsApp (texto, áudio e imagem)** e **Agenda Multi-Profissional** para clínicas odontológicas particulares (1 a 4 cadeiras), construída com conformidade **CFO** e **LGPD** desde a arquitetura.

Com o **Simulador WhatsApp integrado**, você consegue baixar o projeto, subir toda a stack em poucos minutos e testar o atendimento completo com IA, áudios, fotos clínicas, Inbox humana e agenda real **sem precisar configurar a API oficial da Meta primeiro**.

---

## Sumário

1. [Pré-requisitos](#pré-requisitos)
2. [Início Rápido (Rodando do Zero em 5 Passos)](#início-rápido-rodando-do-zero-em-5-passos)
3. [Testando o Sistema na Prática](#testando-o-sistema-na-prática)
4. [Desenvolvimento Local (Sem Docker para API/Worker/Web)](#desenvolvimento-local-sem-docker-para-apiworkerweb)
5. [Integrações Opcionais (Google Agenda e WhatsApp Oficial)](#integrações-opcionais-google-agenda-e-whatsapp-oficial)
6. [Principais Recursos Implementados](#principais-recursos-implementados)
7. [Arquitetura, Rotas e Filas](#arquitetura-rotas-e-filas)
8. [Virada para Produção e Checklist de Segurança](#virada-para-produção-e-checklist-de-segurança)
9. [Solução de Problemas Comuns](#solução-de-problemas-comuns)

---

## Pré-requisitos

### Obrigatórios para subir o projeto agora
- **Git**
- **Node.js 20 LTS** e **npm 10+** (usados para instalar dependências, rodar o seed inicial e executar testes)
- **Docker Desktop** (com `docker compose` — sobe automaticamente Redis, RustFS S3 local, API, Worker e Painel Web)
- **PostgreSQL 17** com extensões `pgcrypto` e `btree_gist` (recomendado: projeto gratuito no [Supabase](https://supabase.com), região `South America (São Paulo) — sa-east-1`)

### Recomendados para testar a IA e transcrição de áudio no Simulador
- **OpenAI API Key** (`gpt-4o-mini`) — *sem ela o projeto sobe normalmente, mas o simulador responde com uma mensagem padrão de fallback em vez da IA.*
- **Groq API Key** (`whisper-large-v3-turbo`, opcional) — para transcrição rápida de áudio com *Zero Data Retention* (se omitida, o sistema usa a chave da OpenAI como fallback).

### Opcionais (configure apenas quando quiser usar)
- **Google Cloud Console (OAuth 2.0)** — para sincronização em 2 vias com a Google Agenda por clínica.
- **Meta for Developers (WhatsApp Cloud API)** — apenas quando for ativar o WhatsApp oficial de produção.

---

## Início Rápido (Rodando do Zero em 5 Passos)

### Passo 1 — Clonar o repositório e instalar dependências

```bash
git clone https://github.com/IgorAnthonyy/sorlivia.git
cd sorlivia
npm install
```

### Passo 2 — Criar e configurar o arquivo `.env`

Copie o modelo `.env.example` para `.env` na raiz do projeto (**nunca versione o `.env`**):

- **Windows (PowerShell):**
  ```powershell
  Copy-Item .env.example .env
  ```
- **Linux / macOS:**
  ```bash
  cp .env.example .env
  ```

Gere as 3 chaves aleatórias de segurança (64 caracteres hex) rodando o comando abaixo e cole os valores em `PII_ENCRYPTION_KEY_HEX`, `BACKUP_ENCRYPTION_KEY_HEX` e `AUTH_SECRET`:

```bash
node -e "for (const k of ['PII_ENCRYPTION_KEY_HEX','BACKUP_ENCRYPTION_KEY_HEX','AUTH_SECRET']) console.log(k + '=' + require('crypto').randomBytes(32).toString('hex'))"
```

Agora preencha no `.env` os campos essenciais:

| Variável | Obrigatória? | O que colocar para rodar localmente |
| :--- | :---: | :--- |
| `DATABASE_URL` | **Sim** | URI PostgreSQL 17 do seu banco. No **Supabase** (especialmente no Windows/Docker), clique em *Connect* e use a URI **Session pooler** (IPv4) para evitar erros de conexão IPv6. |
| `DIRECT_DATABASE_URL` | **Sim** | Mesma URI PostgreSQL (ou conexão direta porta `5432`) usada pelo seed e pelo backup `pg_dump`. |
| `PII_ENCRYPTION_KEY_HEX` | **Sim** | Chave hex de 64 caracteres gerada acima (criptografa telefones e tokens OAuth em AES-256-GCM). |
| `BACKUP_ENCRYPTION_KEY_HEX` | **Sim** | Chave hex de 64 caracteres gerada acima (criptografa o backup diário `pg_dump`). |
| `AUTH_SECRET` | **Sim** | Segredo aleatório gerado acima (assina tokens de login HMAC-SHA256). |
| `OPENAI_API_KEY` | Recomendada | Sua chave `sk-...` da OpenAI para o atendimento inteligente com `gpt-4o-mini`. |
| `GROQ_API_KEY` | Opcional | Sua chave `gsk_...` da Groq para transcrição de áudio (se vazia, usa `OPENAI_API_KEY`). |
| `WHATSAPP_PROVIDER` | Padrão OK | Mantenha `simulator` para testar tudo pelo navegador sem precisar da Meta. |
| `S3_*` | Padrão OK | Mantenha os valores padrão do `.env.example` (`rustfsadmin` / `rustfsadmin`) para usar o RustFS local no Docker. |
| `GOOGLE_*` / `META_*` | Opcionais | Podem ficar vazias/padrão no início; configure depois na seção [Integrações Opcionais](#integrações-opcionais-google-agenda-e-whatsapp-oficial). |

> **Nota sobre Supabase:** as variáveis `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` no `.env.example` são opcionais — a aplicação se conecta diretamente ao banco via `DATABASE_URL` / `DIRECT_DATABASE_URL`.

### Passo 3 — Aplicar as Migrations SQL no PostgreSQL

Execute os dois arquivos abaixo **nessa ordem** no seu banco (ambos são idempotentes):

1. `packages/db/migrations/0001_initial_sorlivia_schema.sql`
2. `packages/db/migrations/0002_microsaas_services_users_google.sql`

- **Usando Supabase:** abra o **SQL Editor** no painel do Supabase, cole o conteúdo da migration `0001` e clique em **Run**; depois repita com a `0002`.
- **Usando `psql` (PostgreSQL local ou remoto):**
  ```bash
  psql "$DIRECT_DATABASE_URL" -f packages/db/migrations/0001_initial_sorlivia_schema.sql
  psql "$DIRECT_DATABASE_URL" -f packages/db/migrations/0002_microsaas_services_users_google.sql
  ```

### Passo 4 — Popular os dados iniciais (Seed)

```bash
npm run db:seed
```

O seed é idempotente e cria automaticamente:
- **Clínica Sorlivia Demo** (`clinica-sorlivia-demo`)
- **2 profissionais** com grade semanal configurada (`Dr. Carlos Mendes` e `Dra. Ana Beatriz Silva`)
- **5 serviços com preço mínimo** (`Avaliação Geral`, `Limpeza e Profilaxia`, `Clareamento Dental`, `Lentes de Contato Dental` e `Implante Dentário`)
- **2 usuários iniciais de demonstração:**
  - **Gestor Sorlivia (`SORLIVIA_ADMIN`):** `admin@sorlivia.com` / `sorlivia123`
  - **Gestor Clínica Demo (`CLINIC_MANAGER`):** `gestor@sorlivia.com` / `clinica123`

### Passo 5 — Subir a stack completa com Docker Compose

```bash
docker compose up -d --build
```

Aguarde o build finalizar e confira se os 5 serviços (`redis`, `rustfs`, `api`, `worker`, `web`) estão de pé:

```bash
docker compose ps
```

Serviços disponíveis localmente:

| Serviço | Endereço | Observação |
| :--- | :--- | :--- |
| **Painel Web & Simulador** | `http://localhost:3000` | Interface completa (Admin + Clínica + Simulador WhatsApp) |
| **API Fastify (Health)** | `http://localhost:3001/health` | Deve retornar `{"status":"ok", ...}` |
| **RustFS Console (S3 local)** | `http://localhost:9001` | Login padrão local: `rustfsadmin` / `rustfsadmin` |
| **Redis (BullMQ)** | `localhost:6379` | Filas de debounce, HOLD, lembretes, sync e backup |

---

## Testando o Sistema na Prática

1. Acesse **`http://localhost:3000/login`**.
2. Entre como **Gestor Clínica Demo** (`gestor@sorlivia.com` / `clinica123`) ou **Gestor Sorlivia** (`admin@sorlivia.com` / `sorlivia123`) — na tela de login local há botões de atalho para preencher ambos.
3. No menu lateral da clínica, abra **Simulador WhatsApp** e experimente:
   - **Consulta de preço (CFO):** *"Quanto custa o clareamento dental?"* (retorna *"a partir de R$ 900,00"*, sem oferecer avaliação grátis).
   - **Agendamento real:** peça para agendar avaliação ou implante, escolha um horário, informe seu nome completo e acompanhe a pré-reserva (`HOLD`) virar `CONFIRMADO` na tela **Agenda**.
   - **Urgência clínica (`P0`):** envie *"Estou com muita dor de dente e o rosto inchado"* — a IA pausa imediatamente (`ai_paused = true`), informa o telefone de urgência e prioriza a conversa na **Inbox**.
   - **Foto clínica (`P1`):** envie uma imagem pelo simulador — ela vai direto para o cofre S3 privado (RustFS) sem passar pela IA e aciona transbordo humano.
   - **Áudio:** grave ou envie um áudio para testar a transcrição via Groq/OpenAI.
   - **Atendimento humano:** vá em **Inbox**, clique em **Assumir**, responda como recepcionista e depois clique em **Devolver IA**.

---

## Desenvolvimento Local (Sem Docker para API/Worker/Web)

Se quiser rodar `api`, `worker` e `web` diretamente no Node.js com hot-reload (mantendo apenas Redis e RustFS no Docker):

1. Suba apenas a infraestrutura local:
   ```bash
   docker compose up -d redis rustfs
   ```
2. Compile os pacotes internos do monorepo (`core`, `db`, `adapters`):
   ```bash
   npm run build
   ```
3. Inicie cada serviço em um terminal separado (com as variáveis do `.env` carregadas no ambiente):
   ```bash
   npm run dev:api
   npm run dev:worker
   npm run dev:web
   ```

### Scripts de qualidade, testes e backup

```bash
npm run typecheck   # Valida tipagem TypeScript nos 6 workspaces
npm run build       # Compila core, db, adapters, api, worker e Next.js web
npm test            # Executa a suíte automatizada (91 testes em core, adapters, api e worker)
npm run db:backup   # Executa manualmente um backup pg_dump criptografado AES-256-GCM -> S3
```

Para reconstruir apenas serviços alterados no Docker sem derrubar Redis/RustFS:

```bash
docker compose up -d --build api worker web
```

---

## Integrações Opcionais (Google Agenda e WhatsApp Oficial)

### 1. Google Agenda OAuth 2.0 (2 vias por clínica)

As credenciais `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no `.env` identificam a plataforma Sorlivia perante o Google. Depois disso, cada clínica conecta sua própria conta Google em 1 clique na tela **Configurações**, sem acessar o Google Cloud:

1. No [Google Cloud Console](https://console.cloud.google.com), ative a **Google Calendar API**.
2. Em **Google Auth Platform > Público-alvo**, configure como **Externo** e adicione seu e-mail em **Usuários de teste** (enquanto o app não for publicado).
3. Em **Clientes > Criar cliente** (*Aplicativo da Web*), adicione em **URIs de redirecionamento autorizados**:
   `http://localhost:3001/api/integrations/google/callback`
4. Preencha `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` e `APP_WEB_URL=http://localhost:3000` no `.env`.
5. Reinicie `api` e `worker` (`docker compose up -d api worker`).
6. No painel da clínica, acesse **Configurações > Google Agenda**, clique em conectar e **marque todas as permissões do Google Agenda** na tela de consentimento (escopo obrigatório `calendar.events`).

### 2. WhatsApp Oficial (Meta Cloud API)

Quando quiser migrar do Simulador para o WhatsApp oficial:

1. **No `.env`:** altere `WHATSAPP_PROVIDER=meta` e preencha `META_APP_SECRET`, `META_ACCESS_TOKEN` (token permanente de *System User* em produção) e `META_WEBHOOK_VERIFY_TOKEN`, depois reinicie `api` e `worker`.
2. **Na tela Configurações da clínica:** preencha **`Meta Phone Number ID`** e **`Meta WABA ID`** (sem um `Meta Phone Number ID` cadastrado, o webhook rejeita mensagens recebidas por segurança multi-tenant).
3. **No painel Meta for Developers:** configure o Webhook apontando para `https://<seu-dominio>/webhooks/meta` com o mesmo `META_WEBHOOK_VERIFY_TOKEN`, assine o campo **`messages`** e aprove o template de Utilidade **`sorlivia_lembrete_consulta`** para os lembretes automáticos de 24h e 2h.

---

## Principais Recursos Implementados

### 1. Atendimento Inteligente 24h com Guardrails em 3 Camadas
- **IA (`OpenAI gpt-4o-mini`) + Áudio (`Groq Whisper Large v3 Turbo` com fallback OpenAI):** consulta horários livres reais, executa pré-reserva (`HOLD` de 15 min), confirmação (`CONFIRMADO`), remarcação e cancelamento.
- **Fonte única de preços (`Serviços & Preços`):** cada clínica cadastra seus serviços com **preço mínimo**; a IA responde sempre com transparência (*"a partir de R$ X, sujeito à avaliação clínica presencial"*) e nunca oferece *"avaliação grátis"* (CFO).
- **Blindagem contra Prompt Injection e fora de escopo em 3 camadas:**
  1. `ScopeAndInjectionGuardrail` bloqueia tentativas de *jailbreak*, SQL e programação antes de chamar a LLM (custo zero).
  2. Prompt de sistema com trava rígida de domínio odontológico.
  3. `CfoOutputGuardrail` bloqueia oferta gratuita, diagnósticos, prescrições, código markdown, SQL e vazamento de nomes internos de ferramentas.
- **Transbordo Determinístico (`P0 / P1 / P2`) e `OPT_OUT`:** urgências clínicas (`P0`) pausam a IA e exibem telefone de urgência; fotos/exames (`P1`) vão ao cofre S3 privado sem nunca tocar a IA; áudios inaudíveis repetidos (`P2`) acionam humano; `"PARAR"` ativa `opt_out` imediato.

### 2. Agenda Multi-Profissional + Google Agenda 2 Vias + Feed `.ics`
- **Zero Double Booking físico no banco:** `Exclusion Constraint` (`appointments_no_overlap_active` com `btree_gist`) impede sobreposição por dentista em status `HOLD` ou `CONFIRMADO`.
- **Google Agenda 2 vias por clínica (`clinic_google_integrations`):** eventos da Google Agenda bloqueiam horários na busca da IA; agendamentos confirmados/remarcados/cancelados são refletidos no Google Agenda; e a sincronização reversa (botão **Sincronizar** + job automático a cada 5 min) aplica na Sorlivia cancelamentos e mudanças feitas diretamente no Google.
- **Feed `.ics` revogável por dentista:** `GET /api/calendar-feed/:token.ics` somente leitura com rotação de token em 1 clique.

### 3. Micro-SaaS Multi-Clínica (RBAC + Anti-IDOR + Páginas Legais)
- **Autenticação HMAC-SHA256 (24h):** emitida em `POST /api/auth/login` e validada em tempo constante (`crypto.timingSafeEqual`).
- **Perfis separados:** `SORLIVIA_ADMIN` gerencia todas as clínicas e usuários; `CLINIC_MANAGER` acessa estritamente a própria clínica (isolamento via guard de rota no frontend + validação `403` anti-IDOR por `:id` no backend + RLS no PostgreSQL).
- **Páginas Legais Públicas (LGPD / CFO / Meta / Google):** `/privacidade`, `/termos` e `/cookies` acessíveis sem login.

---

## Arquitetura, Rotas e Filas

### Estrutura do Monorepo (6 Workspaces)

```text
sorlivia/
├── packages/
│   ├── core/          # Domínio, Ports, DTOs, Guardrails (CFO, Clínico, Escopo/Injection),
│   │                  # Máquina de Estados (ConversationOrchestrator) e Feed .ics
│   ├── db/            # Schema Drizzle ORM (12 tabelas + enums), Migrations SQL (0001 e 0002) e Seed
│   └── adapters/      # InternalCalendarAdapter, GoogleCalendarService, OpenAiLlmAdapter,
│                      # GroqSttAdapter, S3MediaVaultAdapter, Meta/SimulatedWhatsappAdapter,
│                      # BullMqAppointmentScheduler, PhoneCryptoService e ConversationPipelineService
├── apps/
│   ├── api/           # API Fastify (:3001) com Auth HMAC, RBAC/Anti-IDOR, paginação SQL,
│   │                  # Google OAuth2, Webhooks Meta (HMAC rawBody), Simulador e Feed .ics
│   ├── worker/        # Worker BullMQ com 7 filas e backup diário pg_dump (PostgreSQL 17) -> S3
│   └── web/           # Painel Web Next.js 14 App Router (:3000) com 15 rotas
├── Dockerfile         # Build multi-stage (targets: api, worker com postgresql17-client, web)
├── docker-compose.yml # Orquestração local (redis, rustfs, api, worker, web)
└── .env.example       # Modelo documentado de variáveis de ambiente
```

### Mapa de Rotas Web (`http://localhost:3000`)

| Rota | Perfil permitido | Finalidade |
| :--- | :--- | :--- |
| `/` | Qualquer | Redireciona automaticamente para `/login`, `/admin/clinicas` ou `/clinica/[id]/inbox` |
| `/login` | Público | Tela de login com links legais no rodapé |
| `/privacidade`, `/termos`, `/cookies` | Público | Páginas legais públicas (LGPD, CFO e cookies) |
| `/admin/clinicas`, `/admin/usuarios` | `SORLIVIA_ADMIN` | Gestão global de clínicas e usuários da plataforma |
| `/clinica/[clinicId]/inbox` | Dono da clínica / Admin | Fila priorizada `P0/P1/P2`, **Assumir / Devolver IA** e chat humano |
| `/clinica/[clinicId]/agenda` | Dono da clínica / Admin | Agenda unificada (Sorlivia + Google Agenda) com botão **Sincronizar** |
| `/clinica/[clinicId]/simulador` | Dono da clínica / Admin | Chat Simulador WhatsApp (texto, áudio, foto clínica e atalhos) |
| `/clinica/[clinicId]/servicos` | Dono da clínica / Admin | Catálogo de Serviços & Preços mínimos (fonte única da IA) |
| `/clinica/[clinicId]/doutores` | Dono da clínica / Admin | Dentistas, especialidades, duração e link `.ics` revogável |
| `/clinica/[clinicId]/horarios` | Dono da clínica / Admin | Grade semanal por dentista e bloqueios/feriados |
| `/clinica/[clinicId]/configuracoes` | Dono da clínica / Admin | Dados CFO/LGPD, IDs Meta WhatsApp e conexão OAuth2 Google Agenda |

### Principais Endpoints da API (`http://localhost:3001`)

| Grupo | Endpoints principais | Proteção |
| :--- | :--- | :--- |
| **Saúde & Público** | `GET /health`, `GET /api/calendar-feed/:token.ics` | Público / Token `.ics` revogável |
| **Meta Webhook** | `GET /webhooks/meta`, `POST /webhooks/meta` | Verify token + `X-Hub-Signature-256` (`rawBody`) |
| **Autenticação** | `POST /api/auth/login`, `GET /api/auth/me` | Senha `scrypt` / `Bearer` HMAC-SHA256 |
| **Admin & Clínica** | `/api/admin/{clinics,users}`, `/api/admin/clinics/:clinicId/{services,professionals,schedule-blocks}`, `/api/admin/{services,professionals,availability-rules,schedule-blocks}/:id`, `POST /api/admin/professionals/:id/rotate-ics-token` | RBAC + Anti-IDOR + paginação SQL (`?page=&pageSize=`) |
| **Painel Operacional** | `GET /api/panel/{inbox,appointments,professionals}`, `POST /api/panel/conversations/:id/{takeover,release,reply}` | RBAC + Anti-IDOR por `clinicId` |
| **Google Agenda** | `GET /api/integrations/google/{status,auth-url,callback,calendars,events}`, `PATCH /api/integrations/google/select-calendar`, `POST /api/integrations/google/sync`, `DELETE /api/integrations/google/disconnect` | `state` HMAC assinado + RBAC |
| **Simulador Local** | `POST /api/simulator/messages`, `GET /api/simulator/conversations/:phone`, `POST /api/simulator/reset` | Ativo em `WHATSAPP_PROVIDER=simulator` / dev + RBAC |

### As 7 Filas do Worker (`apps/worker`)

| Fila BullMQ | O que faz |
| :--- | :--- |
| `sorlivia-webhook-ingest` | Recebe eventos do webhook Meta e acumula rajadas de mensagens no Redis. |
| `sorlivia-debounce-dispatch` | Aguarda janela de debounce (`6s`, estendendo `+5s` até `20s`) e processa mensagens agrupadas na IA. |
| `sorlivia-hold-expiration` | Expira automaticamente pré-reservas `HOLD` não confirmadas após 15 minutos. |
| `sorlivia-reminders` | Envia lembretes reais antifalta 24h e 2h antes da consulta (respeitando cancelamentos, `opt_out` e idempotência). |
| `sorlivia-ai-auto-release` | Roda a cada 15 min e destrava silenciosamente conversas pausadas sem atividade há mais de `AI_AUTO_RELEASE_HOURS` (padrão 24h). |
| `sorlivia-google-calendar-sync` | Roda a cada 5 min e reconcilia cancelamentos/alterações feitos diretamente no Google Agenda. |
| `sorlivia-daily-backup` | Executa `pg_dump` (PostgreSQL 17) diariamente às 03:00 (`America/Sao_Paulo`), criptografa em AES-256-GCM e envia para `S3_BACKUP_BUCKET`. |

---

## Virada para Produção e Checklist de Segurança

Antes de publicar a Sorlivia em produção, confira todos os itens abaixo:

- **Defina segredos fortes e únicos no `.env` de produção:** `AUTH_SECRET`, `PII_ENCRYPTION_KEY_HEX` (64 hex), `BACKUP_ENCRYPTION_KEY_HEX` (64 hex), `META_APP_SECRET` e `META_WEBHOOK_VERIFY_TOKEN`. Nunca rode produção com os valores de exemplo ou fallbacks de desenvolvimento.
- **Troque ou desative as credenciais demo do seed:** altere imediatamente as senhas de `admin@sorlivia.com` e `gestor@sorlivia.com` (ou remova a clínica demo) antes de abrir o painel na internet.
- **Troque o RustFS local pelo Cloudflare R2 (sem alterar código):** atualize `S3_ENDPOINT`, `S3_REGION=auto`, `S3_ACCESS_KEY_ID` e `S3_SECRET_ACCESS_KEY` no `.env`.
- **Configure URLs HTTPS e CORS restrito:** atualize `CORS_ORIGIN`, `APP_WEB_URL`, `NEXT_PUBLIC_API_URL` e `GOOGLE_REDIRECT_URI` para o domínio HTTPS oficial e informe `/privacidade` e `/termos` na verificação do Google e da Meta.
- **Ative o WhatsApp oficial:** mude `WHATSAPP_PROVIDER=meta`, cadastre `Meta Phone Number ID` e `Meta WABA ID` em cada clínica e verifique a conta empresarial na Meta.

---

## Solução de Problemas Comuns

- **Erro de conexão com o Supabase no Windows/Docker (`ENETUNREACH` ou timeout IPv6):** use a string **Session pooler** (IPv4) disponível no botão **Connect** do painel do Supabase em `DATABASE_URL` e `DIRECT_DATABASE_URL`.
- **Simulador responde que a chave da IA não está configurada:** confirme que `OPENAI_API_KEY` está preenchida no `.env` da raiz e reinicie os containers (`docker compose up -d api worker`).
- **Erro ao conectar Google Agenda (permissão insuficiente):** na tela de consentimento do Google, marque explicitamente as caixas de acesso à **Google Agenda** (*Selecionar tudo*) para conceder o escopo `calendar.events`.
- **Conflito de portas (`3000`, `3001`, `6379`, `9000` ou `9001` já em uso):** encerre o processo que ocupa a porta ou ajuste o mapeamento de portas no `docker-compose.yml`.
- **Worker acusando `server version mismatch` no backup:** o Dockerfile do Worker utiliza `postgresql17-client` (compatível com PostgreSQL 17 / Supabase). Reconstrua a imagem com `docker compose up -d --build worker`.
