# 🚀 Guía de Deployment - AJDREW Production

## Pre-requisitos

- ✅ Servidor con Docker y Docker Compose instalados
- ✅ Dominio configurado apuntando al servidor
- ✅ Puerto 80 (HTTP) y 443 (HTTPS) abiertos en el firewall
- ✅ Acceso SSH al servidor

---

## Paso 1: Preparar Variables de Entorno

### En tu servidor, crea el archivo `.env`:

```bash
# Crear directorio del proyecto
mkdir -p /opt/ajdrew
cd /opt/ajdrew

# Crear archivo .env
nano .env
```

### Copia y completa con tus valores:

```bash
# =====================================
# 🗄️ DATABASE
# =====================================
# Supabase > Connect > Session pooler (puerto 5432)
SUPABASE_DATABASE_URL=postgresql://postgres.TU_PROYECTO:TU_PASSWORD@TU_REGION.pooler.supabase.com:5432/postgres?sslmode=require&connection_limit=5

# =====================================
# 🔐 JWT
# =====================================
JWT_SECRET=TU_SECRET_JWT_GENERADO_CON_OPENSSL
JWT_EXPIRATION=7d

# =====================================
# ☁️ CLOUDINARY
# =====================================
CLOUDINARY_CLOUD_NAME=tu_cloud_name
CLOUDINARY_API_KEY=tu_api_key
CLOUDINARY_API_SECRET=tu_api_secret
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=tu_cloud_name

# =====================================
# 🌐 URLS (CRÍTICO - Reemplaza con tu dominio)
# =====================================
NEXT_PUBLIC_API_URL=https://tudominio.com/api
INTERNAL_API_URL=http://backend:3000/api
FRONTEND_URL=https://tudominio.com
ALLOWED_ORIGINS=https://tudominio.com,https://www.tudominio.com

# =====================================
# 🔴 REDIS (BullMQ — cola social)
# =====================================
REDIS_HOST=redis
REDIS_PORT=6379

# =====================================
# 📢 ADSENSE (dejar false hasta tener tráfico)
# =====================================
NEXT_PUBLIC_ENABLE_ADS=false
# NEXT_PUBLIC_ADSENSE_PUB_ID=ca-pub-XXXXXXXXXXXXXXXXX

# =====================================
# 🤖 DISCORD (ya funciona)
# =====================================
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...

# =====================================
# ⚙️ OTROS
# =====================================
NODE_ENV=production
BACKEND_PORT=3000
FRONTEND_PORT=3001
```

### Generar secretos seguros:

```bash
# Generar DB_PASSWORD (32 caracteres)
openssl rand -base64 32

# Generar JWT_SECRET (256 bits)
openssl rand -base64 32
```

### Asegurar permisos:

```bash
chmod 600 .env
```

---

## Paso 2: Subir Código al Servidor

### Opción A: Usar Git (Recomendado)

```bash
# En el servidor
cd /opt/ajdrew
git clone https://github.com/TU_USUARIO/ajdrew-app.git .

# ⚠️ NO COMMITEES .env a git
# Verificar que .env.production NO esté commiteado
```

### Opción B: Transferir con SCP

```bash
# Desde tu máquina local
scp -r /ruta/al/proyecto/* usuario@servidor:/opt/ajdrew/
```

---

## Paso 3: Construir Imágenes Docker

```bash
cd /opt/ajdrew

# Build de todas las imágenes
docker compose build

# Esto tomará varios minutos (10-15min aprox)
```

---

## Paso 4: Iniciar Servicios

```bash
# Iniciar todos los servicios en background
docker compose up -d

# Ver logs en tiempo real
docker compose logs -f

# Ver solo logs del backend
docker compose logs -f backend

# Ver solo logs del frontend  
docker compose logs -f frontend
```

---

## Paso 5: Verificar Servicios

```bash
# Ver estado de contenedores
docker ps

# Deberías ver:
# ✅ ajdrew-nginx (puerto 80)
# ✅ ajdrew-frontend (puerto 3001)
# ✅ ajdrew-backend (puerto 3000)
# ✅ prisma-studio (puerto 5555)
```

### Verificar salud de servicios:

```bash
# Health check del backend
curl http://localhost/api/health

# Health check del frontend
curl http://localhost/

# Deberían responder 200 OK
```

---

## Paso 6: Verificar el esquema de base de datos

El backend en Docker sincroniza el esquema y carga el catálogo antes de responder al health check. Revisa los logs del backend después de actualizar. Si una instalación ya usa migraciones versionadas, verifica primero su historial y aplica la migración correspondiente desde ese flujo.

---

## Paso 7: (Opcional) Seed de Datos Iniciales

```bash
# Si tienes datos de seed
docker compose exec backend sh
cd /app/app/backend
npx prisma db seed
exit
```

---

## Paso 8: Configurar SSL/HTTPS con Certbot

### Instalar Certbot:

```bash
# En el servidor (fuera de Docker)
sudo apt-get update
sudo apt-get install certbot
```

### Obtener certificado:

```bash
# Detener nginx temporalmente
docker compose stop nginx

# Obtener certificado
sudo certbot certonly --standalone -d tudominio.com -d www.tudominio.com

# Reiniciar nginx
docker compose start nginx
```

### Actualizar `nginx.conf` para HTTPS:

Editar `app/nginx/nginx.conf` y agregar:

```nginx
server {
    listen 80;
    server_name tudominio.com www.tudominio.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name tudominio.com www.tudominio.com;

    ssl_certificate /etc/letsencrypt/live/tudominio.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tudominio.com/privkey.pem;

    # ... resto de la configuración
}
```

### Montar certificados en Docker:

Editar `docker-compose.yml`:

```yaml
nginx:
  volumes:
    - /etc/letsencrypt:/etc/letsencrypt:ro
  ports:
    - "80:80"
    - "443:443"
```

### Reconstruir y reiniciar:

```bash
docker compose up -d --build nginx
```

---

## Paso 9: Verificar en Navegador

1. **Acceder a tu dominio**: `https://tudominio.com`
2. **Verificar ShareButtons**:
   - Ir a `/tutoriales/[cualquier-tutorial]`
   - El ShareButton debería usar la URL completa del dominio
3. **Verificar OG Images**:
   - Compartir en WhatsApp/Facebook
   - Verificar que se muestre la imagen correcta

---

## Comandos Útiles

### Ver logs:
```bash
docker compose logs -f [servicio]
```

### Reiniciar un servicio:
```bash
docker compose restart [servicio]
```

### Detener todos los servicios:
```bash
docker compose down
```

### Rebuild completo:
```bash
docker compose down
docker compose build --no-cache
docker compose up -d
```

### Ver uso de recursos:
```bash
docker stats
```

### Backup de base de datos:
```bash
docker run --rm postgres:17-alpine pg_dump "TU_CONEXION_DE_SUPABASE_SIN_connection_limit" --schema=public > backup_$(date +%Y%m%d).sql
```

### Restaurar base de datos:
```bash
# En un proyecto de Supabase vacío
cat backup_20260128.sql | docker run --rm -i postgres:17-alpine psql "TU_CONEXION_DE_SUPABASE_SIN_connection_limit"
```

---

## Troubleshooting

### ❌ Error: "Cannot find module"
```bash
# Rebuild sin caché
docker compose build --no-cache
```

### ❌ Error: "Database connection failed"
```bash
# Verificar que el proyecto de Supabase esté activo y revisar SUPABASE_DATABASE_URL
docker compose logs backend
```

### ❌ Error: "502 Bad Gateway"
```bash
# Verificar que backend esté corriendo
docker compose logs backend

# Verificar health
curl http://localhost:3000/health
```

### ❌ ShareButton no funciona / Usa localhost
```bash
# Verificar que NEXT_PUBLIC_API_URL esté configurado correctamente
docker compose exec -T frontend env | grep NEXT_PUBLIC

# Si muestra /api o localhost, rebuild:
docker compose build --no-cache frontend
docker compose up -d frontend
```

---

## Mantenimiento

### Actualizar código:

```bash
# Pull cambios
git pull origin main

# Rebuild
docker compose build
docker compose up -d
```

### Renovar certificado SSL:

```bash
sudo certbot renew
docker compose restart nginx
```

---

## ✅ Checklist Post-Deploy

- [ ] Todos los contenedores están running
- [ ] Backend responde en `/api/health`
- [ ] Frontend se carga correctamente
- [ ] ShareButtons usan URL completa (no localhost)
- [ ] OG Images se generan correctamente
- [ ] SSL/HTTPS configurado
- [ ] Migraciones ejecutadas
- [ ] Backup de DB configurado
- [ ] Logs siendo monitoreados

🎉 **¡Deployment Exitoso!**

## Conservar las integraciones al actualizar

Ejecuta el despliegue desde la instalación existente, con el mismo proyecto de Compose,
el mismo volumen de PostgreSQL y la misma base de datos. Si la instalación ya tiene
un nombre explícito de proyecto, conserva su `COMPOSE_PROJECT_NAME`.

```bash
APP_ENV_FILE=.env.production ./deploy.sh
```

Usa el archivo de entorno que ya utiliza el servidor. Si usa `.env`, ejecuta
`./deploy.sh` directamente. Conserva ese archivo fuera del control de versiones.
Nunca elimines el volumen al actualizar. Antes del primer despliegue, guarda una
copia de PostgreSQL y verifica por ID y por número de cuentas que las mismas
integraciones siguen disponibles después de la actualización.

Guarda una clave `SOCIAL_CREDENTIALS_KEY` de 64 caracteres hexadecimales en el
entorno del backend. Puedes generarla con `openssl rand -hex 32`. Conserva la
misma clave junto a los respaldos y los secretos de OAuth. Los nuevos valores y las
credenciales que se vuelvan a guardar se cifran con esa clave. Los registros
anteriores conservan su formato hasta reemplazar la credencial o renovarla.
Activa la clave antes de rotar las credenciales existentes.

El acceso por Google requiere un correo verificado que ya exista como administrador
o editor. Revisa los editores registrados con el flujo anterior antes de habilitar el
panel para el equipo. El inicio de sesión en el navegador usa la API del mismo
dominio, por lo que `FRONTEND_URL` debe coincidir con la URL pública.

## Catálogo de fútbol

El contenedor incorpora EA SPORTS FC Mobile y eFootball después de preparar las tablas.
La carga usa códigos de juego estables y conserva las fichas existentes.
Para aplicar solo la carga de catálogo en un entorno que ya tiene las tablas, ejecuta
el siguiente comando desde `app/backend`

```bash
bunx prisma db execute --schema prisma/schema.prisma --file prisma/catalog-football.sql
```

- [Ícono oficial de EA SPORTS FC Mobile en Google Play](https://play.google.com/store/apps/details?id=com.ea.gp.fifamobile&hl=es_419)
- [Ícono oficial de eFootball en Google Play](https://play.google.com/store/apps/details?id=jp.konami.pesam&hl=es_419)

## Conectar Discord y Facebook desde el panel

La conexión automática guarda las credenciales de publicación cifradas. Configura
una sola vez `SOCIAL_CREDENTIALS_KEY` y los valores del proveedor en el entorno del
backend. Usa la misma clave y las mismas aplicaciones al actualizar. Reinicia el
backend después de editar el entorno.

**Discord**

- Crea o usa la aplicación de AJDREW en el [Discord Developer Portal](https://discord.com/developers/applications).
- En OAuth2 agrega `https://tu-dominio/api/admin/social/connect/discord/callback` a los redirects. Usa el mismo origen que `FRONTEND_URL`.
- Guarda su Client ID y Client Secret como `DISCORD_CLIENT_ID` y `DISCORD_CLIENT_SECRET`. AJDREW solicita `webhook.incoming`. Durante la autorización el administrador elige un canal donde pueda gestionar webhooks.

**Facebook**

- Habilita Facebook Login en la aplicación de Meta y agrega `https://tu-dominio/api/admin/social/connect/facebook/callback` como URL de redirección válida.
- Guarda App ID y App Secret como `META_CLIENT_ID` y `META_CLIENT_SECRET`. Habilita `pages_show_list`, `pages_read_engagement` y `pages_manage_posts`. Meta puede exigir acceso avanzado y revisión para cuentas sin un rol en la app.
- Si usas Facebook Login for Business, establece `META_LOGIN_CONFIG_ID` con una configuración de token de usuario que incluya esos permisos. Por defecto se usa la Graph API v27.0 y se puede fijar la versión con `META_GRAPH_VERSION`.

Después de la puesta a punto, abre **Admin → Integraciones** y usa **Conectar con Discord** o **Conectar con Facebook**. En Facebook, la opción enlaza una página con permiso para publicar. Conserva los secretos dentro del entorno del servidor.
