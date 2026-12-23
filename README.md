<p align="center">
  <img src="docs/assets/banner.png" alt="Spotilike — Self-Hosted Live Spotify Liked Songs Manager" width="100%" />
</p>

<p align="center">
  <strong>Self-hosted, live-syncing Spotify Liked Songs Manager with zero paywalls, zero playlist caps, and pluggable AI metadata enrichment.</strong>
</p>

<p align="center">
  <a href="ROADMAP.md">Roadmap</a> •
  <a href="CHANGELOG.md">Changelog</a> •
  <a href="docs/SETUP_GUIDE.md">Setup Guide</a> •
  <a href="docs/HOMELAB_DEPLOY.md">Homelab Docker Deploy</a> •
  <a href="docs/RELEASE_PROCESS.md">Release Process</a>
</p>

---

## Why Spotilike?

Spotify's Liked Songs library quickly grows into thousands of tracks with no easy way to organize, share, or filter them into dynamic playlists across devices. **Spotilike** runs 24/7 in a single lightweight Docker container on your own server, watches your Liked Songs continuously, enriches every track's metadata once, and automatically keeps all your smart playlists up to date.

### Key Highlights
- **One-Command Docker Setup + In-App Setup Wizard:** Run `docker compose up -d`, open the UI, and connect Spotify in 4 guided steps — no manual `.env` wrestling required.
- **Zero Artificial Limits:** Unlimited liked songs, unlimited managed playlists, no 6-month re-login lockouts.
- **2026 Spotify API Ready:** Built for Spotify's current Web API & Development Mode rules (5-user personal allowlist + Premium account) with external metadata enrichment to replace Spotify's deprecated Audio Features.
- **Pluggable Metadata Enrichment:** Free **MusicBrainz** (artist nationality & tags) + optional **Last.fm** (genres & moods) + optional **AI Tagger** (**Gemini**, **Claude**, **OpenAI**, or any **OpenAI-compatible / Ollama** endpoint).
- **Full Playlist Automation:** Mood, Genre/Subgenre, Decade, Nationality, Liked-At (Month/Season/Year), Latest-N sliding windows, Daily/Weekly Randomized, Partitions with 10,000-track auto-overflow, and visual `AND`/`OR` Combination Rules.
- **Extra Spices:** Live rule dry-run previews, optional **True Unlike Sync** per playlist, manual track pin/exclude overrides, and a Library Analytics Dashboard.

---

## Quickstart (Copy-Paste Docker Compose / Portainer)

No cloning required — copy this block into a `docker-compose.yml` file (or paste it straight into **Portainer → Stacks**):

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

Run `docker compose up -d`, then open **`http://<server-ip>:8788`** (or your HTTPS reverse-proxy domain) and follow the **in-app Setup Wizard**.

> See [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md) for creating your free Spotify Developer App and [docs/HOMELAB_DEPLOY.md](docs/HOMELAB_DEPLOY.md) for reverse-proxy / HTTPS homelab setups.

---

## Release Roadmap

| Version | Focus | Status |
| :--- | :--- | :--- |
| **`v0.1.0`** | Foundation, Branding, Setup Wizard, Live Liked Songs Sync, Library Explorer & Docker | ✅ Released |
| **`v0.2.0`** | Metadata Enrichment Pipeline (MusicBrainz + Last.fm + Pluggable AI Tagger) | ✅ Released |
| **`v0.3.0`** | Core Playlist Engine (All Categories, Live Playlist Sync, Overflow, Unlike Sync) | ✅ Released |
| **`v0.4.0`** | Combination Rule Builder, Live Dry-Run, Variant/Dedup Filters, Overrides & Backups | ✅ Released |
| **`v0.5.0`** | **Multi-Source Suggestions Engine** (Deezer + Last.fm + AI, Sliders, 30s Previews & AI Playlists) | ✅ Released |
| **`v0.6.0`** | **Duplicate/Edition Auditor**, Library Analytics Dashboard & Discover/Hub Polish | ✅ Released |
| **`v1.0.0`** | **Production Release:** iTunes Genres, ListenBrainz Similarity, Passcode Lock & Mobile Polish | ✅ Released |
| **`v1.1.0`** | **Personal Play Counts:** 24/7 Play-History Poller, Streaming History Importer & Play-Count Dedup/Filters | ✅ Released |
| **`v1.2.0`** | **Living Playlists & Flow:** Exile & Return, Unplayed Vault, 4x/Day Dayparting, True Smart Shuffle & Energy Curves | ✅ Released |
| **`v1.3.0`** | **Radar & Set Math:** Daylist/Discover Archiver, Album Completionist Radar, Orphan Likes & Venn/Subtract | ✅ Released |
| **`v1.4.0`** | **Visual Polish & Self-Healing:** Auto-Generated Spotify Cover Art & Greyed-Out Track Healer | Next Up |
| **`v1.5.0`** | **"Sonic Brain" Mind Map:** Animated 60 FPS Electric Neural Graph & Radar Visualizer | Planned |

Full milestone details live in [ROADMAP.md](ROADMAP.md).

---

## Architecture

- **Single Container:** Node.js 24 LTS + Express + React (Vite + Tailwind CSS) + built-in SQLite (`node:sqlite` in WAL mode).
- **Persistent Volume:** All tokens, cached track metadata, playlist rules, and sync logs live cleanly in `/app/data/spotilike.db`.
- **Background Worker:** Lightweight incremental polling (`GET /me/tracks`, stopping at the first already-known track — typically 1 API call per cycle) + automatic OAuth token refresh.

---

## License

MIT
