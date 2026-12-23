# Metadata Enrichment Guide

Because Spotify deprecated `/v1/audio-features` and trimmed catalog metadata for Development Mode apps, **Spotilike** enriches each newly liked track **once** in the background and caches the result permanently in SQLite (`/app/data/spotilike.db`).

---

## Enrichment Sources

### 1. MusicBrainz (Enabled by Default • Free, No Key)
- Resolves each artist's **Nationality** (`country` / `area` ISO code → demonym like *Australian*, *British*, *Swedish*, *American*, *Japanese*) and canonical genre tags.
- Permanently cached per artist in the `artists_cache` table — if you have 40 Metallica tracks, MusicBrainz is only queried **once**.
- Respects MusicBrainz's 1 request/second rate limit automatically.

### 2. iTunes Search Genres (Enabled by Default • Free, No Key)
- Queries Apple's free public iTunes Search API for clean, accurate **Primary Genres** (e.g. `Metal`, `Rock`, `Hip-Hop/Rap`, `Alternative`, `Electronic`, `R&B/Soul`) — zero API key or signup required.

### 3. Last.fm (Optional • Free API Key)
- Adds crowd-sourced **Genres, Subgenres, and Moods** from `track.getTopTags` (with `artist.getTopTags` fallback).
- Get a free API key at [last.fm/api/account/create](https://www.last.fm/api/account/create), paste it in **Settings → Metadata Enrichment**, and click **Test Last.fm**.
- Bonus: This same key will also power Last.fm track similarity in `v0.5.0`.

### 3. Pluggable AI / LLM Batch Tagger (Optional)
- Batches 15 unenriched tracks per prompt into structured JSON (`genres`, `subgenres`, `moods`, custom `vibes`, and fallback `nationality`).
- Supported providers in **Settings → Metadata Enrichment**:
  - **Google Gemini** (default: `gemini-2.5-flash`)
  - **Anthropic Claude** (default: `claude-haiku-4-5-20251001`)
  - **OpenAI / ChatGPT** (default: `gpt-4o-mini`)
  - **Custom OpenAI-Compatible** — works with local **Ollama** (e.g. `http://192.168.1.237:11434/v1`), **OpenRouter**, **LM Studio**, or any OpenAI-compatible proxy.
- Use the **Test AI** button in Settings to verify your connection before running a batch.

---

## Manual Tag Overrides
In **Library**, click the **Edit (pencil)** icon on any track to customize its Genres, Subgenres, Moods, Custom Vibes, or Nationality. Manually edited tracks are marked with `manual_override = 1` so background sweeps never overwrite your edits. You can still trigger an explicit single-track re-enrich anytime with the refresh icon.
