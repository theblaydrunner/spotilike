<p align="center">
  <img src="docs/assets/banner.png" alt="Spotilike Banner" width="100%" />
</p>

<p align="center">
  <img src="docs/assets/logo.svg" alt="Spotilike Logo" width="76" />
</p>

<h1 align="center">Spotilike</h1>

<p align="center">
  <strong>Self-hosted, live-syncing Spotify Liked Songs Manager, MIR Sonic Science Studio &amp; Discovery Engine</strong><br />
  Unlimited smart playlists • Magnetic-Sand Sonic Octagon • Russell's 2D Mood Radar • Harmonic DJ Flow &amp; MMR Diversity • Spotify-Style Playlist Inspector • Rapid-Fire Triage Deck • Zero subscription fees
</p>

<p align="center">
  <a href="https://github.com/theblaydrunner/spotilike/releases/latest"><img src="https://img.shields.io/github/v/release/theblaydrunner/spotilike?style=flat-square&color=10b981" alt="Latest Release" /></a>
  <img src="https://img.shields.io/badge/Docker-Single%20Container-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker Single Container" />
  <img src="https://img.shields.io/badge/Node-24%20LTS%20%2B%20SQLite-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node 24 + SQLite" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-slate?style=flat-square" alt="MIT License" /></a>
</p>

---

## Live Screenshots (`v2.5.2`)

### Magnetic-Sand Sonic Octagon — Visual Playlist & Discovery Creator
Drag the glowing puck anywhere inside the 8-zone scientific octagon (*Adrenaline, Euphoric, Feel-Good, Warm & Cozy, Ambient, Melancholic, Midnight, Dark Force*) to blend Valence, Arousal, and BPM continuously — available in **Playlists** (your Liked Songs + optional infusion) and **Discover** (100% brand-new unowned songs).

<p align="center">
  <img src="docs/assets/screenshots/sonic-octagon.png" alt="Spotilike Magnetic Sand Sonic Octagon Creator" width="100%" />
</p>

### Visual Studio (`/visual`) — 4 Interactive 60 FPS Experiences
Switch between **Sonic Brain** (neural constellation & radar sweep), **2D Mood Radar** (Russell's Circumplex Valence × Arousal plane), **World Sound Map** (neon global artist atlas), and **3D Vinyl Crate & Color-Sorted Album Wall**.

| Sonic Brain — 60 FPS Neural Constellation | Russell's 2D Mood Radar (Valence × Arousal) |
| :---: | :---: |
| ![Sonic Brain](docs/assets/screenshots/sonic-brain.png) | ![2D Mood Radar](docs/assets/screenshots/mood-radar.png) |

| Global World Sound Atlas | 3D Vinyl Crate & Color-Sorted Mosaic Wall |
| :---: | :---: |
| ![World Sound Map](docs/assets/screenshots/world-sound-map.png) | ![3D Vinyl Crate](docs/assets/screenshots/vinyl-crate.png) |

### Rapid-Fire Triage Deck, Dashboard & Themes
| Rapid-Fire Swipe Triage Deck (`/triage`) | Dashboard & Rich AI Tags (`/`) |
| :---: | :---: |
| ![Rapid-Fire Triage Deck](docs/assets/screenshots/triage-deck.png) | ![Dashboard](docs/assets/screenshots/dashboard.png) |

| Frosted Glass + Left Sidebar | Clean Light Mode + Left Sidebar |
| :---: | :---: |
| ![Frosted Glass Theme](docs/assets/screenshots/glass-sidebar.png) | ![Clean Light Theme](docs/assets/screenshots/light-mode.png) |

---

## Complete Feature Outlay

### 1. MIR Sonic Science Engine (Works Free Without AI + Upgraded With AI)
- **Continuous Sonic DNA (`Valence`, `Arousal`, `BPM`, `Camelot Key`):** Every track receives continuous Russell Circumplex `(Valence, Arousal)` coordinates, tempo (real studio-measured BPM from Deezer's free public API + instant offline baseline), and Camelot Wheel harmonic keys (`1A`–`12B`) — zero AI required.
- **Selectable & Combinable Curation Strategies:** Pick per playlist inside **Create & Fine-Tune** or **Sonic Octagon**:
  - **All-In-One Hybrid (Default):** Combines Tag/Vibe relevance + RecSys **MMR Diversity** + **DJ Harmonic & BPM Flow**.
  - **DJ Harmonic & BPM Flow:** Nearest-neighbor pathfinding minimizing Camelot key clashes & jarring BPM jumps.
  - **RecSys MMR Balanced Diversity:** Prevents artist/sound clustering while maximizing theme fit.
  - **ISO Emotional Arc:** Smooth warmup → peak energy → graceful cooldown trajectory.
  - **Strict Tag & Vibe Rank Only:** Classic best-fit ranking.
- **Bespoke AI Deep Tagging (Optional & Token-Smart):** Connect Gemini (`gemini-3.5-flash-lite`), Claude, OpenAI, or Ollama/OpenRouter with a toggleable **Auto-Use AI Tags on New Likes** switch, **Manual One-Time AI Deep Tagging** (`Tag Next 50 / 200 / All`, 25 tracks/call), pre-run token estimates, and a real **Provider-Agnostic AI Usage Counter**.

### 2. Managed Playlists Hub, Sonic Octagon & Spotify-Style Inspector (`/playlists` & `/builder`)
- **160+ 1-Click Automated Presets:** **YOLO & Conceptual (14)** (`$$$`, `100 MPH`, `Heartbreak Hotel`, `Color Theory`, `Under 2:30 Bangers`, `The 6-Minute Epics`…), **Routines & Times**, **Places & Destinations**, **Activities & Scenarios**, **Vibes & Aesthetics**, **Living & Flow** (*Spotilike Now 4x/day*, *Exile & Return*, *Unplayed Vault*), plus core **Mood / Genre / Decade / Nationality / Liked-At / Latest-N / Partitions** — with **10,000-track auto-overflow**.
- **Dynamic Create & Fine-Tune Modal:** Intuitive left-to-right **Target Size & Selectivity** slider (`15 Elite` → `All Matches`) with quick chips (`25 Elite`, `50 Sweet Spot`, `100 Wide`, `All`), **Max Per Artist**, **Mainstream Floor**, **Curation Strategy**, and smart gap-fill / infusion options.
- **Spotify-Style Playlist Inspector:** Split-pane view listing all your created playlists on the left and live Spotify tracks on the right — clearly badged **`Master List`** vs **`New / Infused`**, with 30s previews, filters, sorting, and bulk **Add to Master List** (likes on Spotify, enriches, and updates all live playlists) or **Remove**.
- **Crowd-Wisdom Playlist DNA & AI Prompt Studio:** Scan 20–36 live public playlists (Deezer, ListenBrainz, Spotify) or type any natural-language vibe prompt to build live playlists in 1 click, with **Growth-Triggered Auto-Infuse** and **Designer Cover Art Studio**.
- **Visual `AND`/`OR` Rule Builder (`/builder`):** Combine genres, subgenres, moods, bespoke vibes, valence/arousal bounds, play counts, decades, and nationalities with live dry-run preview.

### 3. Multi-Source Discovery, Rapid-Fire Triage & Radar (`/discover`, `/triage` & `/radar`)
- **Multi-Source Discover (`/discover`):** Blend free zero-key **Deezer** (30s previews), **ListenBrainz**, optional **Last.fm**, and optional **AI** with **Consensus** scoring, tuning sliders, **Canonical Studio Album** resolution, and the **Sonic Octagon (All-New)** visual discovery generator.
- **Rapid-Fire Triage Deck (`/triage`):** Keyboard-driven card deck (`Space` = 30s preview, `←` = Skip/Dismiss, `→` = Like/Pin, `↑` = Add to Target Playlist, `Z` = Undo) across **Discover Queue**, **Orphan Likes**, and **Unplayed Vault**.
- **Radar, Archiver & Set-Math (`/radar`):** Auto-archive rotating Spotify playlists (Discover Weekly / Release Radar / Daylist), complete missing tracks from your favorite studio albums, and slice playlists with `A − B`, `A ∩ B`, and `A ∪ B` set math.

### 4. Visual Studio, Analytics, Deduplicator & Track Healer (`/visual`, `/analytics`, `/library`)
- **Visual Studio (`/visual`):** 4 interactive 60 FPS views — **Sonic Brain**, **2D Mood Radar**, **World Sound Map**, and **3D Vinyl Crate & Rainbow Color-Sorted Album Wall**.
- **Analytics & Sonic DNA Profile (`/analytics`):** Listening hours, avg BPM/Valence/Arousal, Top Camelot Keys, Top Bespoke AI Vibes, Top Subgenres, 24/7 Personal Play-Count Tracker + Extended Streaming History JSON importer.
- **Duplicate Edition Auditor (+ History & 1-Click Undo) & Track Healer:** Clean Deluxe/Remaster/Compilation clutter safely with **OG Liked** & **Play Count** awareness, undo any cleanup in 1 click, and heal greyed-out/unplayable tracks.
- **Automatic Unliked-Song Sync:** Incremental and Full syncs automatically detect when you unlike songs on Spotify and prune them from your local library and live playlists.

### 5. Self-Hosted Single-Container Architecture
- **Node 24 LTS + built-in `node:sqlite` (WAL mode):** Single Docker container, zero external DB dependencies, 6 live-switching themes, 4 navigation layouts (with drag-to-resize sidebar), 4-step Setup Wizard (works on HTTPS or plain LAN HTTP), Full JSON Backups & Snapshots, and optional `scrypt` Passcode Lock.

---

## Quick Start (Docker Compose)

Create a `docker-compose.yml` anywhere on your homelab or server:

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
      - PORT=3000
      - DATA_DIR=/app/data
```

Start it up:

```bash
docker compose up -d
```

Open **`http://<your-server-ip>:8788`** in your browser — the built-in **Setup Wizard** guides you through creating a free Spotify Developer App, connecting Spotify, and syncing your Liked Songs.

---

## Documentation

- [Setup Guide](docs/SETUP_GUIDE.md) — Spotify Developer App setup & LAN HTTP / HTTPS OAuth
- [Homelab Deployment](docs/HOMELAB_DEPLOY.md) — Docker Compose, persistent SQLite, reverse proxies & upgrades
- [Enrichment & Sonic DNA Guide](docs/ENRICHMENT_GUIDE.md) — Free Deep Sonic Scan (Deezer BPM), MusicBrainz, iTunes, Last.fm & Optional AI Deep Tagger
- [Playlist Rules](docs/PLAYLIST_RULES.md) — All 160+ presets, 10k overflow & True Unlike Sync
- [Rule Builder & Backups](docs/RULE_BUILDER_AND_BACKUPS.md) — Combination rules, curation filters & backup snapshots
- [Suggestions & Triage Guide](docs/SUGGESTIONS_ENGINE.md) — Multi-source discovery, Sonic Octagon (All-New), Triage Deck & Canonical Studio Album resolution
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
