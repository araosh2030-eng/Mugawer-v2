# =============================================================================
#  MUGAWER — مُجاور  |  Production Dockerfile
# -----------------------------------------------------------------------------
#  This one file works on Railway and on any normal Docker server (VPS + compose).
#
#  What this image contains:
#    - one Node.js process (Express API + the built React front end)
#    - the front end compiled into /app/dist, served by Express
#    - the SQLite database at /app/data/mugawer.sqlite, which is NOT baked into
#      the image: a volume is mounted there, so data survives rebuilds
#
#  Build stages:
#    1) build      installs all dependencies and compiles the app
#    2) prod-deps  installs only the runtime dependencies
#    3) runtime    the small final image
#
#  Build:  docker build -t mugawer .
#  Run:    docker run -d -p 3000:3000 -v "$PWD/data:/app/data" --name mugawer mugawer
#  Or:     docker compose up -d --build      (see docker-compose.yml)
#  Railway: see the "Railway" section in DEPLOY.md. The volume is created in the
#           Railway dashboard (mount path /app/data), not in this file.
#
#  IMPORTANT — DO NOT ADD A "VOLUME" INSTRUCTION TO THIS FILE.
#  Railway's builder rejects the whole build with:
#      dockerfile invalid: docker VOLUME at Line NN is not supported,
#      use Railway Volumes
#  Persistence on Railway is a Railway Volume attached in the service settings.
#  Plain Docker and docker compose do not need the instruction either: they get
#  the folder from -v / the compose "volumes:" block.
# =============================================================================

# ---------- Stage 1: build ----------
FROM node:22-bookworm-slim AS build
WORKDIR /app

# Dependencies first, so Docker can cache this layer until the lockfile changes.
COPY package.json package-lock.json ./
RUN npm ci

# Copy the source, then compile:
#   vite build            -> dist/          (the React front end)
#   esbuild server.ts     -> server.js      (the API, one file, no TS at runtime)
COPY . .
RUN npm run build

# ---------- Stage 2: runtime dependencies only ----------
FROM node:22-bookworm-slim AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ---------- Stage 3: runtime ----------
FROM node:22-bookworm-slim AS runtime

# NODE_ENV=production turns on the production path in server.ts:
# static files from /app/dist + SPA fallback instead of the Vite dev server.
# PORT is only a default: Railway (and docker compose) inject their own PORT and
# server.ts listens on it, on 0.0.0.0.
ENV NODE_ENV=production \
    PORT=3000 \
    MUGAWER_DB_PATH=/app/data/mugawer.sqlite

WORKDIR /app

# Runtime dependencies, the compiled server, the built front end and the
# scripts (db-seed, db-backup, ledger-check) that you can run inside the
# container, e.g.  docker compose exec mugawer node scripts-dist/db-backup.js
COPY --from=prod-deps /app/node_modules ./node_modules
COPY package.json ./
COPY --from=build /app/server.js ./server.js
COPY --from=build /app/scripts-dist ./scripts-dist
COPY --from=build /app/dist ./dist

# Data folder for SQLite. The volume is mounted here:
#   Railway -> Volume with mount path /app/data
#   VPS     -> ./data:/app/data   (docker-compose.yml)
# The app also creates this folder itself if it is missing (server/db.ts).
RUN mkdir -p /app/data

# The container runs as root ON PURPOSE, and this is what makes Railway work:
#   - Railway mounts Volumes owned by root:root. A non-root process (uid 1000)
#     cannot create /app/data/mugawer.sqlite there; the app then answers 503 on
#     /api/health and the deploy fails its healthcheck.
#   - The app is the only process in the container and it holds no system
#     privileges; it just writes one SQLite file and serves HTTP on $PORT.
# If you deploy on your own server and prefer a non-root process:
#   1) uncomment the "USER node" line below,
#   2) on the server: chown -R 1000:1000 data   (before docker compose up),
#   3) on Railway: also set the variable RAILWAY_RUN_UID=0.
# USER node

EXPOSE 3000

# Docker marks the container unhealthy if /api/health stops answering.
# Uses Node's built-in fetch, so no curl/wget is needed in the image.
# Railway ignores this line: there you set the Healthcheck Path (/api/health)
# in the service settings instead.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# server.js listens on 0.0.0.0:$PORT and handles SIGTERM for a clean stop.
CMD ["node", "server.js"]
