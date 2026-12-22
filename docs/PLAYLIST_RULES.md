# Automated Playlist Rules Guide

Spotilike manages unlimited auto-updating Spotify playlists directly from your synced & enriched Liked Songs library.

---

## Supported Playlist Categories (`v0.3.0`)

| Category | Examples | Sync Mode |
| :--- | :--- | :--- |
| **Mood** | Beats, Chill, High Energy, Moody, Party, Upbeat (plus custom AI Vibes) | Additive (live) |
| **Genre & Subgenre** | 37+ genres enriched via MusicBrainz, Last.fm & AI | Additive (live) |
| **Decade** | 1940s through 2020s (from Spotify `release_date`) | Additive (live) |
| **Nationality** | 35+ artist nationalities via MusicBrainz | Additive (live) |
| **Liked At** | Rolling Current Month, Specific Month, Season (North/South), Year | Additive (live) |
| **Latest N** | Sliding window of latest `50`, `100`, `200`, or `500` liked songs | Sliding window (evicts oldest) |
| **Randomized** | `50` songs refreshed Daily / `200` songs refreshed Weekly | Scheduled shuffle (`04:00` / Mon `04:15`) |
| **Everything & Partitions** | Full Liked Songs mirror or chronological blocks of `50` / `100` / `200` | Additive (live) |

---

## Smart Sync Behaviors

1. **Automatic 10,000-Track Overflow:** When any playlist exceeds Spotify's 10,000-track cap, Spotilike automatically creates and maintains `Playlist Name 2`, `Playlist Name 3`, etc.
2. **Respects Manual Removals:** If you remove a song from a managed playlist inside Spotify, Spotilike records it in `playlist_track_history` and will **not** re-add it on future syncs.
3. **Optional True Unlike Sync:** Toggle **Unlike Sync** on any additive playlist if you want unliking a song on Spotify to also remove it from that managed playlist.
4. **Safe Deletion:** Deleting a managed playlist in Spotilike stops syncing it while leaving the actual Spotify playlist untouched in your Spotify account.
