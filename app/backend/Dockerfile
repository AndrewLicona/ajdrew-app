FROM oven/bun:1.4.4-alpine AS bun
FROM node:20-alpine AS builder
WORKDIR /app

RUN apk add --no-cache libc6-compat openssl

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

COPY bun.lock bunfig.toml package.json ./
COPY app/backend/package.json ./app/backend/
COPY app/frontend/package.json ./app/frontend/
COPY packages/shared/package.json ./packages/shared/

RUN --mount=type=cache,id=bun,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

COPY app/backend ./app/backend
COPY packages/shared ./packages/shared

ENV NODE_OPTIONS="--max-old-space-size=4096"
RUN bun run --cwd app/backend prisma:generate
RUN bun run --cwd app/backend build

# Solo lo que el backend necesita para funcionar. No depende del código, así que Docker
# reutiliza esta capa mientras no cambien las dependencias o el esquema.
FROM node:20-alpine AS deps
WORKDIR /app

RUN apk add --no-cache libc6-compat openssl

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

COPY bun.lock bunfig.toml package.json ./
COPY app/backend/package.json ./app/backend/
COPY app/frontend/package.json ./app/frontend/
COPY packages/shared/package.json ./packages/shared/
COPY app/backend/prisma/schema.prisma ./app/backend/prisma/

RUN --mount=type=cache,id=bun,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production --filter backend && \
    mkdir -p app/backend/node_modules && \
    (cd app/backend && npx prisma generate --schema=./prisma/schema.prisma) && \
    find node_modules app/backend/node_modules -type f \( -name '*.d.ts' -o -name '*.map' \) -delete

FROM node:20-alpine AS runner
WORKDIR /app

RUN apk add --no-cache openssl libc6-compat wget fontconfig ttf-dejavu ttf-liberation

ENV NODE_ENV=production
ENV PORT=3000
ENV NODE_PATH=/app/app/backend/node_modules:/app/node_modules

# Copiar dependencias y artefactos compilados del monorepo
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/app/backend/node_modules ./app/backend/node_modules
COPY --from=builder /app/app/backend/dist ./app/backend/dist
COPY --from=builder /app/app/backend/prisma ./app/backend/prisma
COPY --from=builder /app/app/backend/package.json ./app/backend/package.json
COPY --from=builder /app/app/backend/create-admin.js ./app/backend/create-admin.js
COPY --from=builder /app/app/backend/create-admin.ts ./app/backend/create-admin.ts
COPY --from=builder /app/packages/shared ./packages/shared

# Crear carpeta public y enlaces en la raíz /app para compatibilidad
RUN mkdir -p /app/app/backend/public && \
    ln -s /app/app/backend/dist /app/dist && \
    ln -s /app/app/backend/prisma /app/prisma && \
    ln -s /app/app/backend/public /app/public && \
    ln -s /app/app/backend/create-admin.js /app/create-admin.js && \
    ln -s /app/app/backend/create-admin.ts /app/create-admin.ts

WORKDIR /app/app/backend

EXPOSE 3000
CMD ["node", "prisma/start.js"]
