import { mapRawTagsToTaxonomy } from './taxonomy.js';

const LASTFM_BASE = 'https://ws.audioscrobbler.com/2.0/';

export interface LastFmTagResult {
  genres: string[];
  subgenres: string[];
  moods: string[];
  rawTags: string[];
}

async function fetchTopTags(
  method: 'track.getTopTags' | 'artist.getTopTags',
  params: Record<string, string>,
  apiKey: string
): Promise<string[]> {
  const qs = new URLSearchParams({
    method,
    api_key: apiKey,
    format: 'json',
    autocorrect: '1',
    ...params,
  });

  const res = await fetch(`${LASTFM_BASE}?${qs.toString()}`);
  if (!res.ok) {
    throw new Error(`Last.fm HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    error?: number;
    message?: string;
    toptags?: { tag?: Array<{ name: string; count?: number }> };
  };

  if (data.error) {
    // Error 6 = Track/Artist not found (non-fatal)
    if (data.error === 6) return [];
    throw new Error(`Last.fm API error ${data.error}: ${data.message || 'Unknown error'}`);
  }

  const tags = data.toptags?.tag || [];
  return tags
    .filter((t) => typeof t.name === 'string' && (t.count === undefined || t.count >= 5))
    .slice(0, 15)
    .map((t) => t.name);
}

export async function lookupLastFmTags(
  artist: string,
  track: string,
  apiKey: string
): Promise<LastFmTagResult> {
  const trackTags = await fetchTopTags('track.getTopTags', { artist, track }, apiKey);
  let combined = [...trackTags];

  if (combined.length < 3) {
    const artistTags = await fetchTopTags('artist.getTopTags', { artist }, apiKey);
    combined = [...combined, ...artistTags];
  }

  const mapped = mapRawTagsToTaxonomy(combined);
  return {
    genres: mapped.genres,
    subgenres: mapped.subgenres,
    moods: mapped.moods,
    rawTags: combined,
  };
}

export async function testLastFmApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, message: 'API key is empty.' };
  try {
    const tags = await fetchTopTags(
      'artist.getTopTags',
      { artist: 'Daft Punk' },
      key
    );
    return {
      ok: true,
      message: `Connected to Last.fm (${tags.slice(0, 4).join(', ') || 'OK'})`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Failed to connect to Last.fm',
    };
  }
}
