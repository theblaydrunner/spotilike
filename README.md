<p align="center">
  <img src="docs/assets/banner.png" alt="Spotilike Banner" width="100%" />
</p>

<p align="center">
  <img src="docs/assets/logo.svg" alt="Spotilike Logo" width="76" />
</p>

<h1 align="center">Spotilike</h1>

<p align="center">
  <strong>Self-hosted, live-syncing Spotify Liked Songs Manager &amp; Curation Studio</strong><br />
  Unlimited smart playlists • Living &amp; Flow mixes • Multi-source discovery • Duplicate Auditor with 1-click Undo • Sonic Brain 60 FPS Visualizer • Zero subscription fees
</p>

<p align="center">
  <a href="https://github.com/theblaydrunner/spotilike/releases/latest"><img src="https://img.shields.io/github/v/release/theblaydrunner/spotilike?style=flat-square&color=10b981" alt="Latest Release" /></a>
  <img src="https://img.shields.io/badge/Docker-Single%20Container-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Single Container" />
  <img src="https://img.shields.io/badge/Node-24%20LTS%20%2B%20SQLite-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node 24 + SQLite" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-slate?style=flat-square" alt="MIT License" /></a>
</p>

---

## Screenshots

### Sonic Brain — 60 FPS Animated Mind Map & Radar Visualizer
Explore your entire Liked Songs library as a live, interactive force-directed neural constellation or rotating Sonic Radar Sweep — click any node to inspect tracks and spawn a live Spotify playlist in 1 click.

<p align="center">
  <img src="docs/assets/screenshots/sonic-brain.png" alt="Spotilike Sonic Brain Visualizer" width="100%" />
</p>

### Themes & Customizable Navigation Layouts
Switch live between **6 curated themes** (*Obsidian Emerald*, *Frosted Glass*, *Midnight Violet*, *OLED Pure Black*, *Warm Vinyl*, and *Clean Light*) and **4 navigation modes** (*Top Bar*, *Resizable Left Sidebar*, *Collapsed Icon Rail*, and *Zen Auto-Hide*).

| Frosted Glass + Left Sidebar | Clean Light Mode + Left Sidebar |
| :---: | :---: |
| ![Frosted Glass Theme](docs/assets/screenshots/glass-sidebar.png) | ![Clean Light Theme](docs/assets/screenshots/light-mode.png) |

| Dashboard & Live Sync | Managed Playlists Hub |
| :---: | :---: |
| ![Dashboard](docs/assets/screenshots/dashboard.png) | ![Playlists Hub](docs/assets/screenshots/playlists.png) |

| Library Analytics, Duplicate Auditor & Track Healer |
| :---: |
| ![Library Analytics](docs/assets/screenshots/analytics.png) |

---

## Complete Feature Outlay

### 1. Live-Syncing Automated Playlists Hub (`/playlists` & `/builder`)
- **110+ 1-Click Presets:** Auto-updating playlists across **Mood**, **Genre (37+)**, **Decade**, **Artist Nationality (35+)**, **Liked-At** (Month/Season/Year), **Latest N**, **Randomized**, and **Everything/Partitions** — with automatic **10,000-track overflow**.
- **Visual `AND`/`OR` Rule Builder:** Combine any fields (`genre`, `mood`, `decade`, `nationality`, `artist`, `liked_year`, `vibe`, `min_plays`, `max_plays`) with `IS` / `IS NOT` negation and instant **Live Dry-Run Preview**.
- **Curation & Dedup Filters:** Canonical album deduplication, toggleable *Exclude Live / Acoustic / Remix / Skits*, *Max Tracks per Artist*, *Interleaved Artists*, and per-playlist **Pin / Exclude** track overrides.
- **Living & Flow Mixes:**
  - **Spotilike Now (4x/Day Daylist):** Rewrites itself automatically at `07:00`, `12:00`, `17:00`, and `22:00`.
  - **Exile & Return** (forgotten gems that rotate out once played) & **Unplayed Vault**.
  - **Anti-Fatigue True Shuffle**, **Energy Ramp-Up**, and **Energy Bell Curve** sequencing.
- **Designer Cover Art Studio:** Render cohesive 600×600 dark-mode covers (`2×2 Collage`, `Minimalist`, or `Vinyl Glow`) with 6 mood palettes and push directly to Spotify (`PUT /v1/playlists/{id}/images`).
- **Folder Organization:** Global Spotify naming prefix (`[SL] `, `⚡ `, or custom) with 1-click bulk rename of existing playlists + in-app folder grouping.

### 2. Multi-Source Discovery, Radar & Set-Math (`/discover` & `/radar`)
- **Multi-Source Suggestions Engine:** Blend free zero-key **Deezer** (with 30s audio previews), free zero-key **ListenBrainz**, optional **Last.fm**, and optional **AI Curators** (Gemini, Claude, OpenAI, Ollama) with consensus scoring, tuning sliders, core genre filters, pagination, and **Canonical Studio Album** resolution.
- **Rotating Playlist Auto-Archiver:** Automatically snapshot Discover Weekly, Release Radar, or Daylist into permanent Spotify archive playlists on a daily or weekly schedule.
- **Album Completionist Radar:** Spots studio albums where you've already liked 3+ tracks and surfaces the missing deep cuts with 30s previews and 1-click Like.
- **Playlist Set-Math Lab:** Compute `A − B`, `A ∩ B`, `B − A`, and `A ∪ B` across your playlists and push results straight to Spotify.

### 3. Analytics, Play Counts, Deduplicator & Track Healer (`/analytics` & `/library`)
- **24/7 Personal Play-Count Tracker:** Background polling of Spotify Recently Played every 20 minutes + **Spotify Extended Streaming History JSON** uploader to backfill lifetime play counts.
- **Duplicate Edition Auditor + History & Undo:** Groups alternate Deluxe/Remaster/Compilation editions side-by-side with **Date Added**, **OG Liked** badge, personal **Play Count**, and **Officialness Score**. Includes a dedicated **History & Undo** log to re-like and restore any cleaned track in 1 click.
- **Greyed-Out & Relinked Track Healer:** Scans your library against Spotify's live market catalog and swaps unavailable or silently relinked tracks for playable canonical studio editions.
- **Orphan Likes Inbox & Inline Tagging (`/library`):** Isolate Liked Songs not yet matched by any playlist, edit genres/moods/nationality inline, or re-enrich single tracks.

### 4. Zero-Bloat Self-Hosted Architecture
- **Single Docker Container:** Node 24 LTS + built-in `node:sqlite` (WAL mode) — no separate database container, zero native C++ build dependencies, multi-arch `amd64` / `arm64`.
- **4-Step In-App Setup Wizard:** Works over HTTPS or plain LAN HTTP (`192.168.x.x`) with Spotify's 2026 loopback OAuth flow.
- **Full Backup & Restore + Passcode Lock:** Export/import complete JSON backups, manage named server snapshots, and optionally lock the UI behind a salted `scrypt` passcode.

---

## Quick Start (Docker Compose)

Create a `docker-compose.yml` file anywhere on your homelab or server:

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
    environment:
      - TZ=UTC
```

Start it up:

```bash
docker compose up -d
```

Then open **`http://<your-server-ip>:8788`** in your browser — the built-in **Setup Wizard** walks you through creating a free Spotify Developer App, entering your Client ID & Secret, connecting Spotify, and syncing your Liked Songs.

---

## Documentation

- [Setup Guide](docs/SETUP_GUIDE.md) — Spotify Developer App setup & LAN HTTP / HTTPS OAuth
- [Homelab Deployment](docs/HOMELAB_DEPLOY.md) — Docker Compose, persistent SQLite, reverse proxies & upgrades
- [Enrichment Guide](docs/ENRICHMENT_GUIDE.md) — MusicBrainz, iTunes, Last.fm & AI Tagger (Gemini / Claude / OpenAI / Ollama)
- [Playlist Rules](docs/PLAYLIST_RULES.md) — All 110+ presets, 10k overflow & True Unlike Sync
- [Rule Builder & Backups](docs/RULE_BUILDER_AND_BACKUPS.md) — Combination rules, curation filters & backup snapshots
- [Suggestions Engine](docs/SUGGESTIONS_ENGINE.md) — Multi-source discovery, staging & Canonical Studio Album resolution
- [Roadmap](ROADMAP.md) & [Changelog](CHANGELOG.md)

---

## Local Development

```bash
npm run install:all
npm run test
npm run build
```

## License

[MIT](LICENSE)
