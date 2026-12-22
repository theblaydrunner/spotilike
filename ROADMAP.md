# Spotilike — Scope of Works & Version Roadmap

This document tracks the full scope of works, version splits, and deliverables for **Spotilike** from `v0.1.0` to `v1.0.0`. Every milestone ships with updated documentation, a fluff cleanup pass, verified builds/tests, and a tagged GitHub release.

---

## `v0.1.0` — Foundation, Branding, Setup Wizard & Live Spotify Sync ✅
**Goal:** A clean, deployable single-container Docker app that anyone can spin up, configure via a browser Setup Wizard, connect to Spotify, and watch their Liked Songs sync live into a local SQLite library.

- [x] Brand assets (`logo.png`, `logo.svg`, `banner.png`, `favicon.svg`) & repo docs (`README.md`, `ROADMAP.md`, `CHANGELOG.md`, `docs/`)
- [x] Backend core: Node 24 + Express + TypeScript + built-in SQLite (`node:sqlite`, WAL mode)
- [x] Settings persistence in SQLite (with optional `.env` overrides)
- [x] **First-Run Setup Wizard** in React/Tailwind UI (auto-detected Redirect URI + copy button, Spotify App guide, Client ID/Secret entry, OAuth connect, initial import)
- [x] Spotify OAuth 2.0 flow + automatic background token refresh + rate-limit (`429`) backoff
- [x] Live incremental Liked Songs sync worker (`node-cron`, configurable interval)
- [x] Dashboard overview + searchable Library Explorer page + Settings page
- [x] Production `Dockerfile` + `docker-compose.yml`
- [x] Cleanup pass, build verification, GitHub release `v0.1.0`

---

## `v0.2.0` — Metadata Enrichment Pipeline (Free APIs + Optional AI Tagger)
**Goal:** Automatically enrich every liked track once and cache permanently in SQLite so we have rich Genres, Subgenres, Moods, and Artist Nationalities despite Spotify deprecating Audio Features.

- [ ] Rate-limited background enrichment queue with progress telemetry in UI
- [ ] **MusicBrainz** enricher (artist nationality/country, canonical genres/tags)
- [ ] **Last.fm** enricher (optional free API key for track/artist genre & mood tags)
- [ ] **Pluggable AI / LLM Batch Tagger** supporting:
  - Google Gemini
  - Anthropic Claude
  - OpenAI (ChatGPT / Codex)
  - Custom OpenAI-compatible endpoints (Ollama, OpenRouter, local proxies)
- [ ] Settings UI for configuring & testing enrichment providers
- [ ] Manual tag editing & single-track re-enrich in Library Explorer
- [ ] Documentation: `docs/ENRICHMENT_GUIDE.md`
- [ ] Cleanup pass, tests, GitHub release `v0.2.0`

---

## `v0.3.0` — Core Playlist Engine & Live Playlist Sync
**Goal:** Replicate all Standard and Premium `likedsongsmanager.com` playlist types with zero limits and automatic background syncing to Spotify.

- [ ] Rule evaluation engine + unit test suite
- [ ] Standard categories: **Mood** (6+ & custom), **Genre/Subgenre** (37+), **Decade** (1940s–2020s), **Nationality** (35+)
- [ ] Time & Utility categories: **Liked At** (Month, Rolling Month, Season N/S, Year), **Latest-N** sliding window (50/100/200/500), **Randomized** (Daily 50 / Weekly 200), **Everything & Partitions** (50/100/200)
- [ ] Automatic **10,000-track playlist overflow** (`Playlist 2`, `Playlist 3`, …)
- [ ] Playlists Hub UI: category browser, 1-click creation, managed playlist controls (pause/resume/force-sync/delete)
- [ ] Respect manual removals in Spotify + optional **True Unlike Sync** toggle per playlist
- [ ] Documentation: `docs/PLAYLIST_RULES.md`
- [ ] Cleanup pass, tests, GitHub release `v0.3.0`

---

## `v0.4.0` — Combination Rule Builder, Live Dry-Run & Track Overrides
**Goal:** Visual `AND`/`OR` playlist rule builder with instant preview before touching Spotify.

- [ ] Visual `AND` / `OR` Combination Rule Builder (`"Songs in this playlist must be..."`)
- [ ] **Live Dry-Run Preview** (instant matching count & track list against local SQLite cache)
- [ ] Per-playlist track overrides (**Pin** or **Exclude** individual tracks)
- [ ] Custom playlist naming templates & descriptions
- [ ] Cleanup pass, tests, GitHub release `v0.4.0`

---

## `v0.5.0` — Deezer Suggestions Engine & Staging Sandbox
**Goal:** Discover unowned tracks that fit any existing or new playlist using Deezer's free public similarity graph, tune suggestions with sliders, audition them with 30s previews, and push approved tracks into Spotify.

- [ ] **Deezer Similarity Client** (free, no API key): artist/track matching (ISRC + fuzzy), `/artist/{id}/related`, `/artist/{id}/radio`, `/artist/{id}/top`, `rank` popularity score, `bpm`, and 30s `preview` URLs
- [ ] **Strict Fuzzy Deduplication:** Normalizes titles & artists (stripping `- 20XX Remaster`, `- From "..." Soundtrack`, `(feat. ...)`, punctuation) so suggestions never duplicate tracks already in your Liked Songs or target playlists
- [ ] **Interactive Tuning Sliders:**
  - Suggestion count slider (e.g. `10` – `100` tracks)
  - Similarity / discovery depth slider (*Core Match* ↔ *Balanced* ↔ *Adventurous*)
  - Popularity / mainstream floor slider (*Known Hits Only* ↔ *Deeper Cuts* via Deezer `rank`)
- [ ] **Color-Coded Staging Queue (Temporary Capacity):**
  - Stage suggestions inside any existing managed playlist (visually distinguished with a `"Suggested"` badge) or into a brand-new draft playlist
  - Inline 30-second audio preview button per track
  - Checkboxes to select approved tracks + one-click **Dismiss / Never Suggest Again**
- [ ] **Push to Spotify:** Resolves approved Deezer tracks to Spotify URIs (ISRC lookup → title+artist fallback) and pushes them to the chosen existing or new Spotify playlist
- [ ] Documentation: `docs/SUGGESTIONS_ENGINE.md`
- [ ] Cleanup pass, tests, GitHub release `v0.5.0`

---

## `v0.6.0` — Library Analytics Dashboard & Sync Telemetry
**Goal:** Rich visual insights into your Liked Songs library and transparent server health monitoring.

- [ ] Interactive Analytics Dashboard (Decades, Top Genres/Subgenres, Moods, Nationalities, Monthly Liking Velocity & Streaks, Enrichment Coverage)
- [ ] Sync Activity Log & Health Panel (recent runs, tracks added/removed, API errors, retry controls)
- [ ] Cleanup pass, GitHub release `v0.6.0`

---

## `v1.0.0` — Production Hardening & Public Self-Host Release
**Goal:** Polished, secure, zero-friction public release ready for any homelab user.

- [ ] Optional app passcode/login lock for internet-exposed reverse proxies
- [ ] One-click JSON backup/export & restore for rules, overrides, and settings
- [ ] Mobile & responsive UI polish pass
- [ ] Full Homelab Reverse Proxy guides (Caddy, Nginx, Cloudflare Tunnel, Tailscale) + README screenshots
- [ ] Final fluff audit & cleanup, GitHub release `v1.0.0`
