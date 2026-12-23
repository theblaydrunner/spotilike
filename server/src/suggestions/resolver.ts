import { spotifyFetch } from '../spotify.js';
import { normalizeArtistSimple, normalizeCanonicalTitle } from '../rules/filters.js';

export interface SpotifySearchTrackCandidate {
  id: string;
  uri: string;
  name: string;
  popularity: number;
  artists: Array<{ name: string }>;
  album: {
    name: string;
    album_type: string; // 'album' | 'single' | 'compilation'
    release_date?: string;
    images?: Array<{ url: string }>;
  };
}

/**
 * Canonical Album / "Officialness" Scorer for Spotify track search candidates:
 * Original Studio Album > Deluxe/Remaster Studio Album > Single/EP > Compilation/Greatest Hits/Soundtrack/Live
 */
export function scoreSpotifyCandidateOfficialness(
  candidate: SpotifySearchTrackCandidate,
  targetTitle: string,
  targetArtist: string,
  preferCanonicalAlbum = true
): number {
  let score = 0;

  const candTitleNorm = normalizeCanonicalTitle(candidate.name);
  const targetTitleNorm = normalizeCanonicalTitle(targetTitle);
  const candArtistNorm = normalizeArtistSimple(candidate.artists?.[0]?.name || '');
  const targetArtistNorm = normalizeArtistSimple(targetArtist);

  if (candTitleNorm === targetTitleNorm) score += 60;
  else if (candTitleNorm.includes(targetTitleNorm) || targetTitleNorm.includes(candTitleNorm)) score += 30;

  if (candArtistNorm === targetArtistNorm) score += 50;
  else if (candArtistNorm.includes(targetArtistNorm) || targetArtistNorm.includes(candArtistNorm)) score += 25;

  if (!preferCanonicalAlbum) {
    return score + (candidate.popularity || 0);
  }

  const albumName = candidate.album?.name || '';
  const albumType = (candidate.album?.album_type || '').toLowerCase();
  const trackName = candidate.name || '';

  // Strong preference for original studio album
  if (albumType === 'album') score += 45;
  else if (albumType === 'single') score += 15;
  else if (albumType === 'compilation') score -= 45;

  // Penalize offshoots, deluxe, remasters, live, karaoke, compilations
  if (/\b(greatest hits|best of|anthology|collection|essentials|compilation|now that's what|soundtrack|ost|tribute|karaoke)\b/i.test(albumName)) {
    score -= 50;
  }
  if (/\b(deluxe|expanded|super deluxe|anniversary|collector|special edition|bonus track)\b/i.test(albumName)) {
    score -= 18;
  }
  if (/\b(remaster|remastered)\b/i.test(albumName) || /\b(remaster|remastered)\b/i.test(trackName)) {
    score -= 10;
  }
  if (/\b(live|unplugged|acoustic|demo|remix|karaoke|instrumental)\b/i.test(trackName)) {
    score -= 40;
  }

  // Popularity tie-breaker (0..25)
  score += Math.round((candidate.popularity || 0) * 0.25);

  return score;
}

export function pickBestSpotifyCandidate(
  candidates: SpotifySearchTrackCandidate[],
  targetTitle: string,
  targetArtist: string,
  preferCanonicalAlbum = true
): SpotifySearchTrackCandidate | null {
  if (!candidates || candidates.length === 0) return null;
  const ranked = [...candidates].sort(
    (a, b) =>
      scoreSpotifyCandidateOfficialness(b, targetTitle, targetArtist, preferCanonicalAlbum) -
      scoreSpotifyCandidateOfficialness(a, targetTitle, targetArtist, preferCanonicalAlbum)
  );
  return ranked[0] || null;
}

export async function resolveTrackToSpotify(
  title: string,
  artist: string,
  options?: { isrc?: string | null; preferCanonicalAlbum?: boolean }
): Promise<{ uri: string; albumName: string; trackName: string } | null> {
  const preferCanonical = options?.preferCanonicalAlbum !== false;

  // 1. Try ISRC lookup first if available (and not forcing canonical album search)
  if (options?.isrc && !preferCanonical) {
    const q = encodeURIComponent(`isrc:${options.isrc}`);
    const res = await spotifyFetch<{ tracks?: { items?: SpotifySearchTrackCandidate[] } }>(
      `/search?q=${q}&type=track&limit=5`
    ).catch(() => null);
    const hit = res?.tracks?.items?.[0];
    if (hit) {
      return { uri: hit.uri, albumName: hit.album?.name || '', trackName: hit.name };
    }
  }

  // 2. Search by track + artist (limit=10 complies with Spotify's 2026 API limit) and rank by Officialness
  const cleanTitle = title.replace(/"/g, '').trim();
  const cleanArtist = artist.replace(/"/g, '').trim();
  const q = encodeURIComponent(`track:"${cleanTitle}" artist:"${cleanArtist}"`);
  let res = await spotifyFetch<{ tracks?: { items?: SpotifySearchTrackCandidate[] } }>(
    `/search?q=${q}&type=track&limit=10`
  ).catch(() => null);

  let items = res?.tracks?.items || [];
  if (items.length === 0) {
    // Looser fallback query
    const looseQ = encodeURIComponent(`${cleanTitle} ${cleanArtist}`);
    res = await spotifyFetch<{ tracks?: { items?: SpotifySearchTrackCandidate[] } }>(
      `/search?q=${looseQ}&type=track&limit=10`
    ).catch(() => null);
    items = res?.tracks?.items || [];
  }

  const best = pickBestSpotifyCandidate(items, title, artist, preferCanonical);
  if (!best) return null;
  return {
    uri: best.uri,
    albumName: best.album?.name || '',
    trackName: best.name,
  };
}
