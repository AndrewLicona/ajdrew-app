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

COPY app/frontend ./app/frontend
COPY packages/shared ./packages/shared

ENV INTERNAL_API_URL=http://backend:3000/api
ENV NEXT_TELEMETRY_DISABLED=1
ENV SKIP_TYPECHECK=true

ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

ARG NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME
ENV NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=$NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME

ARG NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET
ENV NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET=$NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET

ARG NEXT_PUBLIC_ENABLE_ADS=false
ENV NEXT_PUBLIC_ENABLE_ADS=$NEXT_PUBLIC_ENABLE_ADS

ARG NEXT_PUBLIC_ADSENSE_PUB_ID
ENV NEXT_PUBLIC_ADSENSE_PUB_ID=$NEXT_PUBLIC_ADSENSE_PUB_ID

# webpack usa menos memoria que Turbopack y cabe en servidores pequeños.
RUN --mount=type=cache,target=/app/app/frontend/.next/cache \
    bun run --cwd app/frontend build --webpack

FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=80
ENV HOSTNAME=0.0.0.0

COPY --from=builder /app/app/frontend/.next/standalone ./
COPY --from=builder /app/app/frontend/.next/static ./app/frontend/.next/static
COPY --from=builder /app/app/frontend/.next/static ./.next/static
COPY --from=builder /app/app/frontend/public ./app/frontend/public

EXPOSE 80

WORKDIR /app/app/frontend
CMD ["node", "server.js"]
