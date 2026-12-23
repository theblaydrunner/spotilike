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

## `v0.2.0` — Metadata Enrichment Pipeline (Free APIs + Optional AI Tagger) ✅
**Goal:** Automatically enrich every liked track once and cache permanently in SQLite so we have rich Genres, Subgenres, Moods, and Artist Nationalities despite Spotify deprecating Audio Features.

- [x] Rate-limited background enrichment queue with progress telemetry in UI
- [x] **MusicBrainz** enricher (artist nationality/country, canonical genres/tags)
- [x] **Last.fm** enricher (optional free API key for track/artist genre & mood tags)
- [x] **Pluggable AI / LLM Batch Tagger** supporting:
  - Google Gemini
  - Anthropic Claude
  - OpenAI (ChatGPT / Codex)
  - Custom OpenAI-compatible endpoints (Ollama, OpenRouter, local proxies)
- [x] Settings UI for configuring & testing enrichment providers
- [x] Manual tag editing & single-track re-enrich in Library Explorer
- [x] Documentation: `docs/ENRICHMENT_GUIDE.md`
- [x] Cleanup pass, tests, GitHub release `v0.2.0`

---

## `v0.3.0` — Core Playlist Engine & Live Playlist Sync ✅
**Goal:** Replicate all Standard and Premium `likedsongsmanager.com` playlist types with zero limits and automatic background syncing to Spotify.

- [x] Rule evaluation engine + unit test suite
- [x] Standard categories: **Mood** (6+ & custom), **Genre/Subgenre** (37+), **Decade** (1940s–2020s), **Nationality** (35+)
- [x] Time & Utility categories: **Liked At** (Month, Rolling Month, Season N/S, Year), **Latest-N** sliding window (50/100/200/500), **Randomized** (Daily 50 / Weekly 200), **Everything & Partitions** (50/100/200)
- [x] Automatic **10,000-track playlist overflow** (`Playlist 2`, `Playlist 3`, …)
- [x] Playlists Hub UI: category browser, 1-click creation, managed playlist controls (pause/resume/force-sync/delete)
- [x] Respect manual removals in Spotify + optional **True Unlike Sync** toggle per playlist
- [x] Documentation: `docs/PLAYLIST_RULES.md`
- [x] Cleanup pass, tests, GitHub release `v0.3.0`

---

## `v0.4.0` — Combination Rule Builder, Curation Filters, Track Overrides & Full Backups ✅
**Goal:** Visual `AND`/`OR` playlist rule builder with instant preview, smart curation filters, playlist-level duplicate/variant protection, and full backup/restore snapshots.

- [x] Visual `AND` / `OR` Combination Rule Builder (`"Songs in this playlist must be..."`)
- [x] **Live Dry-Run Preview** (instant matching count & track list against local SQLite cache)
- [x] **Playlist-Level Auto-Dedup & Variant Filters:**
  - Canonical track fingerprinting to prevent duplicate/alternate versions (Remaster, Deluxe, Compilation, Single) in the same playlist with officialness ranking
  - Toggleable variant filters: *Exclude Live*, *Exclude Acoustic/Demo*, *Exclude Remix*, *Exclude Skits (`< 90s`)*
- [x] **Curation & Flow Controls:** Artist Cap per playlist (e.g. max 2–3 tracks per artist) + smart sort modes (*Recently Liked*, *Release Year*, *Interleaved Artists*, *Popularity*)
- [x] Per-playlist track overrides (**Pin** or **Exclude** individual tracks)
- [x] **Full Backup & Restore:** Downloadable JSON backup, named server snapshots (`/app/data/backups/`), and 1-click Merge/Replace restore
- [x] Documentation: `docs/RULE_BUILDER_AND_BACKUPS.md`
- [x] Cleanup pass, tests, GitHub release `v0.4.0`

---

## `v0.5.0` — Multi-Source Suggestions Engine, Staging Sandbox & AI Playlist Concepts ✅
**Goal:** Discover unowned tracks that fit any existing or new playlist using selectable/blended similarity sources (**Deezer**, **Last.fm**, and optional **AI**), tune suggestions with sliders, audition with 30s previews, push approved tracks via Canonical Studio Album resolution, and brainstorm AI-suggested playlists.

- [x] **Multi-Source Similarity Backends (toggleable or blended consensus):**
  - **Deezer** (free, no key): `/artist/{id}/related`, `/artist/{id}/radio`, `/artist/{id}/top`, `rank` popularity score, `bpm`, and 30s `preview` URLs
  - **Last.fm** (free API key): `track.getSimilar` with crowd-sourced match scores (`0.0–1.0`)
  - **Optional AI / LLM Curator:** Vibe-based discovery + **AI Suggested Playlist Concepts** (creative names, vibes, descriptions & 1-click live rules from your library)
- [x] **Strict Fuzzy Deduplication:** Normalizes titles & artists (stripping `- 20XX Remaster`, `- From "..." Soundtrack`, `(feat. ...)`, punctuation) so suggestions never duplicate tracks already in your Liked Songs or dismissed/muted items
- [x] **Interactive Tuning Sliders:**
  - Suggestion count slider (`10` – `100` tracks)
  - Similarity / discovery depth slider (*Core Match* ↔ *Balanced* ↔ *Adventurous*)
  - Popularity / mainstream floor slider (*Known Hits Only* ↔ *Deeper Cuts*)
- [x] **Color-Coded Staging Queue & Fast Triage UI (Temporary Capacity):**
  - Stage suggestions inside any existing managed playlist (visually distinguished with a `"Suggested"` badge) or into a brand-new draft playlist
  - **Filter & Sort controls:** Filter by **Artist** or **Source** (Deezer / Last.fm / Consensus / AI); sort by *Best Match*, *Popularity*, or *Artist*
  - **Low-friction bulk actions:** *Select Top 15*, *Select All Visible*, *Dismiss Track*, or *Mute Artist* (never suggest again)
  - Inline 30-second audio preview button per track (via Deezer `preview`)
- [x] **Canonical Album / "Officialness" Resolver (Toggleable) + Push to Spotify:**
  - Automatically ranks candidate Spotify releases by officialness: **Original Studio Album** > **Deluxe / Remaster** > **Single / EP** > **Compilation / Greatest Hits / Soundtrack**
  - Pushes approved tracks cleanly into the chosen existing or new Spotify playlist
- [x] Documentation: `docs/SUGGESTIONS_ENGINE.md`
- [x] Cleanup pass, tests, GitHub release `v0.5.0`

---

## `v0.6.0` — Library Duplicate Auditor, Analytics, Sync Telemetry & Discover/Hub Polish ✅
**Goal:** Solve Spotify's multi-edition/remaster clutter ("40 versions of Master of Puppets"), deliver rich visual insights into your library and server health, and refine the Playlists Hub & Discover workflow.

- [x] **Duplicate & Alternate-Version Auditor (`/analytics` → Duplicate Auditor):**
  - Groups liked songs by canonical `(title, artist)` to surface duplicate editions (Deluxe, Remaster, Compilation, Greatest Hits, Single, Live) side-by-side
  - Highlights the **Recommended Canonical Studio Edition** and lets you safely keep your preferred version and clean duplicates from Spotify Liked Songs
- [x] **Interactive Analytics Dashboard (`/analytics`):** Listening hours, unique artists, enrichment coverage, Decades, Top Genres, Top Artists, Moods, Nationalities, Monthly Liking Velocity, and Recent Sync Health log
- [x] **Playlists Hub & Discover Refinements:**
  - **AI Suggested** playlist concepts tab directly inside the **Playlists Hub** (`/playlists`)
  - **Core Genre Focus** filter, **Sort Tabs** (*Best Match*, *Popular*, *Artist A–Z*), **`25`/`50`/`100` per-page pagination**, and **Add Directly to Spotify Liked Songs** (per-track heart + bulk Like Selected) in `/discover`
- [x] Cleanup pass, tests, GitHub release `v0.6.0`

---

## `v1.0.0` — Production Hardening, Free Zero-Key Providers & Public Self-Host Release ✅
**Goal:** Polished, secure, zero-friction public release ready for any homelab user — working 100% free out of the box with zero required third-party API keys.

- [x] **iTunes Search Genre Enricher** (Free, no key, enabled by default) for accurate primary genres out of the box
- [x] **ListenBrainz Collaborative Similarity** (Free, no key, enabled by default) for 100% free multi-source Consensus discovery alongside Deezer
- [x] **Optional App Passcode Lock** (`scrypt` salted hash + signed `HttpOnly` session cookie) for internet-exposed reverse proxies
- [x] **Mobile Responsive Navbar Drawer** for smooth phone & tablet navigation
- [x] One-click JSON backup/export, named server snapshots & Merge/Replace restore
- [x] Full docs (`README.md`, `ROADMAP.md`, `CHANGELOG.md`, `docs/*`) + GHCR multi-arch Docker image + copy-paste `docker-compose.yml`
- [x] Final fluff audit & cleanup, 18 passing tests, GitHub release `v1.0.0`
