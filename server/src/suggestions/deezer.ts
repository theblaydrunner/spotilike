export interface DeezerTrackCandidate {
  title: string;
  artist: string;
  album: string;
  rank: number;
  popularity: number; // normalized 0-100
  previewUrl: string | null;
  coverUrl: string | null;
  bpm: number | null;
  isrc: string | null;
}

const DEEZER_BASE = 'https://api.deezer.com';

export function normalizeDeezerRank(rank?: number | null): number {
  if (!rank || !Number.isFinite(rank)) return 30;
  // Deezer ranks roughly span 50k (obscure) to 950k+ (mega hits)
  return Math.max(0, Math.min(100, Math.round((rank / 900_000) * 100)));
}

async function deezerGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${DEEZER_BASE}${path}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as T & { error?: unknown };
    if (data && typeof data === 'object' && 'error' in data && data.error) {
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export async function searchDeezerArtistId(artistName: string): Promise<number | null> {
  const q = encodeURIComponent(artistName.trim());
  const data = await deezerGet<{ data?: Array<{ id: number; name: string }> }>(
    `/search/artist?q=${q}&limit=3`
  );
  const first = data?.data?.[0];
  return first ? first.id : null;
}

interface RawDeezerTrack {
  title?: string;
  rank?: number;
  preview?: string;
  bpm?: number;
  isrc?: string;
  artist?: { name?: string };
  album?: { title?: string; cover_medium?: string };
}

function mapDeezerTrack(t: RawDeezerTrack): DeezerTrackCandidate | null {
  if (!t.title || !t.artist?.name) return null;
  return {
    title: t.title,
    artist: t.artist.name,
    album: t.album?.title || '',
    rank: t.rank || 0,
    popularity: normalizeDeezerRank(t.rank),
    previewUrl: t.preview || null,
    coverUrl: t.album?.cover_medium || null,
    bpm: t.bpm && t.bpm > 0 ? Math.round(t.bpm) : null,
    isrc: t.isrc || null,
  };
}

export async function getDeezerRelatedTracksForArtist(
  artistName: string,
  options: { similarityDepth: number; maxPerArtist?: number }
): Promise<DeezerTrackCandidate[]> {
  const artistId = await searchDeezerArtistId(artistName);
  if (!artistId) return [];

  const results: DeezerTrackCandidate[] = [];
  const maxPerArtist = options.maxPerArtist || 6;

  // 1. Deezer Artist Radio (tightest similarity mix)
  const radio = await deezerGet<{ data?: RawDeezerTrack[] }>(`/artist/${artistId}/radio?limit=25`);
  for (const raw of radio?.data || []) {
    const mapped = mapDeezerTrack(raw);
    if (mapped) results.push(mapped);
  }

  // 2. Related Artists -> Top Tracks (depth scales with similarity slider)
  const relatedLimit = options.similarityDepth >= 65 ? 8 : options.similarityDepth >= 35 ? 5 : 3;
  const related = await deezerGet<{ data?: Array<{ id: number; name: string }> }>(
    `/artist/${artistId}/related?limit=${relatedLimit}`
  );

  for (const rel of related?.data || []) {
    const top = await deezerGet<{ data?: RawDeezerTrack[] }>(
      `/artist/${rel.id}/top?limit=${maxPerArtist}`
    );
    for (const raw of top?.data || []) {
      const mapped = mapDeezerTrack(raw);
      if (mapped) results.push(mapped);
    }
  }

  return results;
}

export async function lookupDeezerPreview(
  artist: string,
  title: string
): Promise<{ previewUrl: string | null; coverUrl: string | null; popularity: number } | null> {
  const cleanTitle = title.replace(/"/g, '').trim();
  const cleanArtist = artist.replace(/"/g, '').trim();
  const q = encodeURIComponent(`artist:"${cleanArtist}" track:"${cleanTitle}"`);
  const data = await deezerGet<{ data?: RawDeezerTrack[] }>(`/search/track?q=${q}&limit=1`);
  const first = data?.data?.[0];
  if (!first) return null;
  return {
    previewUrl: first.preview || null,
    coverUrl: first.album?.cover_medium || null,
    popularity: normalizeDeezerRank(first.rank),
  };
}
