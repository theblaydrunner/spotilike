# Changelog

All notable changes to **Spotilike** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-23

### Added
- **Branding & Documentation:** Spotilike logo (`logo.png`, `logo.svg`), GitHub banner (`banner.png`), favicon, `README.md`, full Scope of Works & Roadmap (`ROADMAP.md`), Setup Guide (`docs/SETUP_GUIDE.md`), Homelab Docker Deploy Guide (`docs/HOMELAB_DEPLOY.md`), and Release Process (`docs/RELEASE_PROCESS.md`).
- **Backend Core (`server/`):** Node.js 24 + Express + TypeScript + built-in SQLite (`node:sqlite` in WAL mode) with persistent settings, Spotify OAuth 2.0 flow, automatic token refresh, `429` rate-limit backoff, and incremental/full Liked Songs sync engine.
- **Live Sync Worker:** In-process `node-cron` scheduler polling `GET /me/tracks` incrementally (default every 10 minutes, configurable 5–60 min).
- **Frontend UI (`client/`):** Dark charcoal/slate React + Vite + Tailwind CSS v4 app featuring:
  - **4-Step First-Run Setup Wizard** (auto-detected Redirect URI with 1-click copy, Spotify Developer App guide, Client ID/Secret entry, OAuth connect, and live initial import).
  - **Dashboard:** KPI stat cards, latest liked songs preview, recent sync activity log, and playlist roadmap overview.
  - **Library Explorer:** Searchable, decade-filterable, sortable, paginated Liked Songs table.
  - **Settings:** Account management, credential updates, Public URL override, sync cadence selector, and full resync trigger.
- **Single-Container Docker Deployment:** Multi-stage `Dockerfile` (Node 24 slim) + `docker-compose.yml` with persistent `/app/data` volume and `/api/health` healthcheck.
