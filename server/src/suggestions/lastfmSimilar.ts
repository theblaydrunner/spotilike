const LASTFM_BASE = 'https://ws.audioscrobbler.com/2.0/';

export interface LastFmSimilarCandidate {
  title: string;
  artist: string;
  matchScore: number; // 0.0 - 1.0
  playcount: number;
}

export async function getLastFmSimilarTracks(
  artist: string,
  track: string,
  apiKey: string,
  limit = 15
): Promise<LastFmSimilarCandidate[]> {
  if (!apiKey.trim()) return [];
  const qs = new URLSearchParams({
    method: 'track.getSimilar',
    artist,
    track,
    api_key: apiKey.trim(),
    format: 'json',
    autocorrect: '1',
    limit: String(limit),
  });

  try {
    const res = await fetch(`${LASTFM_BASE}?${qs.toString()}`);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      similartracks?: {
        track?: Array<{
          name?: string;
          match?: number | string;
          playcount?: number | string;
          artist?: { name?: string };
        }>;
      };
    };

    const items = data.similartracks?.track || [];
    const out: LastFmSimilarCandidate[] = [];
    for (const item of items) {
      if (!item.name || !item.artist?.name) continue;
      out.push({
        title: item.name,
        artist: item.artist.name,
        matchScore: Math.max(0, Math.min(1, Number(item.match || 0.5))),
        playcount: Number(item.playcount || 0),
      });
    }
    return out;
  } catch {
    return [];
  }
}
