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
6. [Principais Recursos](#principais-recursos)
7. [Estrutura do Projeto](#estrutura-do-projeto)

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

## Principais Recursos

- **Atendimento 24h com IA, Áudio e Guardrails (CFO + LGPD):** responde pacientes em português natural (`OpenAI gpt-4o-mini`), transcreve áudios (`Groq Whisper` com fallback OpenAI), consulta horários livres reais, realiza pré-reserva (`HOLD`), confirmação, remarcação e cancelamento, com bloqueio de prompt injection, sem diagnósticos nem oferta de avaliação gratuita.
- **Transbordo Humano (`P0 / P1 / P2`) e `OPT_OUT`:** urgências clínicas (`P0`) pausam a IA e exibem o telefone de emergência; fotos e exames (`P1`) vão direto para o cofre S3 privado sem passar pela IA; enviar *"PARAR"* descadastra imediatamente o paciente.
- **Agenda Multi-Profissional + Google Agenda 2 Vias + Feed `.ics`:** trava física anti-double-booking no PostgreSQL, sincronização bidirecional com a Google Agenda por clínica e link `.ics` revogável por dentista.
- **Micro-SaaS Multi-Clínica:** separação entre Administrador da Plataforma e Gestor da Clínica com isolamento estrito de dados por clínica, além de páginas legais públicas (`/privacidade`, `/termos` e `/cookies`).

---

## Estrutura do Projeto

```text
sorlivia/
├── packages/
│   ├── core/          # Regras de domínio, guardrails (CFO/clínico/escopo) e máquina de estados
│   ├── db/            # Schema Drizzle ORM, migrations SQL (0001 e 0002) e seed inicial
│   └── adapters/      # Integrações (OpenAI, Groq, Google Agenda, WhatsApp/Simulador, S3 e filas)
├── apps/
│   ├── api/           # API Fastify (:3001)
│   ├── worker/        # Worker BullMQ (processamento assíncrono, lembretes, sync e backup)
│   └── web/           # Painel Web Next.js 14 App Router (:3000)
├── Dockerfile         # Build multi-stage (api, worker e web)
├── docker-compose.yml # Orquestração local (redis, rustfs, api, worker e web)
└── .env.example       # Modelo de variáveis de ambiente
```
