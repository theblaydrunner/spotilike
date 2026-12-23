import { getArtistCache } from '../db.js';
import { lookupArtistMusicBrainz } from '../enrichment/musicbrainz.js';
import { normalizeArtistKey } from '../enrichment/taxonomy.js';
import {
  searchDeezerArtistId,
  type DeezerTrackCandidate,
} from './deezer.js';

const LB_SIMILAR_ARTISTS_URL =
  'https://labs.api.listenbrainz.org/similar-artists/json';
const LB_ALGORITHM =
  'session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30';

export async function getListenBrainzSimilarArtists(
  artistName: string,
  limit = 8
): Promise<Array<{ name: string; score: number }>> {
  const norm = normalizeArtistKey(artistName);
  let mbid = getArtistCache(norm)?.mbid || '';

  if (!mbid) {
    try {
      await lookupArtistMusicBrainz(artistName);
      mbid = getArtistCache(norm)?.mbid || '';
    } catch {
      return [];
    }
  }
  if (!mbid) return [];

  try {
    const url = `${LB_SIMILAR_ARTISTS_URL}?artist_mbids=${encodeURIComponent(mbid)}&algorithm=${LB_ALGORITHM}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{
      name?: string;
      score?: number;
    }>;
    if (!Array.isArray(data)) return [];
    return data
      .filter((a) => typeof a.name === 'string' && a.name.trim().length > 0)
      .slice(0, limit)
      .map((a) => ({
        name: a.name!.trim(),
        score: Number(a.score || 50),
      }));
  } catch {
    return [];
  }
}

export async function getListenBrainzTracksForArtist(
  artistName: string,
  options: { similarityDepth: number; maxPerArtist?: number }
): Promise<DeezerTrackCandidate[]> {
  const artistCount = options.similarityDepth >= 65 ? 7 : options.similarityDepth >= 35 ? 5 : 3;
  const similarArtists = await getListenBrainzSimilarArtists(artistName, artistCount);
  if (similarArtists.length === 0) return [];

  const maxPerArtist = options.maxPerArtist || 4;
  const results: DeezerTrackCandidate[] = [];

  for (const sim of similarArtists) {
    const dzId = await searchDeezerArtistId(sim.name);
    if (!dzId) continue;
    try {
      const res = await fetch(
        `https://api.deezer.com/artist/${dzId}/top?limit=${maxPerArtist}`
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        data?: Array<{
          title?: string;
          rank?: number;
          preview?: string;
          bpm?: number;
          isrc?: string;
          artist?: { name?: string };
          album?: { title?: string; cover_medium?: string };
        }>;
      };
      for (const t of data.data || []) {
        if (!t.title || !t.artist?.name) continue;
        results.push({
          title: t.title,
          artist: t.artist.name,
          album: t.album?.title || '',
          rank: t.rank || 0,
          popularity: t.rank ? Math.max(0, Math.min(100, Math.round((t.rank / 900_000) * 100))) : 50,
          previewUrl: t.preview || null,
          coverUrl: t.album?.cover_medium || null,
          bpm: t.bpm && t.bpm > 0 ? Math.round(t.bpm) : null,
          isrc: t.isrc || null,
        });
      }
    } catch {
      // ignore individual artist lookup failure
    }
  }

  return results;
}
