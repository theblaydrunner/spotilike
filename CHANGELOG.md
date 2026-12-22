# Changelog

All notable changes to **Spotilike** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [0.3.0] - 2026-12-23

### Fixed
- **Spotify LAN HTTP OAuth (`redirect_uri: Insecure`):** Spotilike now automatically detects non-loopback LAN `http://` access (e.g. `http://192.168.1.237:8788`), switches the Spotify Redirect URI to Spotify-approved `http://127.0.0.1:<port>/api/auth/callback`, and provides a built-in **LAN HTTP Quick Finish** paste-back box in the Setup Wizard so homelab users can connect Spotify with zero HTTPS or tunnel setup.

### Added
- **Core Playlist Engine (`server/src/rules/`):** Full evaluation engine covering Mood, Genre/Subgenre (37+), Decade (1940s–2020s), Nationality (35+), Liked-At (Rolling Month, Month, Season North/South, Year), Latest-N sliding windows (50/100/200/500), Randomized (Daily 50 / Weekly 200), and Everything & Partitions (50/100/200).
- **Live Playlist Sync Engine:** Automatically creates and updates Spotify playlists with **10,000-track auto-overflow** (`Name 2`, `Name 3`, …), **manual-removal respect** via `playlist_track_history`, optional **True Unlike Sync** toggle per playlist, and daily/weekly cron schedulers.
- **Playlists Hub UI (`/playlists`):** Category preset browser with live local matching song counts, 1-click playlist creation, and active managed playlist controls (Sync Now, Sync All, Pause/Resume, Unlike Sync toggle, Delete).
- **Docs & Tests:** Added `docs/PLAYLIST_RULES.md`, updated `docs/SETUP_GUIDE.md`, and added unit tests covering all playlist rule types, 10k overflow chunking, and LAN HTTP OAuth redirect normalization.

## [0.2.0] - 2026-12-23

### Added
- **Background Metadata Enrichment Pipeline (`server/src/enrichment/`):** Rate-limited worker with permanent SQLite caching (`artists_cache` + enriched track columns), automatic post-sync enrichment, 15-minute background sweep, and live UI progress telemetry.
- **MusicBrainz Enricher:** Free, zero-key artist nationality (`ISO → demonym`) and canonical tag resolver cached per artist.
- **Last.fm Enricher:** Optional free API key integration (`track.getTopTags` + `artist.getTopTags`) with live **Test Last.fm** verification in Settings.
- **Pluggable AI / LLM Batch Tagger:** Unified batch tagger supporting **Google Gemini**, **Anthropic Claude**, **OpenAI (ChatGPT)**, and **Custom OpenAI-Compatible** endpoints (Ollama, OpenRouter, local proxies) with **Test AI** button in Settings.
- **Library Explorer Upgrades:** Enriched Genre, Mood, Vibe, and Nationality tag badges, multi-facet filtering (Mood, Nationality, Enrichment Status), inline **Edit Track Tags** modal (with `manual_override` protection), and single-track **Re-enrich** button.
- **Dashboard Upgrades:** Live Enrichment Coverage % KPI card and enriched tag pills on Latest Liked Songs.
- **Documentation & Tests:** Added `docs/ENRICHMENT_GUIDE.md` and unit test coverage for taxonomy mapping, LLM JSON parsing, and SQLite enrichment persistence.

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
