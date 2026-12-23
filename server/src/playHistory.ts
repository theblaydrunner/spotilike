import {
  getAllTracks,
  getDb,
  getSpotifyAuth,
  recomputeTrackPlayCounts,
  recordPlayEvent,
} from './db.js';
import { canonicalTrackFingerprint } from './rules/filters.js';
import { fetchRecentlyPlayed } from './spotify.js';

export async function pollRecentlyPlayedTracks(): Promise<{
  scanned: number;
  recorded: number;
}> {
  if (!getSpotifyAuth()) {
    throw new Error('Spotify is not connected.');
  }

  const items = await fetchRecentlyPlayed(50);
  let recorded = 0;

  for (const item of items) {
    const trackId = item.track?.id;
    if (!trackId || !item.played_at) continue;
    const isNew = recordPlayEvent(
      trackId,
      item.played_at,
      item.track?.duration_ms || 0,
      'spotify_recent'
    );
    if (isNew) recorded += 1;
  }

  return { scanned: items.length, recorded };
}

export interface RawSpotifyHistoryEntry {
  // Extended Streaming History format
  ts?: string;
  ms_played?: number;
  spotify_track_uri?: string | null;
  master_metadata_track_name?: string | null;
  master_metadata_album_artist_name?: string | null;
  // Standard Account Data StreamingHistory format
  endTime?: string;
  msPlayed?: number;
  trackName?: string;
  artistName?: string;
}

export function importSpotifyStreamingHistory(
  entries: RawSpotifyHistoryEntry[],
  options?: { minMsPlayed?: number },
  db = getDb()
): {
  totalEntries: number;
  matchedToLibrary: number;
  newPlaysRecorded: number;
} {
  const minMs = options?.minMsPlayed ?? 30_000; // Ignore < 30s skips by default
  const allTracks = getAllTracks(db);

  const trackIdSet = new Set(allTracks.map((t) => t.id));
  const fpToTrackId = new Map<string, string>();
  for (const t of allTracks) {
    const fp = canonicalTrackFingerprint(t);
    if (fp && !fpToTrackId.has(fp)) {
      fpToTrackId.set(fp, t.id);
    }
  }

  let matchedToLibrary = 0;
  let newPlaysRecorded = 0;

  const insertStmt = db.prepare(
    `INSERT INTO play_history (track_id, played_at, ms_played, source)
     VALUES (?, ?, ?, 'spotify_export')
     ON CONFLICT(track_id, played_at) DO NOTHING`
  );

  db.exec('BEGIN TRANSACTION');
  try {
    for (const entry of entries) {
      const ms = Number(entry.ms_played ?? entry.msPlayed ?? 0);
      if (ms < minMs) continue;

      const playedAt = (entry.ts || entry.endTime || '').trim();
      if (!playedAt) continue;

      let matchedId: string | null = null;

      // 1. Direct Spotify URI match (Extended Streaming History)
      if (entry.spotify_track_uri && entry.spotify_track_uri.startsWith('spotify:track:')) {
        const candidateId = entry.spotify_track_uri.replace('spotify:track:', '');
        if (trackIdSet.has(candidateId)) {
          matchedId = candidateId;
        }
      }

      // 2. Fallback canonical title + artist fingerprint match
      if (!matchedId) {
        const title = entry.master_metadata_track_name || entry.trackName || '';
        const artist = entry.master_metadata_album_artist_name || entry.artistName || '';
        if (title && artist) {
          const fp = canonicalTrackFingerprint({ name: title, primary_artist: artist });
          matchedId = fpToTrackId.get(fp) || null;
        }
      }

      if (!matchedId) continue;
      matchedToLibrary += 1;

      const res = insertStmt.run(matchedId, playedAt, ms);
      if (Number(res.changes) > 0) {
        newPlaysRecorded += 1;
      }
    }

    recomputeTrackPlayCounts(db);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    totalEntries: entries.length,
    matchedToLibrary,
    newPlaysRecorded,
  };
}
