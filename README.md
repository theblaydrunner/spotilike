<p align="center">
  <img src="docs/assets/logo.svg" width="92" alt="Spotilike logo" />
</p>

<h1 align="center">Spotilike</h1>

<p align="center">
  <b>Your Spotify Liked Songs, engineered into living playlists.</b><br />
  Self-hosted, live-syncing, MIR-powered curation studio — one small Docker container.
</p>

<p align="center">
  <a href="#quick-start"><b>Quick Start</b></a> ·
  <a href="docs/SETUP_GUIDE.md">Setup Guide</a> ·
  <a href="docs/ENRICHMENT_GUIDE.md">Sonic DNA &amp; AI</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <a href="https://github.com/theblaydrunner/spotilike/releases/latest"><img src="https://img.shields.io/github/v/release/theblaydrunner/spotilike?label=version&color=10b981&style=flat" alt="Latest release" /></a>
  <a href="https://github.com/theblaydrunner/spotilike/stargazers"><img src="https://img.shields.io/github/stars/theblaydrunner/spotilike?style=flat&label=stars&color=10b981" alt="GitHub stars" /></a>
  <img src="https://img.shields.io/badge/Docker-amd64%20%7C%20arm64-10b981?style=flat" alt="Docker amd64 and arm64" />
  <img src="https://img.shields.io/badge/Node%2024-Built--in%20SQLite-10b981?style=flat" alt="Node 24 and SQLite" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-10b981?style=flat" alt="MIT License" /></a>
</p>

<p align="center">
  <img src="docs/assets/demos/sonic-octagon.gif" alt="Spotilike Magnetic-Sand Sonic Octagon Visual Playlist Creator" width="100%" />
</p>

<table align="center">
  <tr>
    <td align="center" width="25%"><h3>∞</h3>live-syncing playlists<br /><sub>Zero track caps · 10k auto-overflow</sub></td>
    <td align="center" width="25%"><h3>5</h3>MIR science strategies<br /><sub>Harmonic DJ · MMR · ISO · Hybrid</sub></td>
    <td align="center" width="25%"><h3>1</h3>single Docker container<br /><sub>Node 24 + built-in SQLite WAL</sub></td>
    <td align="center" width="25%"><h3>$0</h3>subscription fees<br /><sub>Works 100% free — AI optional</sub></td>
  </tr>
</table>

---

## Why Spotilike

- **Goes far beyond flat genre tags.** Every track gets continuous **Russell Circumplex `(Valence, Arousal)`** coordinates, real studio-measured **Deezer BPM**, and **Camelot Wheel (`1A`–`12B`)** harmonic keys — powering **Harmonic DJ Flow**, **RecSys MMR Diversity**, and **ISO Emotional Arcs** out of the box with zero AI required.
- **Visual curation that actually feels fun.** Drag a glowing puck through a magnetic-sand **Sonic Octagon**, explore your library as a 60 FPS **Sonic Brain**, plot songs on a **2D Mood Radar**, or flip through a **3D Vinyl Crate & Rainbow Album Wall**.
- **Built for real Spotify libraries.** Automatically prunes songs you unlike on Spotify, cleans up Deluxe/Remaster duplicates with **1-click Undo**, heals greyed-out tracks, and lets you audit **New / Infused** songs vs your **Master List** in a Spotify-style **Playlist Inspector**.
- **AI on your terms.** Plug in Gemini, Claude, OpenAI, or local Ollama for bespoke vibes (*Slow Burn*, *Late Night Drive*), **AI Prompt Studio**, and **AI Infusion** — with an independent **Auto-Use AI Tags** toggle, one-time batch tagging (25 songs/call), and a live token counter.
- **Zero fluff to self-host.** One `docker-compose.yml`, an in-app 4-step Setup Wizard (works over HTTPS or plain LAN HTTP), 6 live themes, 4 navigation layouts, full JSON backups, and optional `scrypt` passcode lock.

---

## Features in Motion

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/demos/sonic-brain.gif" alt="Sonic Brain 60 FPS Visualizer" width="100%" />
      <p><b>Sonic Brain &amp; 2D Mood Radar</b><br />
      Explore artists, genres, moods, and decades as a live 60 FPS neural constellation or Russell's Valence × Arousal plane — click any cluster to spawn a live Spotify playlist.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/demos/vinyl-crate.gif" alt="3D Vinyl Crate and Rainbow Color Mosaic Wall" width="100%" />
      <p><b>3D Vinyl Crate &amp; Rainbow Album Wall</b><br />
      Flip through physical record sleeves with spinning vinyl and 30s previews, or sort your entire album collection into a live HSL color spectrum mosaic.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/triage-deck.png" alt="Rapid-Fire Triage Deck" width="100%" />
      <p><b>Rapid-Fire Swipe Triage Deck</b><br />
      Curate 50+ tracks in 2 minutes using keyboard shortcuts (<code>Space</code> preview, <code>←</code> skip, <code>→</code> like/pin, <code>↑</code> add to playlist, <code>Z</code> undo) across Discover, Orphan Likes, and Unplayed Vault.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/mood-radar.png" alt="Russell 2D Mood Radar" width="100%" />
      <p><b>Russell's 2D Mood Radar</b><br />
      Drag a target ring anywhere on the continuous Valence × Arousal plane to isolate an exact emotional zone and spin up a live Hybrid-sequenced playlist in 1 click.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/glass-sidebar.png" alt="Frosted Glass Theme with Left Sidebar" width="100%" />
      <p><b>6 Themes &amp; 4 Navigation Layouts</b><br />
      Switch live between <i>Obsidian Emerald</i>, <i>Frosted Glass</i>, <i>Midnight Violet</i>, <i>OLED Black</i>, <i>Warm Vinyl</i>, and <i>Clean Light</i> with a drag-to-resize sidebar, icon rail, top bar, or zen mode.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/assets/screenshots/dashboard.png" alt="Dashboard with Rich AI Tags" width="100%" />
      <p><b>Live Sync, Playlist Inspector &amp; Analytics</b><br />
      Track 24/7 personal play counts, inspect <i>Master List</i> vs <i>New / Infused</i> tracks in a Spotify-style split view, and deduplicate Deluxe/Remaster editions with 1-click Undo.</p>
    </td>
  </tr>
</table>

---

## Quick Start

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

Start the container:

```bash
docker compose up -d
```

Open **`http://<your-server-ip>:8788`** in your browser — the built-in **4-Step Setup Wizard** walks you through creating a free Spotify Developer App, connecting Spotify, and syncing your Liked Songs.

---

## Full Capabilities

| Area | What's Included |
| :--- | :--- |
| **Playlists Hub & Inspector** | 160+ presets (*YOLO & Conceptual*, *Routines*, *Places*, *Scenarios*, *Vibes*, *Living & Flow*, *Mood/Genre/Decade/Nationality*), Dynamic Selectivity slider (`15 Elite` → `All`), Spotify-style **Playlist Inspector**, **Crowd-Wisdom Playlist DNA**, **AI Prompt Studio**, **Growth-Triggered Auto-Infuse**, **Designer Cover Art Studio**, and 10k auto-overflow. |
| **MIR Science Engine** | Continuous **Valence / Arousal / BPM / Camelot Key** Sonic DNA, **Free Deep Sonic Scan** (Deezer BPM, 0 tokens), **All-In-One Hybrid**, **DJ Harmonic & BPM Flow**, **RecSys MMR Diversity**, **ISO Emotional Arc**, and **Magnetic-Sand Sonic Octagon** in both Playlists & Discover. |
| **Discovery & Triage** | Multi-source **Discover** (Deezer 30s previews + ListenBrainz + Last.fm + AI Consensus), **Sonic Octagon (All-New)**, **Rapid-Fire Triage Deck**, **Album Completionist Radar**, **Rotating Playlist Auto-Archiver**, **Set-Math Lab** (`A − B`, `A ∩ B`, `A ∪ B`), and **Canonical Studio Album** resolution. |
| **Library & Hygiene** | 24/7 **Personal Play-Count Tracker** + Extended Streaming History JSON importer, **Duplicate Edition Auditor** with **History & 1-Click Undo**, **Greyed-Out Track Healer**, **BPM / Energy / Valence** sorting, **Orphan Likes Inbox**, and automatic unliked-song pruning. |

---

## Documentation

- [Setup Guide](docs/SETUP_GUIDE.md) — Spotify Developer App setup & LAN HTTP / HTTPS OAuth
- [Homelab Deployment](docs/HOMELAB_DEPLOY.md) — Docker Compose, persistent SQLite, reverse proxies & upgrades
- [Enrichment & Sonic DNA Guide](docs/ENRICHMENT_GUIDE.md) — Free Deezer BPM, MusicBrainz, iTunes, Last.fm & Optional AI Deep Tagger
- [Playlist Rules](docs/PLAYLIST_RULES.md) — All 160+ presets, 10k overflow & True Unlike Sync
- [Rule Builder & Backups](docs/RULE_BUILDER_AND_BACKUPS.md) — Combination rules, curation filters & backup snapshots
- [Suggestions & Triage Guide](docs/SUGGESTIONS_ENGINE.md) — Multi-source discovery, Sonic Octagon (All-New) & Triage Deck
- [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)

---

## Local Development

```bash
npm run install:all
npm run test
npm run build
```

## License

[MIT](LICENSE)
