# =============================================================================
#  MUGAWER — مُجاور  |  Production Dockerfile
# -----------------------------------------------------------------------------
#  What this image contains:
#    - one Node.js process (Express API + the built React front end)
#    - the front end compiled into /app/dist, served by Express
#    - the SQLite database file at /app/data/mugawer.sqlite (a mounted volume,
#      NOT baked into the image, so your data survives rebuilds)
#
#  Build stages:
#    1) build      installs all dependencies and compiles the app
#    2) prod-deps  installs only the runtime dependencies
#    3) runtime    the small final image
#
#  Build:  docker build -t mugawer .
#  Run:    docker run -d -p 3000:3000 -v "$PWD/data:/app/data" --name mugawer mugawer
#  Or just: docker compose up -d --build   (see docker-compose.yml)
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
ENV NODE_ENV=production \
    PORT=3000 \
    MUGAWER_DB_PATH=/app/data/mugawer.sqlite

WORKDIR /app

# Runtime dependencies, the compiled server, the built front end and the
# optional demo-seed script (used only when you want demo data on a fresh DB).
COPY --from=prod-deps /app/node_modules ./node_modules
COPY package.json ./
COPY --from=build /app/server.js ./server.js
COPY --from=build /app/scripts-dist ./scripts-dist
COPY --from=build /app/dist ./dist

# Data folder for SQLite. Mount a volume here in production (docker-compose does).
RUN mkdir -p /app/data && chown -R node:node /app
VOLUME ["/app/data"]

# Run as the unprivileged "node" user that ships with the official image.
USER node

EXPOSE 3000

# Docker marks the container unhealthy if /api/health stops answering.
# Uses Node's built-in fetch, so no curl/wget needed in the image.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# server.js listens on 0.0.0.0:$PORT and handles SIGTERM for a clean stop.
CMD ["node", "server.js"]
