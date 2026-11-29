FROM oven/bun:1.4.4-alpine AS bun
FROM node:20-alpine

# crear usuario no-root opcional (mejora seguridad)
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

RUN apk add --no-cache openssl

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

COPY bun.lock bunfig.toml package.json ./
COPY app/backend/package.json ./app/backend/
COPY app/frontend/package.json ./app/frontend/
COPY packages/shared/package.json ./packages/shared/

RUN --mount=type=cache,id=bun,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

# cambiar a la carpeta del frontend (donde está el código)
WORKDIR /app/app/frontend

# Exponer puerto de desarrollo (Next dev o start configurado en package.json)
EXPOSE 3001

CMD ["bun", "--no-env-file", "run", "start"]
