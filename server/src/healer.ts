import { getAllTracks, getDb, getSpotifyAuth, type TrackRecord } from './db.js';
import {
  normalizeArtistSimple,
  normalizeCanonicalTitle,
  scoreTrackOfficialness,
} from './rules/filters.js';
import {
  fetchSpotifyTracksMarketStatus,
  removeTracksFromLikedSongs,
  saveTracksToLikedSongs,
  searchPlayableSpotifyTracks,
  type SpotifyTrackMarketCheck,
} from './spotify.js';

export interface ReplacementCandidate {
  id: string;
  uri: string;
  name: string;
  artist: string;
  albumName: string;
  albumImageUrl: string;
  releaseDate: string;
  popularity: number;
  officialnessScore: number;
  externalUrl: string;
  source: 'spotify_relink' | 'spotify_search';
}

export interface BrokenTrackIssue {
  trackId: string;
  name: string;
  primaryArtist: string;
  albumName: string;
  albumImageUrl: string;
  addedAt: string;
  playCount: number;
  issueType: 'unavailable' | 'relinked';
  reason: string;
  replacement: ReplacementCandidate | null;
}

export interface LibraryHealthScanResult {
  scannedCount: number;
  unavailableCount: number;
  relinkedCount: number;
  healableCount: number;
  issues: BrokenTrackIssue[];
  scannedAt: string;
}

function scoreSpotifyCandidate(
  candidate: SpotifyTrackMarketCheck,
  expectedTitle: string,
  expectedArtist: string
): number {
  const fakeTrack = {
    name: candidate.name,
    album_name: candidate.album?.name || '',
    popularity: candidate.popularity || 0,
    release_year: candidate.album?.release_date
      ? Number(candidate.album.release_date.slice(0, 4)) || null
      : null,
    play_count: 0,
  } as TrackRecord;

  let score = scoreTrackOfficialness(fakeTrack);

  const normCandTitle = normalizeCanonicalTitle(candidate.name);
  const normExpTitle = normalizeCanonicalTitle(expectedTitle);
  if (normCandTitle === normExpTitle) {
    score += 30;
  } else if (normCandTitle.includes(normExpTitle) || normExpTitle.includes(normCandTitle)) {
    score += 10;
  } else {
    score -= 40;
  }

  const candArtist = normalizeArtistSimple(candidate.artists?.[0]?.name || '');
  const expArtist = normalizeArtistSimple(expectedArtist);
  if (candArtist === expArtist) {
    score += 25;
  } else if (candArtist.includes(expArtist) || expArtist.includes(candArtist)) {
    score += 10;
  } else {
    score -= 50;
  }

  return score;
}

export function pickBestPlayableReplacement(
  candidates: SpotifyTrackMarketCheck[],
  expectedTitle: string,
  expectedArtist: string,
  excludeTrackId: string
): ReplacementCandidate | null {
  const playable = candidates.filter(
    (c) => c && c.id && c.id !== excludeTrackId && c.is_playable !== false
  );
  if (playable.length === 0) return null;

  const scored = playable
    .map((c) => ({
      candidate: c,
      score: scoreSpotifyCandidate(c, expectedTitle, expectedArtist),
    }))
    .sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best || best.score < 60) return null;

  const c = best.candidate;
  return {
    id: c.id,
    uri: c.uri,
    name: c.name,
    artist: c.artists?.map((a) => a.name).join(', ') || expectedArtist,
    albumName: c.album?.name || '',
    albumImageUrl: c.album?.images?.[0]?.url || '',
    releaseDate: c.album?.release_date || '',
    popularity: c.popularity || 0,
    officialnessScore: best.score,
    externalUrl: c.external_urls?.spotify || `https://open.spotify.com/track/${c.id}`,
    source: 'spotify_search',
  };
}

export async function scanLibraryHealth(maxTracks = 500): Promise<LibraryHealthScanResult> {
  if (!getSpotifyAuth()) {
    throw new Error('Spotify is not connected.');
  }

  const allTracks = getAllTracks();
  const sample = allTracks.slice(0, Math.min(allTracks.length, Math.max(50, maxTracks)));
  const marketMap = await fetchSpotifyTracksMarketStatus(sample.map((t) => t.id));

  const issues: BrokenTrackIssue[] = [];
  let unavailableCount = 0;
  let relinkedCount = 0;

  for (const track of sample) {
    const status = marketMap.get(track.id);

    // Case 1: Track missing or marked unplayable in user's market
    if (!status || status.is_playable === false) {
      unavailableCount += 1;
      let replacement: ReplacementCandidate | null = null;
      try {
        const searchHits = await searchPlayableSpotifyTracks(track.name, track.primary_artist);
        replacement = pickBestPlayableReplacement(
          searchHits,
          track.name,
          track.primary_artist,
          track.id
        );
      } catch {
        // Keep replacement null if search fails
      }

      issues.push({
        trackId: track.id,
        name: track.name,
        primaryArtist: track.primary_artist,
        albumName: track.album_name,
        albumImageUrl: track.album_image_url,
        addedAt: track.added_at,
        playCount: track.play_count,
        issueType: 'unavailable',
        reason: status?.restrictions?.reason
          ? `Unavailable (${status.restrictions.reason})`
          : 'Greyed-out / removed from Spotify catalog',
        replacement,
      });
      continue;
    }

    // Case 2: Track was silently relinked by Spotify to a newer playable ID
    if (status.linked_from && status.id && status.id !== track.id) {
      relinkedCount += 1;
      issues.push({
        trackId: track.id,
        name: track.name,
        primaryArtist: track.primary_artist,
        albumName: track.album_name,
        albumImageUrl: track.album_image_url,
        addedAt: track.added_at,
        playCount: track.play_count,
        issueType: 'relinked',
        reason: 'Old catalog edition relinked by Spotify to a newer playable release',
        replacement: {
          id: status.id,
          uri: status.uri,
          name: status.name,
          artist: status.artists?.map((a) => a.name).join(', ') || track.primary_artist,
          albumName: status.album?.name || track.album_name,
          albumImageUrl: status.album?.images?.[0]?.url || track.album_image_url,
          releaseDate: status.album?.release_date || track.release_date,
          popularity: status.popularity || track.popularity,
          officialnessScore: 150,
          externalUrl: status.external_urls?.spotify || `https://open.spotify.com/track/${status.id}`,
          source: 'spotify_relink',
        },
      });
    }
  }

  return {
    scannedCount: sample.length,
    unavailableCount,
    relinkedCount,
    healableCount: issues.filter((i) => Boolean(i.replacement)).length,
    issues,
    scannedAt: new Date().toISOString(),
  };
}

export async function healTracks(
  pairs: Array<{ oldTrackId: string; newTrackId: string }>
): Promise<{ healedCount: number }> {
  if (!getSpotifyAuth()) {
    throw new Error('Spotify is not connected.');
  }
  const cleanPairs = pairs.filter((p) => p.oldTrackId && p.newTrackId && p.oldTrackId !== p.newTrackId);
  if (cleanPairs.length === 0) return { healedCount: 0 };

  // 1. Save playable replacements to Spotify Liked Songs first (safe: never lose a song)
  await saveTracksToLikedSongs(cleanPairs.map((p) => p.newTrackId));

  // 2. Remove the dead/greyed-out track IDs from Spotify Liked Songs
  await removeTracksFromLikedSongs(cleanPairs.map((p) => p.oldTrackId));

  // 3. Remove old IDs from local SQLite (next sync or immediate refresh brings in new metadata;
  //    preserve play_count on play_history by transferring if needed)
  const db = getDb();
  const deleteStmt = db.prepare('DELETE FROM tracks WHERE id = ?');
  const migrateHistoryStmt = db.prepare(
    'UPDATE OR IGNORE play_history SET track_id = ? WHERE track_id = ?'
  );

  for (const pair of cleanPairs) {
    migrateHistoryStmt.run(pair.newTrackId, pair.oldTrackId);
    deleteStmt.run(pair.oldTrackId);
  }

  return { healedCount: cleanPairs.length };
}
