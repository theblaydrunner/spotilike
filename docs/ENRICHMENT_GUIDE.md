# Metadata Enrichment & Sonic DNA Guide

Because Spotify deprecated `/v1/audio-features` and trimmed catalog metadata for Development Mode apps, **Spotilike** enriches each liked track **once** and caches the result permanently in SQLite (`/app/data/spotilike.db`). Spotilike is designed to work **100% free with zero AI required**, while letting you optionally plug in an AI provider for bespoke song-level tags and Sonic DNA precision.

---

## 1. Free Zero-Key Enrichment Sources (Enabled by Default)

### MusicBrainz (Free, No Key)
- Resolves each artist's **Nationality** (`country` / `area` ISO code → demonym like *Australian*, *British*, *Swedish*, *American*, *Japanese*) and canonical genre tags.
- Permanently cached per artist in `artists_cache` and respects MusicBrainz's 1 req/s rate limit.

### iTunes Search Genres (Free, No Key)
- Strips `- Remastered` / `(feat. ...)` suffixes and queries Apple's public iTunes Search API (with artist-level fallback) for clean **Primary Genres** (`Metal`, `Rock`, `Hip Hop`, `Electronic`, `Soul`, etc.).

### Deezer Measured BPM & Free Deep Sonic Scan (Free, No Key)
- Fetches real studio-measured **BPM** from Deezer's free public API on every newly liked track — zero tokens, zero API key.
- In **Settings → Enrichment & AI**, click **Free Deep Sonic Scan (No AI • 0 Tokens)** (`Scan Next 100` or `Scan All Remaining`) to measure BPM across your existing library.

### Offline Baseline Sonic DNA (Instant, 0 API Calls)
- On startup and after enrichment, Spotilike derives deterministic **Russell Circumplex `(Valence, Arousal)`**, **BPM**, and **Camelot Wheel Key (`1A`–`12B`)** baselines for every track — so the **Sonic Octagon**, **2D Mood Radar**, **Library BPM/Energy/Valence sorting**, and **Harmonic DJ Flow** work out of the box even with AI completely disabled.

---

## 2. Optional APIs & Pluggable AI Deep Tagger

### Last.fm (Optional • Free API Key)
- Adds crowd-sourced **Genres, Subgenres, and Moods** from `track.getTopTags` (and also powers Last.fm similarity in `/discover`).
- Get a free key at [last.fm/api/account/create](https://www.last.fm/api/account/create) and test it in **Settings → Enrichment & AI**.

### Pluggable AI / LLM Deep Tagger (Optional & Token-Smart)
- Batches **25 tracks per single call** into structured JSON: **Genres**, **Specific Subgenres** (`Heartland Rock`, `Baroque Pop`, `Synthwave`), **Song-Accurate Moods**, **2–4 Bespoke Vibes** (`Late Night Drive`, `Slow Burn`, `Campfire`, `Main Character`), **Nationality**, plus song-level **Valence**, **Arousal**, **BPM** (preserving Deezer's measured BPM when available), and **Camelot Key**.
- Supported providers in **Settings → Enrichment & AI**:
  - **Google Gemini** (default: `gemini-3.5-flash-lite`)
  - **Anthropic Claude** (default: `claude-haiku-4-5-20251001`)
  - **OpenAI / ChatGPT** (default: `gpt-4o-mini`)
  - **Custom OpenAI-Compatible** — works with local **Ollama** (e.g. `http://192.168.1.237:11434/v1`), **OpenRouter**, or **LM Studio**.
- **Auto-Use AI Tags on New Likes Toggle:** Keep AI connected for **AI Prompt Studio**, **AI Infusion**, and **Manual Deep Tagging** while toggling automatic AI tagging ON/OFF independently.
- **One-Time Per Track & Usage Meter:** Tracks already upgraded with `ai_dna` are automatically skipped to prevent token waste (with an optional **Force re-run** checkbox), alongside pre-run batch estimates and a live **Provider-Agnostic AI Usage Counter** (calls + input/output tokens across all features).

---

## 3. Manual Tag Overrides
In **Library**, click the **Edit (pencil)** icon on any track to customize its Genres, Subgenres, Moods, Bespoke Vibes, or Nationality. Manually edited tracks are marked `manual_override = 1` so background sweeps never overwrite your edits.
