# Spotilike — Scope of Works & Version Roadmap

This document tracks the full scope of works, version splits, and deliverables for **Spotilike** from `v0.1.0` to `v2.5.2`. Every milestone ships with updated documentation, a cleanup pass, verified builds/tests, and a tagged GitHub release.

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

---

## `v1.1.0` — Personal Play Counts & Streaming History Import ✅
**Goal:** Bring real personal play counts into deduplication, rules, sorting, and analytics.

- [x] 24/7 background Spotify Recently Played poller (`play_history` + `tracks.play_count`)
- [x] Spotify Extended Streaming History JSON importer (`Streaming_History_Audio_*.json`, skips `< 30s` ignored)
- [x] Play counts in Duplicate Auditor (*Prefer Studio Album* vs *Prefer Most Played*), Rule Builder (`Min`/`Max Play Count`, `Dedup Edition Priority`), Library Explorer, and Analytics (*Most Played Tracks*)
- [x] Cleanup pass, 19 passing tests, GitHub release `v1.1.0`

---

## `v1.2.0` — Living Playlists & Anti-Fatigue Flow ✅
**Goal:** Turn your library into a self-rotating, time-aware listening engine that beats Spotify's biased shuffle.

- [x] **Exile & Return (Forgotten Gems):** Auto-surfaces tracks liked > 6 months ago with 0 plays in the last 90–180 days, rotating them out automatically once listened to
- [x] **The Unplayed Vault (Digital Archaeology):** Weekly rotating 25–50 tracks where `play_count === 0` and `added_at > 30 days ago`
- [x] **Self-Hosted Dayparting Playlist ("Spotilike Now"):** Single pinned Spotify playlist that rewrites itself 4x/day (Morning / Midday / Gym-Commute / Late Night) from your Liked Songs
- [x] **Anti-Fatigue "True Smart Shuffle":** Daily/weekly playlist reordering weighted against `last_played_at` + interleaved artists + decade spread (play with Spotify Shuffle OFF)
- [x] **Energy / BPM Curve Sequencing:** Warm-Up → Peak → Cool-Down bell curve and Ramp-Up flow sorting using mood & genre energy modeling
- [x] Docs, tests, cleanup pass, GitHub release `v1.2.0`

---

## `v1.3.0` — Radar, Playlist Archiver & Set-Math Curation ✅
**Goal:** Never lose a rotating Spotify playlist, uncover missing deep cuts from albums you already love, and slice playlists with set math.

- [x] **Discover Weekly / Release Radar / Daylist Archiver:** Scheduled auto-snapshotting of rotating Spotify playlists into permanent archive playlists before Spotify wipes them
- [x] **Album Completionist Radar:** Spots studio albums where you've already liked 3+ tracks and surfaces the remaining tracks from those exact albums with 30s previews & 1-click Like
- [x] **"Orphan Likes" Inbox View:** Dedicated Library filter showing Liked Songs not yet matched by any managed playlist
- [x] **Playlist Set Math (Venn / Overlap / Subtract):** Compare overlap between any 2+ playlists or virtual play sets and push `A − B`, `A ∩ B`, `B − A`, or `A ∪ B` straight to Spotify
- [x] Docs, tests, cleanup pass, GitHub release `v1.3.0`

---

## `v1.4.0` — Designer Cover Art, Library Self-Healing & Folder Organization ✅
**Goal:** Make your Spotify sidebar look designer-curated, keep Spotilike playlists neatly grouped for Spotify folders, and automatically heal silently removed tracks.

- [x] **Auto-Generated Cohesive Cover Art:** Renders clean minimalist dark-mode cover art (custom typography + mood gradient + 2x2 top album collage + Vinyl Glow) and uploads directly to Spotify (`PUT /v1/playlists/{id}/images`)
- [x] **Greyed-Out / Relinked Track Healer:** Flags unavailable/region-locked tracks in your Liked Songs and offers 1-click swaps to the active canonical studio edition
- [x] **Playlist Naming Prefix & In-App Folders:** Global Spotify naming prefix (`[SL] `, `⚡ `, custom) with bulk rename of existing playlists + in-app folder grouping in Playlists Hub
- [x] Docs, tests, cleanup pass, GitHub release `v1.4.0`

---

## `v1.5.0` — "Sonic Brain" Animated Mind Map & Radar Visualizer ✅
**Goal:** Turn your entire music library into a living, interactive 60 FPS neural constellation showing how your artists, genres, moods, decades, and tracks connect.

- [x] **Interactive HTML5 Canvas Force-Directed Graph (`/brain`):** Smooth 60 FPS pan/zoom node network built directly from your SQLite library & similarity graph
- [x] **Two Visual Modes:**
  - **Electric Neural Brain:** Glowing emerald/violet/amber/sky nodes with animated synaptic energy pulses firing along connected edges
  - **Sonic Radar Sweep:** Rotating radar pulse illuminating clusters by Decade, Mood, or Genre
- [x] **Interactive Actions:** Hover any node to spotlight its connected web; click to inspect tags/play counts & top tracks, or **Spawn a Live Playlist** directly from any cluster
- [x] Cleanup pass, docs, GitHub release `v1.5.0`

---

## `v1.6.0` — Themes, Glassmorphism & Customizable Navigation Layout ✅
**Goal:** Give Spotilike a fully customizable look-and-feel with multiple curated themes, glassmorphism, light mode, and flexible sidebar/topbar navigation.

- [x] **Curated Theme Engine (Instant Live Switching + Saved Preference):**
  - **Obsidian Emerald** (classic Spotilike dark)
  - **Frosted Glass** (translucent backdrop-blur cards over an ambient mesh gradient)
  - **Midnight Violet** (deep synthwave/violet glow)
  - **OLED Pure Black** (true `#000000` high-contrast dark)
  - **Warm Vinyl** (rich espresso & amber studio tones)
  - **Clean Light Mode** (crisp daylight UI with high-contrast slate & emerald)
- [x] **Navigation Layout Modes:**
  - **Top Bar** (current horizontal header)
  - **Left Sidebar** (Spotify-style vertical sidebar with full labels)
  - **Collapsed Icon Rail / Auto-Hide Bar** (maximize screen real estate for Library, Analytics, and Sonic Brain)
- [x] **Quick Theme & Layout Switcher** accessible both in Settings and via a 1-click palette toggle in the header/sidebar
- [x] Docs, build verification, GitHub release `v1.6.0`

---

## `v1.7.0` — Polish Pass, Light Mode Overhaul, Resizable Sidebar & GitHub Showcase ✅
**Goal:** Final production polish across themes, layout ergonomics, settings organization, copy, and GitHub presentation.

- [x] **Light Mode Color Overhaul:** Fixed contrast, hover states, inputs, status tints, and dark-canvas preservation for Sonic Brain
- [x] **Resizable Left Sidebar:** Interactive drag-to-resize handle + Settings slider (`185px`–`360px`, double-click to reset)
- [x] **Tabbed Settings Buckets:** Reorganized Settings into 5 clean category tabs
- [x] **Clean Product Copy & Tooltips:** Removed informal copy and added helpful navigation tooltips
- [x] **Live Screenshots & GitHub Showcase:** Updated `README.md` with fresh screenshots and complete feature outlay
- [x] Cleanup pass, build verification, GitHub release `v1.7.0`

---

## `v1.8.0` — Curated Playlists Hub Expansion & AI Prompt Studio ✅
**Goal:** Move beyond basic genre sorting with 42 handcrafted thematic presets across daily routines, destinations, scenarios, and conceptual aesthetics — plus a Prompt-to-Playlist AI Studio.

- [x] **4 New Curated Sections (42 Presets):** *Routines & Times*, *Places & Destinations*, *Activities & Scenarios*, and *Vibes & Aesthetics*
- [x] **Prompt-to-Playlist AI Studio:** Natural-language prompt box + example chips to generate custom live rules from your library
- [x] **Clean Naming & Global Search:** Removed redundant `"Likes"` suffixes from all preset names; search filters across all 150+ presets
- [x] Docs, unit tests, build verification, GitHub release `v1.8.0`

---

## `v1.9.0` — Crowd-Wisdom Playlist DNA Engine ✅
**Goal:** Mine real human-curated & editorial public playlists across Deezer, ListenBrainz, and Spotify to score your Liked Songs by consensus, surface unowned crowd favorites, and build Likes-Only, Hybrid, or 100% All-New playlists.

- [x] **Multi-Source Public Playlist Harvester:** Queries Deezer Editorial/Public, ListenBrainz JSPF Community, and Spotify Public playlists with Quick/Deep depth & **Rotate Fresh Batch**
- [x] **3-Mode Playlist Creator:** *Filter My Likes Only*, *Hybrid (My Likes + New)*, and *All New Songs (Discovery)* with Canonical Studio Album resolution
- [x] **Discover Integration & Live DNA Rules:** Send crowd favorites straight to `/discover` staging or save learned Artist/Genre DNA as a live-syncing rule
- [x] Docs, unit tests, build verification, GitHub release `v1.9.0`

---

## `v2.0.0` — YOLO Conceptual Presets, Curated Tuning Sliders & Growth-Triggered Auto-Infuse ✅
**Goal:** Deliver playful conceptual playlists, tight intentional playlist sizing with live Discover-style sliders, and automatic growth-triggered discovery infusion.

- [x] **14 YOLO & Conceptual Presets:** `$$$`, `100 MPH`, `Heartbreak Hotel`, `Color Theory`, `After Midnight`, `Fire & Fury`, `World Tour`, `Numbers Game`, `One-Word Wonders`, `Question Marks`, `The 6-Minute Epics`, `Under 2:30 Bangers`, `Deep Underground Vault`, `Certified Mainstream Anthems`
- [x] **Curated Tuning Sliders:** Live *Playlist Size Cap*, *Max Per Artist*, and *Mainstream Floor* sliders right in `/playlists`
- [x] **Smart Discovery Infusion & Auto-Infuse:** Manual `+5/+10/+15/+25` infusion + growth-triggered Auto-Infuse every `25/50/100` new Liked Songs
- [x] Spotify 2026 `/playlists/{id}/items` migration, cover blocker, unit tests, GitHub release `v2.0.0`

---

## `v2.1.0` — Rapid-Fire Triage Deck, Bespoke AI Deep Tagging & Unlike Pruning ✅
- [x] **One-Time Bespoke AI Deep Tagging** (`25` tracks/call) + **Auto-Use AI Tags** toggle + **Provider-Agnostic AI Usage Counter** & pre-run token estimates
- [x] **Automatic Unliked-Song Pruning** on Full Sync & count-drop Incremental Sync
- [x] **Rapid-Fire Triage Deck (`/triage`):** Keyboard-driven swipe deck (`Space`, `←`, `→`, `↑`, `Z` Undo) with 30s previews across Discover Queue, Orphan Likes, and Unplayed Vault

---

## `v2.2.0` — Unified Visual Studio (`/visual`) ✅
- [x] Consolidated **Sonic Brain** with **World Sound Map** (60 FPS neon atlas + country playlist spawner) and **3D Vinyl Crate & Rainbow Color-Sorted Album Wall**
- [x] Subgenre & bespoke vibe matching + AI-tag confidence boost in `best_fit` playlist scoring

---

## `v2.3.0` — Spotify-Style Playlist Inspector & AI-Tag-Aware Infusion ✅
- [x] **Playlist Inspector (`/playlists` → Playlist Inspector):** Split-pane Spotify-style track table with `Master List` vs `New / Infused` badges, filters, sorting, 30s previews, and bulk **Add to Master List** / **Remove**
- [x] Upgraded AI Infusion & Prompt Studio to feed seed tracks' full AI subgenres, moods, and bespoke vibes

---

## `v2.4.0` — MIR Sonic Science Engine & Dynamic Selectivity ✅
- [x] Continuous **Russell Circumplex `(Valence, Arousal)`**, **BPM**, and **Camelot Wheel (`1A`–`12B`)** Sonic DNA per track
- [x] **5 Selectable & Combinable Curation Strategies:** *All-In-One Hybrid*, *DJ Harmonic & BPM Flow*, *RecSys MMR Diversity*, *ISO Emotional Arc*, and *Strict Tag Rank*
- [x] **2D Mood Radar** in Visual Studio + dynamic left-to-right Create slider (`15 Elite` → `All Matches`) with quick chips

---

## `v2.5.0` – `v2.5.2` — Magnetic-Sand Sonic Octagon, Free Deezer BPM & GitHub Overhaul ✅
- [x] **Sonic Octagon Visual Creator** (60 FPS magnetic sand physics, 8 scientific zones) in both **Playlists** (My Likes + optional infusion) and **Discover** (100% brand-new songs)
- [x] **Free Deep Sonic Scan (No AI • 0 Tokens):** Zero-key Deezer measured BPM + automatic startup baseline Sonic DNA SQLite backfill so every feature works at 100% power without AI
- [x] **Sonic DNA Everywhere + Redundancy Cleanup:** BPM/Key pills & BPM/Arousal/Valence sorting in Library, Sonic DNA Profile in Analytics, removed redundant AI Suggested Playlists tab in Discover, and refreshed GitHub showcase & releases
