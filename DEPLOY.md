# MUGAWER — Deploy Guide / دليل الرفع على سيرفر

Simple steps to put the Mugawer site on a real server.
Everything here is ready: the project now builds for production and runs as one Node process.

---

## 1. What you need

| Thing | Notes |
|---|---|
| A server (VPS) | Ubuntu 22.04 / 24.04 is fine. 1 GB RAM is enough. Any provider works (Contabo, Hetzner, DigitalOcean, Hostinger...). |
| Docker | Installed on the server (steps below). Docker runs the app; you do not install Node yourself. |
| A domain (optional) | You can open the site by IP first (like `http://123.45.67.89:3000`) and add a domain later. |
| Secrets / API keys | **None.** The app needs no key to run. |

The database is one SQLite file: `data/mugawer.sqlite`. It already contains the demo data (citizens, restaurants, recycling companies). Keep the `data/` folder with the project — that is the whole database.

---

## 2. Upload the project

On your computer:

```bash
scp mugawer-deploy.zip root@YOUR_SERVER_IP:/root/
```

On the server:

```bash
cd /root
apt update && apt install -y unzip
unzip mugawer-deploy.zip -d mugawer
cd mugawer
```

---

## 3. Install Docker (once per server)

```bash
curl -fsSL https://get.docker.com | sh
```

Check it works:

```bash
docker --version
docker compose version
```

---

## 4. Run the site

```bash
cd /root/mugawer

# The container runs as a non-root user, so let it write the database folder:
sudo chown -R 1000:1000 data

# Build the image and start it in the background:
docker compose up -d --build
```

Open in your browser:

```
http://YOUR_SERVER_IP:3000
```

Check the health endpoint (should return `{"status":"ok",...}`):

```bash
curl http://localhost:3000/api/health
```

Useful commands:

```bash
docker compose logs -f      # live logs (Ctrl+C to exit)
docker compose restart      # restart
docker compose down         # stop
docker compose up -d --build   # rebuild after code changes
```

---

## 5. Use another port

Put this in a file called `.env` next to `docker-compose.yml`:

```bash
HOST_PORT=8080
```

Then `docker compose up -d`. The site is now on `http://YOUR_SERVER_IP:8080` (the container still uses 3000 inside).

---

## 6. Domain + HTTPS (optional, recommended)

Point your domain's DNS `A` record to the server IP, then install a reverse proxy with automatic HTTPS (Caddy is the shortest way):

```bash
apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install -y caddy
```

Edit `/etc/caddy/Caddyfile`:

```
mugawer.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

```bash
systemctl reload caddy
```

Caddy gets the HTTPS certificate by itself. Done: `https://mugawer.example.com`.

> If you use nginx instead, keep the `Host` header — the app rejects requests whose `Origin` does not match the host it was reached on (a CSRF guard). A working nginx block:
>
> ```nginx
> location / {
>     proxy_pass http://127.0.0.1:3000;
>     proxy_set_header Host $host;
>     proxy_set_header X-Forwarded-Host $host;
>     proxy_set_header X-Forwarded-Proto $scheme;
>     proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
> }
> ```

---

## 7. Demo accounts (already inside the database)

Password for all of them: `mugawer#seed2026`

| Section | Login | Mobile |
|---|---|---|
| Citizens (neighbors) | `sara_maadi` | 01000000101 |
| Restaurants / shops | `nile_grill` | 01055550101 |
| Recycling company (dispatch) | `green_fleet` | 01077770101 |

The citizen account was tested on a production build and logs in correctly. If one of the
other two does not accept the password, open its own section and register a new account
(same database, no setup needed).

---

## 8. Database: backup and reset

Backup (copies the DB into `data/backups/` with a timestamp, WAL flushed first):

```bash
docker compose exec mugawer node scripts-dist/db-backup.js
```

Without Docker: `npm run db:backup`.

Check the money ledger is consistent (prints 0 mismatches):

```bash
docker compose exec mugawer node scripts-dist/ledger-check.js
```

Reset to a clean demo database (deletes the current data first!):

```bash
docker compose down
rm -f data/mugawer.sqlite data/mugawer.sqlite-wal data/mugawer.sqlite-shm
docker compose up -d
# the app creates an empty database on start; to fill it with demo data:
docker compose exec -e NODE_ENV=development mugawer node scripts-dist/db-seed.js
```

---

## 9. Run without Docker (if you prefer)

Needs Node.js 22.5 or newer (`node -v` to check).

```bash
npm ci            # install exactly the locked versions
npm run build     # builds dist/ (front end) and server.js (API)
npm start         # production server on port 3000
```

To keep it running after you close the terminal, use pm2:

```bash
npm i -g pm2
pm2 start server.js --name mugawer
pm2 save && pm2 startup
```

---

## 10. What changed in the project (deployment work)

- `package.json`: `start` now runs the compiled `server.js`; `build` builds both the front end and the server; `engines` requires Node >= 22.5 (needed by `node:sqlite`); `esbuild` bumped to match Vite 8 so `npm ci` resolves cleanly.
- `server.ts`: added graceful shutdown on SIGTERM/SIGINT (clean container stops, SQLite WAL flushed) and a one-line startup log with env/port/DB path. No feature changes.
- `Dockerfile`: 3-stage production image (build → prod deps → runtime), non-root user, health check on `/api/health`.
- `.dockerignore`: keeps `node_modules`, `data/`, `.env` and build output out of the image.
- `docker-compose.yml`: one service, port mapping, `./data` volume, auto-restart, log rotation, health check.
- `.env.example`: documented PORT / NODE_ENV / MUGAWER_DB_PATH / CSP_FRAME_ANCESTORS.
- `package-lock.json`: added, so `npm ci` gives the same versions every time.

---

## 11. Common problems

| Symptom | Fix |
|---|---|
| `SQLITE_CANTOPEN` or the site cannot save | The container cannot write `./data`. Run `sudo chown -R 1000:1000 data`. |
| `403 CSRF_ORIGIN_MISMATCH` on login/forms | The reverse proxy is not forwarding the real host. Add `proxy_set_header Host $host;` and `X-Forwarded-Host`. |
| Blank page or "Build output missing" | The image was built without `dist/`. Rebuild: `docker compose up -d --build`. |
| `port is already allocated` | Another app uses 3000. Set `HOST_PORT=8080` in `.env`. |
| Login works but you get logged out on HTTPS | Make sure the proxy sends `X-Forwarded-Proto: https` so the cookie is marked Secure. |
| Container restarts in a loop | `docker compose logs` — usually a bad `MUGAWER_DB_PATH` or a missing `data` folder permission. |
