# Changelog

All notable changes to **Spotilike** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [2.8.0] - 2026-12-31

### Added
- **Progressive Cascade "Inject Songs" Engine & Dry-Run Preview (`/playlists` & Playlist Inspector):**
  - Independent per-stage AI / No-AI mix-and-match toggles with upfront token estimates: **Stage 1 Candidate Sourcing** (`Free DNA 0 tok` | `AI Only` | `Both`) and **Stage 2 Sonic Verification** (`Free BPM Cascade 0 tok` | `AI Deep Verify 1-batch call`).
  - Audition every verified candidate with **30s previews**, **Fit Score %**, **Measured BPM**, and checkboxes before pushing to Spotify — accessible via prominent **`+ Inject Songs`** buttons on every playlist card and in the Playlist Inspector header.
- **Persistent Active Tasks, Notifications History & `Ctrl + K` Command Palette (`Layout.tsx`):**
  - Replaced bulky bottom-left sidebar buttons with a sleek top-right utility strip featuring **`Ctrl + K` Command Palette** (jump to any page, playlist, song, or trigger sync), **Active Tasks** floating progress popover with **Stop**, **Task History Bell**, and compact Sync/Theme/Lock icons.
- **Power-User Library Table & Tag Legend (`/library`, `/`, Playlist Inspector):**
  - Added color-coded **Tag Legend** popover, **clickable sortable column headers** (`Track`, `BPM / Key`, `Valence / Energy`, `Era / Origin`, `Plays`, `Liked`), **customizable visible columns** (`Columns` menu persisted in `localStorage`), and **Compact Rows** toggle.
- **Granular MIR Analytics (`/analytics`):**
  - Added **Enrichment & Sonic DNA Coverage Funnel**, **BPM Distribution Histogram**, **Russell Emotional Quadrants**, **Track Length Breakdown**, and **Most Liked Artists With 0 Tracked Plays**.
- **Cleaner Settings Architecture (`/settings`):**
  - Consolidated all credentials into **Connections & API Keys** (Spotify + AI Provider + Last.fm) and reframed Enrichment into **Basic Enrichment** (core free genres/moods/origins) vs **Advanced Sonic DNA & AI Deep Tagging**.
- **Playlist Sonic DNA Strip:** Displays top genres and bespoke vibes directly inside the **Playlist Inspector** header.

## [2.6.0] - 2026-12-31

### Added
- **Stylish Glowing Sidebar Icon Badges:** Upgraded every navigation item across Left Sidebar, Icon Rail, and Top Bar with cohesive tinted icon badges and refined iconography (including `Orbit` for Visual Studio).
- **Reorganized Settings → Enrichment & AI (`v2.5.3`):** Split cleanly into 3 self-contained sections (**1. Free & Automatic Enrichment**, **2. AI / LLM Deep Tagging**, **3. Last.fm Community Tags**) with **Deezer Measured BPM (Auto)** toggle, **Force re-scan** parity for Free Deep Sonic Scan, and **`?` impact tooltips** (`Recommended`, `High Impact`, `Optional`, `Nice-to-Have`) across Settings.
- **Arke-Inspired GitHub Overhaul & Live Demo GIFs:** Added animated GIF demos (`sonic-octagon.gif`, `sonic-brain.gif`, `vinyl-crate.gif`) and redesigned `README.md` with a clean hero, 4-column KPI strip, and 2×2 animated feature showcase.

### Removed
- Removed **World Sound Map** from Visual Studio (`Visual.tsx` now focuses cleanly on **Sonic Brain**, **2D Mood Radar**, and **3D Vinyl Crate & Rainbow Album Wall**).

## [2.5.2] - 2026-12-31

### Added
- **Free Deep Sonic Scan (No AI • 0 Tokens):** Pulls real studio-measured BPM from Deezer's free public API and refreshes baseline Russell `(Valence, Arousal)` + Camelot Key coordinates across your library without requiring any AI provider.
- **Force Re-Run AI Deep Tag Option:** Added toggle in **Settings → Enrichment & AI** to optionally re-tag already AI-tagged tracks, plus accurate `ai_dna` coverage counting.

## [2.5.1] - 2026-12-31

### Added
- **Automatic Startup Baseline Sonic DNA Backfill:** Instantly populates `valence`, `arousal`, `bpm`, and `musical_key` in SQLite for all tracks on startup (0 API calls, 0 tokens) so Library BPM/Energy/Valence sorting works across 100% of your library even with AI disabled.
- **Free Deezer BPM Enrichment:** Normal track enrichment now automatically fetches free measured BPM from Deezer (preserved over AI estimates).

## [2.5.0] - 2026-12-31

### Added
- **Magnetic-Sand Sonic Octagon Visual Playlist Creator (`/playlists` & `/discover`):** Interactive 60 FPS glowing octagon with 8 scientific Sonic DNA zones, 280 magnetic swirling sand particles, draggable blending puck, and familiar sliders (**Target Song Count**, **Max Per Artist**, **Mainstream Floor**, **Curation Strategy**). Operates on your Liked Songs (+ optional infusion) in **Playlists** and 100% brand-new unowned songs in **Discover**.
- **Sonic DNA Stats, Filters & Sorts Everywhere:** Added **BPM · Camelot Key** pills, subgenre/vibe/key search, and **BPM / Energy / Valence** sorting in **Library**; added **Sonic DNA Profile** (Avg BPM, Avg Valence, Avg Arousal, Top Camelot Keys, Top Bespoke AI Vibes, Top Subgenres) in **Analytics**.

### Removed
- Removed the redundant **AI Suggested Playlists** tab from **Discover** (already covered by **Playlists → AI Prompt Studio**) and replaced it with **Sonic Octagon (All-New)**.

## [2.4.0] - 2026-12-31

### Added
- **MIR Sonic Science Engine (`server/src/enrichment/sonicDna.ts`):** Continuous **Russell Circumplex `(Valence, Arousal)`**, **BPM**, and **Camelot Wheel (`1A`–`12B`)** harmonic modeling per track (baseline + song-level AI precision).
- **5 Selectable & Combinable Curation Strategies:** **All-In-One Hybrid** (Tags + MMR Diversity + Harmonic DJ Flow), **DJ Harmonic & BPM Flow**, **RecSys MMR Balanced Diversity**, **ISO Emotional Arc**, and **Strict Tag & Vibe Rank**.
- **2D Mood Radar in Visual Studio (`/visual` → 2D Mood Radar):** Interactive 60 FPS Valence × Arousal scatter plot with draggable target ring and 1-click live mood-zone playlist spawning.
- **Dynamic Create & Fine-Tune Slider:** Reversed slider to run intuitively left-to-right from `15` (Ultra-Strict) up to `All Matches` with quick chips (`25 Elite`, `50 Sweet Spot`, `100 Wide`, `All`), and cleaner curated card badges (`50 curated · N pool`).
- **Tests:** Expanded suite to `36` passing unit tests covering Camelot harmonic distance, Sonic DNA inference, MMR re-ranking, and Harmonic DJ Flow.

## [2.3.0] - 2026-12-31

### Added
- **Spotify-Style Playlist Inspector (`/playlists` → Playlist Inspector):** Split-pane explorer with all created playlists on the left and a live Spotify tracklist on the right — badged **`Master List`** vs **`New / Infused`**, with 30s previews, filters, sorting, checkboxes, **Select All / Select All New**, and bulk **Add to Master List** (likes on Spotify, enriches, and updates all live playlists), **Remove from Master List**, and **Remove from Playlist**.
- **AI-Tag-Aware Infusion & Prompt Studio:** AI Infusion and Prompt-to-Playlist now pass your seed tracks' full **AI subgenres, moods, and bespoke vibes** plus the playlist theme into the AI curator.

## [2.2.0] - 2026-12-31

### Added
- **Unified Visual Studio (`/visual`):** Consolidated **Sonic Brain** with two new 60 FPS interactive visualizers:
  - **World Sound Map (Global Sound Atlas):** Glowing neon world map lighting up every artist origin country with animated flight arcs, region drill-down, and 1-click live country playlist spawning.
  - **3D Vinyl Crate & Color-Sorted Album Wall:** Flip through physical record sleeves with sliding spinning vinyl & 30s previews, or switch to an album-art mosaic sorted by live **Rainbow HSL Color Spectrum**, **Most Liked**, **Newest**, or **Oldest**.
- **AI Tag Playlist Boost:** Playlist rules match across subgenres & bespoke vibes with substring support, and `best_fit` scoring boosts AI Deep-Tagged tracks.

## [2.1.0] - 2026-12-31

### Added
- **Rapid-Fire Triage Deck (`/triage`):** Keyboard-driven swipe card UI (`Space` 30s preview, `←` Skip/Dismiss, `→` Like/Pin, `↑` Add to Target Playlist, `Z` Undo) across **Discover Queue**, **Orphan Likes**, and **Unplayed Vault**, with on-the-fly Deezer 30s preview resolution.

## [2.0.2] - 2026-12-31

### Added
- **Provider-Agnostic AI Usage Tracker & Pre-Run Estimates:** Tracks real cumulative API calls + input/output tokens across all connected AI providers (Gemini, Claude, OpenAI, Ollama/OpenRouter) and all AI features, with pre-run batch estimates and a 1-click Reset Counter.
- **Automatic Unliked-Song Pruning:** Full syncs and count-drop incremental syncs automatically detect songs unliked on Spotify and prune them from SQLite and live playlists.

## [2.0.1] - 2026-12-31

### Added
- **One-Time Bespoke AI Deep Tagging & Auto-Tag Toggle:** Added **Auto-Use AI Tags on New Likes** toggle (separate from keeping AI connected for Prompt Studio/Infusion) and **Manual Bespoke AI Deep Tagging** (`Tag Next 50 / 200 / All`, 25 tracks/call) + rich subgenre & vibe pills on Dashboard and Library.
- **Smart Gap-Fill Selector in Create Modal:** Replaced redundant infuse dropdown with dynamic gap-fill source selector when Target Size > Library Matches, plus zero-popularity guard for Spotify 2026 synced tracks, 2-choice Delete Playlist modal (*Spotilike + Spotify* vs *Spotilike Only*), and `gemini-3.5-flash-lite` default model.

## [2.0.0] - 2026-12-23

### Added
- **YOLO & Conceptual Section — 14 Wild Hyper-Specific Presets (`/playlists` → YOLO & Conceptual):**
  - **`$$$`** (money, cash, gold, diamonds & getting paid), **`100 MPH`** (fast cars, highways & racing), **`Heartbreak Hotel`**, **`Color Theory`** (colors in the title), **`After Midnight`**, **`Fire & Fury`**, **`World Tour`** (cities & places), **`Numbers Game`**, **`One-Word Wonders`**, **`Question Marks`**, **`The 6-Minute Epics`** (`≥ 6m`), **`Under 2:30 Bangers`** (`1:30–2:30`), **`Deep Underground Vault`** (`popularity ≤ 35`), and **`Certified Mainstream Anthems`** (`popularity ≥ 75`).
- **Discover-Style Curated Tuning Sliders (`/playlists`):** Live **Playlist Size Cap** (`25–150` or Unlimited, default `60`), **Max Per Artist** (`1–6` or No Cap, default `3`), and **Mainstream Floor** (`0–75`, default `20`) sliders that tighten curated playlists immediately and apply directly on **Create**.
- **Rule Engine Expansions:** Added `title_regex`, `min_duration_sec`, `max_duration_sec`, `min_popularity`, `max_popularity`, and `maxTracks` cap filters.
- **Smart Discovery Infusion & Auto-Infuse:** Added **Infuse** modal on every Active Managed Playlist card to inject `+5/+10/+15/+25` crowd-favorite tracks now or automatically every `25/50/100` new Liked Songs.

### Fixed
- Migrated Spotify playlist read/add/remove/replace operations to Spotify's 2026 `/v1/playlists/{id}/items` endpoint, expanded Playlist DNA multi-query harvesting (`20–36` playlists), blocked unofficial covers/remixes, and tightened multi-artist owned-track deduplication.

## [1.9.0] - 2026-12-23

### Added
- **Crowd-Wisdom Playlist DNA Engine (`/playlists` → Playlist DNA):**
  - Live multi-source public playlist harvester scanning **Deezer Editorial & Public Playlists** (with BPM & 30s audio previews), **ListenBrainz Community JSPF Playlists**, and **Spotify Public Playlists** for any vibe, time, place, or scenario.
  - **Consensus Scoring & Artist DNA:** Ranks your own Liked Songs by how many independent human-curated playlists agree they fit the theme, surfaces unowned **New Crowd Favorites** with inline 30s previews & 1-click Like, and shows **Library Overlap %** for every scanned public playlist.
  - **3 Creation Modes + Manual Rotation:** Build Spotify playlists as **Filter My Likes Only**, **Hybrid (My Likes + New Crowd Favorites)**, or **All New Songs (100% Discovery)** — plus **Rotate Fresh Batch**, **Save Live DNA Rule**, and **Send New Songs to Discover Staging**.
  - **1-Click "Scan DNA"** button added directly to all 42 Curated Preset cards.
- **Tests:** Added Playlist DNA consensus & synthesis unit tests (`32` passing tests total).

## [1.8.0] - 2026-12-23

### Added
- **Expanded Playlists Hub — 42 New Thematic Presets Across 4 Curated Sections (`/playlists`):**
  - **Routines & Times (10):** *Espresso & Sunrise*, *Mirror & Fits*, *Morning Commute*, *Deep Work Flow*, *The 5-Minute Brain Reset*, *Dinner & Kitchen Prep*, *Golden Hour Wind-Down*, *2AM Night Drive*, *3AM Insomnia*, *Rainy Sunday in Bed*.
  - **Places & Destinations (10):** *Salt & Sun*, *Open Highway*, *Window Seat*, *Rainy Café*, *Rooftop Sunset*, *Neon City Walk*, *Cabin in the Woods*, *Poolside Lounge*, *Graffiti Alley at 2AM*, *The Diner at the Edge of Town*.
  - **Activities & Scenarios (10):** *PR Attempt*, *Runner's High*, *House Party Warmup*, *Afterparty*, *Boss Fight & Gaming*, *Sunday Cleaning*, *Date Night*, *Walk Like You Own the Room*, *Creative Sprint*, *Hosting Dinner*.
  - **Vibes & Aesthetics (12):** *Main Character Energy*, *Villain Arc*, *End Credits Scene*, *Dark Academia Library*, *Nostalgia Overdose*, *Rain on the Windshield*, *Velvet & Smoke*, *Midnight Cyberpunk*, *Euphoric Anthems*, *Acoustic Campfire*, *No-Skip Heavy Rotation*, *Sonic Time Capsule (2020s)*.
- **Prompt-to-Playlist AI Studio (`/playlists` → AI Prompt Studio):** Type any custom vibe, time, place, or scenario (with 1-click example chips) and your connected AI builds a thematic playlist name, description, and live Spotilike rule matched against your library.
- **Global Preset Search & Clean Names:** Searching in the Playlists Hub now searches across all 150+ presets at once, and redundant `"Likes"` suffixes have been removed from all preset titles.
- **Tests:** Added preset catalog verification tests (`31` passing tests total).

## [1.7.0] - 2026-12-23

### Added
- **Resizable Left Sidebar:** Drag the right edge of the Left Sidebar smoothly (`185px`–`360px`, double-click to reset) or adjust via slider in **Settings → Appearance & Layout**.
- **Organized Tabbed Settings (`/settings`):** Grouped all controls into 5 clean buckets — **Account & Sync**, **Appearance & Layout**, **Enrichment & AI**, **Playlists & Play History**, and **Backups & Security**.
- **Full GitHub Showcase (`README.md`):** Updated with live screenshots across Dashboard, Sonic Brain, Playlists, Analytics, and Themes.

### Fixed & Polished
- **Clean Light Mode Overhaul:** Fixed contrast, borders, inputs, hover states, tinted status banners, and accent badges across every page while preserving the dark cosmic canvas for Sonic Brain.
- **Professional Copy & Tooltips:** Replaced informal placeholder text across pages with crisp product descriptions and descriptive navigation tooltips.

## [1.6.0] - 2026-12-23

### Added
- **6 Curated Themes (Live Switching + Persisted):**
  - **Obsidian Emerald** (classic Spotilike dark)
  - **Frosted Glass** (translucent backdrop-blur glassmorphism cards over an ambient mesh gradient)
  - **Midnight Violet** (deep synthwave indigo & neon violet glow)
  - **OLED Pure Black** (true `#000000` high-contrast dark mode)
  - **Warm Vinyl** (rich espresso studio tones & warm amber)
  - **Clean Light** (crisp daylight UI with high-contrast slate)
- **4 Navigation Layout Modes:** Switch seamlessly between **Top Bar**, **Left Sidebar** (Spotify-style vertical nav), **Icon Rail** (collapsed compact rail), and **Zen (Auto-Hide)** (distraction-free floating menu toggle).
- **Quick Theme & Layout Popover:** 1-click palette button right in the header/sidebar + full Appearance section in `/settings`.
- **Deduplicator History & 1-Click Undo (`/analytics`):** Every duplicate edition cleaned up is snapshotted in SQLite (`dedup_history`) with 1-click **Undo (Re-Like on Spotify)** and full metadata restoration.

### Fixed
- Migrated Spotify Liked Songs save/remove calls to the 2026 unified `/v1/me/library?uris=...` endpoint (handling empty `200 OK` responses cleanly) and fixed tab separation between Duplicate Auditor and Track Healer.

## [1.5.0] - 2026-12-23

### Added
- **Sonic Brain Animated Mind Map & Radar Visualizer (`/brain`):**
  - **60 FPS Interactive HTML5 Canvas Constellation:** Force-directed graph built directly from your SQLite library connecting Artists, Genres, Moods, Decades, and Artist-to-Artist similarity synapses.
  - **Two Live Animated Modes:** Switch seamlessly between **Electric Neural Brain** (spring-repulsion physics + animated synaptic energy pulses firing along edges) and **Sonic Radar Sweep** (concentric rings + rotating emerald radar beam that illuminates and pings nodes on sweep).
  - **Interactive Exploration & Curation:** Pan/zoom, drag nodes interactively, search/spotlight clusters, hover to illuminate connected webs, inspect top tracks & play counts, and **1-click Spawn Live Playlist** from any cluster (auto-filed in the `Sonic Brain` folder).
- **1-Click Refresh Permissions in Settings (`/settings`):** Direct shortcut to re-grant updated Spotify OAuth scopes cleanly over LAN HTTP.
- **Tests:** Added unit tests for Sonic Brain graph generation and cluster playlist spawning (`30` passing tests total).

## [1.4.0] - 2026-12-23

### Added
- **Designer Cover Art Studio (`/playlists`):**
  - Open the **Cover** studio on any managed playlist to render a cohesive 600×600 dark-mode cover (`2×2 Collage`, `Minimalist`, or `Vinyl Glow`) with 6 auto-matched mood palettes, custom title/subtitle, automatic `< 256 KB` JPEG optimization, local JPEG download, and 1-click upload directly to Spotify (`PUT /v1/playlists/{id}/images` with `ugc-image-upload` scope).
- **Greyed-Out & Relinked Track Healer (`/analytics` → Track Healer):**
  - Scans your Liked Songs against Spotify's live market catalog (`GET /v1/tracks?market=from_token`) to flag greyed-out/unavailable tracks and silently relinked editions.
  - Finds the highest-officialness playable canonical studio edition and offers **1-click Heal** (or **Heal All**) to swap safely in Spotify Liked Songs while preserving local play history.
- **Playlist Naming Prefix & In-App Folders (`/settings` & `/playlists`):**
  - Configure a global Spotify playlist naming prefix (e.g., `[SL] `, `⚡ `, `Spotilike — `) with 1-click **Save & Rename Existing** to keep Spotilike playlists grouped together for dragging into a Spotify Desktop folder.
  - Assign custom in-app **Folders** to managed playlists and filter your Active Managed Playlists by folder.
- **Tests:** Added unit tests for cover palette selection, playlist prefix formatting, and canonical playable replacement ranking (`28` passing tests total).

## [1.3.0] - 2026-12-23

### Added
- **Radar, Archiver & Set Math Page (`/radar`):**
  - **Discover Weekly / Release Radar / Daylist Archiver:** Load your Spotify playlists, schedule daily or weekly auto-snapshots, and preserve every rotating track into a permanent Spotify archive playlist before Spotify wipes it.
  - **Album Completionist Radar:** Detects studio albums where you've liked 3+ tracks, scans the full tracklist via Deezer, and surfaces missing deep cuts with inline **30s audio previews** and **1-click Like** (using Original Studio Album resolution).
  - **Playlist Set Math (Venn / Overlap / Subtract):** Compare any two Managed Playlists or virtual sets (*All Liked*, *Played in Last 14/30 Days*, *Never Played*) to inspect `A − B`, `A ∩ B` (with overlap %), `B − A`, and `A ∪ B` and push any resulting set straight to Spotify.
- **Orphan Likes Inbox (`/library`):** Added **Orphan Likes Only** toggle to instantly surface Liked Songs not yet matched by any active managed playlist.
- **Tests:** Added unit tests for Album Completionist Radar and Set Math (`24` passing tests total).

## [1.2.0] - 2026-12-23

### Added
- **Living & Flow Playlists Tab (`/playlists`):** 6 new 1-click self-rotating playlist presets:
  - **Spotilike Now (4x/Day Daylist):** Rewrites itself at `07:00`, `12:00`, `17:00`, and `22:00` (Morning / Midday Focus / Gym-Commute / Late Night) from your Liked Songs.
  - **Exile & Return (Forgotten Gems):** Surfaces songs liked > 6 months ago with 0 plays in 90 days — rotates them out automatically once you listen.
  - **The Unplayed Vault:** Weekly rotating 30 tracks you hearted > 30 days ago with 0 recorded plays.
  - **Anti-Fatigue True Shuffle (50 Daily):** Weighted against recently played tracks + interleaved artists so you can press Play with Spotify Shuffle OFF.
  - **Gym Warm-Up → Peak (Energy Ramp)** & **Commute Arc (Energy Bell Curve):** Sequences tracks smoothly along an energy curve.
- **New Flow Sort Modes in Rule Builder (`/builder`):** Added `True Smart Shuffle (Anti-Fatigue)`, `Energy Ramp-Up`, and `Energy Bell Curve`.
- **Tests:** Added unit tests for Exile & Return, Unplayed Vault, Dayparting slots, Anti-Fatigue Shuffle, and Energy Curve sequencing (`22` passing tests total).

## [1.1.0] - 2026-12-23

### Added
- **24/7 Personal Play-Count Tracker (`server/src/playHistory.ts`):** Background worker polls Spotify `GET /v1/me/player/recently-played` every 20 minutes (with `user-read-recently-played` scope) and deduplicates every `(track_id, played_at)` listen into `play_history` + `tracks.play_count`.
- **Spotify Extended Streaming History Importer (`/settings`):** Upload one or multiple `Streaming_History_Audio_*.json` files from Spotify Privacy Settings to backfill lifetime play counts (automatically ignoring skips `< 30s`).
- **Play Counts in Duplicate Auditor (`/analytics`):** Every duplicate edition now displays its personal play count side-by-side, with a toggle to recommend by **Prefer Studio Album** vs **Prefer Most Played**.
- **Play-Count Filters, Sorts & Dedup (`/builder`, `/library`, `/analytics`):** Added `Min Play Count` and `Max Play Count` rule conditions, `Most Played` / `Least Played` sorting, `Dedup Edition Priority` (*Original Studio Album* vs *Most Played*), a `Plays` column in Library Explorer, and a **Most Played Tracks** chart in Analytics.
- **Tests:** Added unit tests covering play-event deduplication, Extended Streaming History import, and play-count dedup/rules (`19` passing tests total).

## [1.0.0] - 2026-12-23

### Added
- **100% Free Zero-Key Enrichment & Discovery Out of the Box:**
  - **iTunes Search Genre Enricher (`server/src/enrichment/itunes.ts`):** Free, zero-key primary genre enrichment enabled by default alongside MusicBrainz.
  - **ListenBrainz Collaborative Similarity (`server/src/suggestions/listenbrainz.ts`):** Free, zero-key listener-backed artist similarity using cached MusicBrainz IDs — enabling 100% free multi-source **Consensus** discovery (**Deezer + ListenBrainz**) with zero API keys.
- **Optional App Passcode Lock (`server/src/authLock.ts`):** Salted `scrypt` passcode hashing + signed `HttpOnly` 30-day session cookies and a sleek Lock Screen overlay for users exposing Spotilike via reverse proxy.
- **Mobile Responsive Navigation Drawer:** Slide-down menu for smooth phone & tablet access across all 7 pages.
- **Tests & Docs:** Updated `docs/ENRICHMENT_GUIDE.md`, `docs/SUGGESTIONS_ENGINE.md`, `ROADMAP.md`, and `README.md`; 18 passing unit tests.

## [0.6.0] - 2026-12-23

### Added
- **Library Analytics Dashboard (`/analytics`):** Interactive charts & KPIs covering Total Listening Hours, Unique Artists, Metadata Coverage %, Duplicate Editions count, Monthly Liking Velocity, Decades, Top Genres, Top Artists, Moods, Nationalities, and Recent Sync Health telemetry.
- **Duplicate & Alternate-Version Auditor (`/analytics` → Duplicate Auditor):** Clusters duplicate editions of the same song in your Liked Songs (Studio Album vs. Remaster vs. Deluxe vs. Compilation vs. Live), highlights the **Recommended Canonical Studio Edition**, and lets you safely keep your chosen edition and clean duplicates from Spotify.
- **Playlists Hub & Discover Polish:**
  - Added **AI Suggested** playlist concepts tab directly inside the **Playlists Hub (`/playlists`)**.
  - Added **Core Genre Focus** filter, **Sort Tabs** (*Best Match*, *Popular*, *Artist A–Z*), **`25`/`50`/`100` per-page pagination**, and **Add Directly to Spotify Liked Songs** (per-track heart icon + bulk *Like Selected* button) in `/discover`.
- **Tests:** Added unit tests for duplicate edition clustering and library analytics aggregation (`17` passing tests total).

## [0.5.0] - 2026-12-23

### Added
- **Multi-Source Suggestions Engine (`server/src/suggestions/`):** Blends **Deezer** (free, no key: related artists, radio, `rank`, 30s `preview` MP3s), **Last.fm** (`track.getSimilar` match scores), and optional **AI Curator** with Consensus boosting and strict fuzzy deduplication against your Liked Songs and permanent Dismiss/Mute list.
- **Discover & Staging Sandbox UI (`/discover`):** Stage unowned tracks temporarily into any existing managed playlist or a new draft playlist; tune with **Count**, **Similarity Depth**, and **Mainstream Floor** sliders; filter by Artist/Source, sort, play inline **30-second previews**, bulk-check, **Dismiss Track**, or **Mute Artist**.
- **Canonical Studio Album / "Officialness" Resolver:** Toggleable **Original Studio Album Priority** ranks Spotify candidates so original studio albums win over Deluxe/Remaster/Compilation/Live offshoots when pushing approved tracks.
- **AI Suggested Playlists:** Generates personalized playlist concepts (unique names, vibes, descriptions, ready-to-sync Spotilike rules, and bonus unowned track ideas) directly from your library with 1-click playlist creation.
- **Docs & Tests:** Added `docs/SUGGESTIONS_ENGINE.md` and unit tests covering Deezer rank normalization and Canonical Album Officialness ranking.

## [0.4.0] - 2026-12-23

### Added
- **Visual `AND` / `OR` Combination Rule Builder (`/builder`):** Build multi-group combination playlists across Genre/Subgenre, Mood, Decade, Nationality, Artist, Liked Year, and Custom AI Vibes with `IS` / `IS NOT` negation.
- **Live Dry-Run Preview (`POST /api/playlists/preview`):** Real-time matching song count, dedup/variant/cap removal telemetry, and scrollable track preview before creating any Spotify playlist.
- **Playlist-Level Auto-Dedup & Curation Filters (`server/src/rules/filters.ts`):** Canonical track fingerprinting (keeps original studio albums over Deluxe/Remaster/Compilation editions), toggleable exclusions (*Live*, *Acoustic/Demo*, *Remix*, *Skits < 90s*), **Max Songs Per Artist** cap, and **Interleaved Artists** flow sorting.
- **Per-Playlist Track Overrides:** Pin or Exclude specific tracks on any managed playlist via the **Overrides** modal in `/playlists`.
- **Full Backup & Restore (`server/src/backup.ts` + Settings UI):** Export downloadable JSON backups of all synced Liked Songs, enriched tags, managed playlists, rules, filters, and overrides; save/manage named server snapshots in `/app/data/backups/`; restore in 1 click (*Merge* or *Replace*).
- **Docs & Tests:** Added `docs/RULE_BUILDER_AND_BACKUPS.md` and unit tests covering canonical dedup officialness scoring, variant/cap/interleave filters, combo rules + overrides, and full backup/restore round-trips.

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
