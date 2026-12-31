# Multi-Source Suggestions Engine, Sonic Octagon & Rapid-Fire Triage

Spotilike gives you three complementary ways to discover brand-new unowned music and triage your library without polluting your Spotify Liked Songs until you approve each track.

---

## 1. Multi-Source Discovery (`/discover` → Track Suggestions)
Toggle or blend up to 4 independent discovery engines:
- **Deezer Similarity (Free, No Key):** Uses Deezer's `/artist/{id}/radio`, `/artist/{id}/related`, and `/artist/{id}/top` endpoints, popularity rank, BPM, and **30-second MP3 audio previews**.
- **ListenBrainz Collaborative Similarity (Free, No Key):** Uses MetaBrainz's open-source listener co-occurrence graph paired with cached MusicBrainz IDs for free **Consensus** discovery alongside Deezer.
- **Last.fm Similarity (Optional Free Key):** Uses `track.getSimilar` match scores (`0.0–1.0`).
- **AI Curator (Optional):** Uses your configured AI provider (Gemini, Claude, OpenAI, or Ollama/OpenRouter) with your seed tracks' full genres, subgenres, moods, and bespoke vibes.
- **Consensus Boost & Cover Guard:** Tracks independently recommended by 2+ sources earn a **Consensus** boost; unofficial covers, tribute bands, karaoke tracks, and already-owned songs are automatically filtered out.
- **Original Studio Album Priority:** Resolves approved tracks to the highest-officialness Spotify release (**Original Studio Album > Deluxe/Remaster > Single/EP > Compilation/Live**).

---

## 2. Sonic Octagon (All-New) (`/discover` → Sonic Octagon)
Switch to the **Sonic Octagon (All-New)** tab in `/discover` to visually discover **100% brand-new unowned tracks**:
- Drag the glowing puck across the 8 scientific Sonic DNA zones (*Adrenaline, Euphoric, Feel-Good, Warm & Cozy, Ambient, Melancholic, Midnight, Dark Force*) surrounded by interactive magnetic sand physics.
- Tune **Target Song Count**, **Max Per Artist**, and **Mainstream Floor**, then either **Stage in Discover Queue** or **Create All-New Playlist** directly on Spotify.
- *(Want to use the exact same Sonic Octagon on your own Liked Songs + optional AI/DNA infusion? Open **Playlists → Sonic Octagon**!)*

---

## 3. Rapid-Fire Triage Deck (`/triage`)
Breeze through 50+ tracks in 2 minutes using keyboard shortcuts and instant 30s audio previews:
- **3 Live Decks:** Switch between **Discover Queue**, **Orphan Likes** (liked songs not yet in any playlist), and **Unplayed Vault** (`0` tracked plays).
- **Keyboard Controls:**
  - `Space` — Play / Pause 30s preview (with optional **Auto-Play** toggle)
  - `←` — Skip / Dismiss permanently
  - `→` — Like on Spotify (Discover) or Pin & Keep (Library decks)
  - `↑` — Add / Pin to your selected Target Playlist
  - `Z` — Undo last swipe
