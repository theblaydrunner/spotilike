# Homelab Docker Deployment Guide

Spotilike is packaged as a **single Docker container** (Node 24 + Express + React UI + built-in SQLite) with all state persisted to `/app/data`.

---

## 1. Quick Deploy (Portainer Stack or Docker Compose)

Copy this block into **Portainer → Stacks** or a local `docker-compose.yml`:

```yaml
services:
  spotilike:
    image: ghcr.io/theblaydrunner/spotilike:latest
    container_name: spotilike
    restart: unless-stopped
    ports:
      - "8788:3000"
    volumes:
      - ./data:/app/data
```

Then start it:
```bash
docker compose up -d
```

Verify the container is healthy:
```bash
docker compose ps
docker compose logs -f spotilike
```

---

## 2. Updating to a New Release

```bash
docker compose pull
docker compose up -d
```

*(If building from source instead of GHCR, use `git pull && docker compose up -d --build`.)*

Your SQLite database (`/app/data/spotilike.db`), Spotify tokens, cached metadata, and playlist rules are preserved across rebuilds because `./data` is mounted as a persistent volume.

---

## 3. Reverse Proxy & HTTPS (Recommended for Homelab)

Spotify requires either `http://127.0.0.1:<port>/...` (loopback) or `https://...` for OAuth Redirect URIs. For remote/LAN homelab access, put Spotilike behind your existing reverse proxy:

### Caddy
```caddy
spotilike.yourdomain.com {
    reverse_proxy 127.0.0.1:3000
}
```

### Nginx Proxy Manager / Nginx
```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

### Cloudflare Tunnel / Tailscale Serve
Point your tunnel or `tailscale serve` directly at `http://localhost:3000`, then register `https://<your-hostname>/api/auth/callback` in the Spotify Developer Dashboard.

---

## 4. Optional Environment Variables

Everything can be configured from the in-app **Setup Wizard** and **Settings** page. If you prefer environment overrides in `docker-compose.yml` or `.env`:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `3000` | HTTP port inside container |
| `DATA_DIR` | `/app/data` | SQLite database directory |
| `PUBLIC_URL` | *(auto-detected)* | Override base URL for OAuth Redirect URI (e.g. `https://spotilike.yourdomain.com`) |
| `SPOTIFY_CLIENT_ID` | *(from Wizard)* | Optional pre-seeded Spotify Client ID |
| `SPOTIFY_CLIENT_SECRET` | *(from Wizard)* | Optional pre-seeded Spotify Client Secret |
