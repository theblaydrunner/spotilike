# Multi-Source Suggestions Engine & AI Playlist Concepts (`v0.5.0`)

Spotilike's **Discover (`/discover`)** tab lets you discover unowned tracks that fit your existing managed playlists (or brand-new discovery playlists) without cluttering your Spotify account until you approve them.

---

## 1. Multi-Source Similarity Backends
Toggle or blend up to 4 independent discovery engines:
- **Deezer Similarity (Free, No Key Required):** Uses Deezer's `/artist/{id}/radio`, `/artist/{id}/related`, and `/artist/{id}/top` endpoints, plus Deezer's `rank` popularity score and **30-second MP3 audio previews** (`preview`) right inside Spotilike!
- **ListenBrainz Collaborative Similarity (Free, No Key Required):** Uses MetaBrainz's open-source listener co-occurrence graph (`labs.api.listenbrainz.org/similar-artists/json`) paired with cached MusicBrainz IDs — enabling 100% free **Consensus** discovery (**Deezer + ListenBrainz**) out of the box!
- **Last.fm Similarity (Optional Free Key):** Uses `track.getSimilar` match scores (`0.0–1.0`) when a Last.fm API key is saved in **Settings**.
- **AI Curator (Optional):** Uses your configured AI provider (Gemini, Claude, OpenAI, or Ollama/Custom) to recommend well-known vibe-matched tracks.
- **Consensus Boost:** Tracks independently recommended by **2+ sources** receive a strong consensus boost and are highlighted with a green **Consensus** badge.

---

## 2. Tuning Sliders & Strict Deduplication
- **Suggestion Count (`10`–`100`):** Controls how many staged suggestions to generate.
- **Similarity Depth (*Core Match* ↔ *Adventurous*):** Scales how far out in the related-artist graph Spotilike explores.
- **Mainstream Floor (*Deeper Cuts* ↔ *Known Hits Only*):** Filters out obscure tracks using popularity scores.
- **Strict Fuzzy Deduplication:** Every suggestion is normalized (stripping remaster tags, soundtrack credits, `(feat. ...)`, punctuation) and checked against **all** of your Liked Songs and your permanent **Dismiss / Mute** list.

---

## 3. Color-Coded Staging, Triage & Canonical Studio Album Push
- **Temporary Staging:** Staged suggestions persist in SQLite per target playlist (`Existing Managed Playlist` or `New Draft Playlist`) with distinct amber **Suggested** badges and saved checkboxes.
- **Fast Triage:** Filter by **Artist** or **Source**, sort by **Best Match / Popularity / Artist**, play inline **30-second previews**, bulk select (*Select Top 15*, *Select All Visible*), or **Dismiss Track** / **Mute Artist** permanently.
- **Original Studio Album Priority (Toggleable):** When pushing approved tracks to Spotify, Spotilike scores Spotify candidates by **Officialness** (*Original Studio Album > Deluxe/Remaster > Single/EP > Compilation/Greatest Hits/Live*) so tracks like *Hail to the King* resolve cleanly to the original studio album.

---

## 4. AI Suggested Playlists
Switch to the **AI Suggested Playlists** tab in `/discover` to have your connected AI analyze your Liked Songs profile and invent creative, personalized playlist concepts (unique titles, vibes, descriptions, ready-to-sync Spotilike rules, and bonus unowned track ideas) — creatable as live playlists in **1 click**.
