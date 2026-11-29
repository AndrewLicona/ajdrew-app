FROM oven/bun:1.4.4-alpine AS bun
FROM node:20-alpine

# Fuentes TrueType para que Sharp/librsvg renderice texto en SVG
RUN apk add --no-cache openssl fontconfig ttf-dejavu ttf-liberation

# Crear usuario no root (opcional)
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

COPY bun.lock bunfig.toml package.json ./
COPY app/backend/package.json ./app/backend/
COPY app/frontend/package.json ./app/frontend/
COPY packages/shared/package.json ./packages/shared/

RUN --mount=type=cache,id=bun,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

# Copiar código del backend (incluyendo prisma/)
COPY app/backend ./app/backend
COPY packages/shared ./packages/shared

# Cambiar a la carpeta del backend
WORKDIR /app/app/backend

RUN bun run prisma:generate

# Exponer el puerto
EXPOSE 3000

# Comando por defecto
CMD ["bun", "--no-env-file", "run", "start"]
