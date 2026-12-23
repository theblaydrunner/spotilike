# Rule Builder, Curation Filters & Full Backups Guide (`v0.4.0`)

---

## 1. Visual `AND` / `OR` Combination Rule Builder (`/builder`)
Build arbitrarily expressive smart playlists using OR-joined groups of AND-joined conditions:
- **Supported Fields:** `Genre / Subgenre`, `Mood`, `Decade`, `Nationality`, `Artist Contains`, `Liked Year`, and `Custom AI Vibe`.
- **Negation (`IS` / `IS NOT`):** Click any `IS` badge to flip it to `IS NOT` (e.g. *Genre IS Rock AND Decade IS 2000s AND Artist IS NOT Nickelback*).
- **Live Dry-Run Preview:** Evaluates your exact rules + curation filters against your local SQLite library in real time so you see exact track counts, dedup counts, and sample tracks *before* creating the playlist in Spotify.

---

## 2. Curation, Dedup & Flow Controls
Attach any combination of curation filters to a playlist:
- **Auto-Dedup Alternate Versions:** Uses canonical track fingerprinting (`normalized_title + artist`, stripping `- 20XX Remaster`, `(Deluxe)`, `(feat. ...)`, soundtrack subtitles, etc.) and ranks candidates by **Officialness** (*Standard Studio Album > Remaster/Deluxe > Single > Compilation/Live*) so duplicate editions never enter the same playlist.
- **Variant Exclusions:** One-click toggles for **Exclude Live**, **Exclude Acoustic / Demos**, **Exclude Remixes**, and **Exclude Skits (`< 90s`)**.
- **Max Songs Per Artist:** Prevents one heavily-liked band from dominating a playlist.
- **Sort / Flow Modes:** *Interleaved Artists* (round-robin so no two tracks by the same artist play back-to-back), *Recently Liked*, *Oldest Liked*, *Release Year*, or *Most Popular*.

---

## 3. Per-Playlist Track Overrides (Pin & Exclude)
In **Playlists**, click **Overrides** on any managed playlist to search your Liked Songs and:
- **Pin** a track so it is always included even if it doesn't match the rule.
- **Exclude** a track so it is never included even if it matches the rule.

---

## 4. Full Backup & Restore (`/settings`)
Before reorganizing playlists or experimenting with rules, protect your setup in **Settings → Full Backup & Restore**:
- **Download JSON:** Exports a portable `spotilike-backup-YYYY-MM-DD.json` containing all synced Liked Songs, enriched tags, artist cache, managed playlists, rules, filters, history, and overrides (sensitive OAuth/API secrets are intentionally excluded).
- **Server Snapshots:** Save named snapshots directly to `/app/data/backups/` on your homelab and restore them in 1 click (**Merge** or **Replace**) anytime — your Spotify OAuth login remains intact.
