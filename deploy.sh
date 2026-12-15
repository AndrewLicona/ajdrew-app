#!/bin/bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
export APP_ENV_FILE="${APP_ENV_FILE:-.env}"
if [[ ! -f "$APP_ENV_FILE" ]]; then
  echo "No se encontró $APP_ENV_FILE. Usa el archivo de entorno del despliegue existente." >&2
  exit 1
fi
if [[ "$(git branch --show-current)" != main ]]; then
  echo "El despliegue debe ejecutarse desde la rama main." >&2
  exit 1
fi

git pull --ff-only origin main
docker compose --env-file "$APP_ENV_FILE" up -d --build --remove-orphans --wait --wait-timeout 180
echo "AJDREW desplegado en $(git rev-parse --short HEAD)"
