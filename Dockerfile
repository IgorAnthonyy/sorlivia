# ==============================================================================
# SORLIVIA - Dockerfile Multi-Stage (API Fastify, Worker BullMQ e Painel Web)
# ==============================================================================
FROM node:20-alpine3.21 AS base
WORKDIR /app

# 1. Instala dependências do monorepo
FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/core/package.json ./packages/core/
COPY packages/db/package.json ./packages/db/
COPY packages/adapters/package.json ./packages/adapters/
COPY apps/api/package.json ./apps/api/
COPY apps/worker/package.json ./apps/worker/
COPY apps/web/package.json ./apps/web/
RUN npm ci --no-audit --no-fund

# 2. Compila todos os workspaces TypeScript + Next.js
FROM deps AS builder
ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
COPY . .
RUN npm run build

# 3. Target: API Fastify
FROM base AS api
ENV NODE_ENV=production
COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/api ./apps/api
EXPOSE 3001
CMD ["node", "apps/api/dist/index.js"]

# 4. Target: Worker BullMQ (inclui postgresql-client para pg_dump diário -> S3/RustFS)
FROM base AS worker
ENV NODE_ENV=production
RUN apk add --no-cache postgresql17-client
COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/worker ./apps/worker
CMD ["node", "apps/worker/dist/index.js"]

# 5. Target: Painel Web Next.js
FROM base AS web
ENV NODE_ENV=production
COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/web ./apps/web
EXPOSE 3000
WORKDIR /app/apps/web
CMD ["npx", "next", "start", "-p", "3000", "-H", "0.0.0.0"]
