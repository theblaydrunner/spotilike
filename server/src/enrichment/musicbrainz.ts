import { APP_VERSION } from '../config.js';
import { getArtistCache, upsertArtistCache } from '../db.js';
import {
  countryCodeToNationality,
  mapRawTagsToTaxonomy,
  normalizeArtistKey,
} from './taxonomy.js';

const MB_BASE = 'https://musicbrainz.org/ws/2';
const USER_AGENT = `Spotilike/${APP_VERSION} (https://github.com/theblaydrunner/spotilike)`;

let lastRequestAt = 0;

async function rateLimitMusicBrainz(): Promise<void> {
  const elapsed = Date.now() - lastRequestAt;
  const minIntervalMs = 1100; // MusicBrainz policy: max 1 req/sec
  if (elapsed < minIntervalMs) {
    await new Promise((r) => setTimeout(r, minIntervalMs - elapsed));
  }
  lastRequestAt = Date.now();
}

export interface MusicBrainzArtistResult {
  nationality: string | null;
  countryCode: string | null;
  genres: string[];
  subgenres: string[];
  moods: string[];
  fromCache: boolean;
}

export async function lookupArtistMusicBrainz(
  artistName: string
): Promise<MusicBrainzArtistResult> {
  const normKey = normalizeArtistKey(artistName);
  if (!normKey) {
    return { nationality: null, countryCode: null, genres: [], subgenres: [], moods: [], fromCache: false };
  }

  const cached = getArtistCache(normKey);
  if (cached) {
    const rawTags = JSON.parse(cached.tags_json || '[]') as string[];
    const mapped = mapRawTagsToTaxonomy(rawTags);
    return {
      nationality: cached.nationality,
      countryCode: cached.country_code,
      genres: mapped.genres,
      subgenres: mapped.subgenres,
      moods: mapped.moods,
      fromCache: true,
    };
  }

  await rateLimitMusicBrainz();

  const query = encodeURIComponent(`artist:"${artistName.replace(/"/g, '')}"`);
  const url = `${MB_BASE}/artist?query=${query}&fmt=json&limit=3`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`MusicBrainz HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    artists?: Array<{
      id: string;
      name: string;
      score?: number;
      country?: string;
      area?: { name?: string; 'iso-3166-1-codes'?: string[] };
      'begin-area'?: { name?: string };
      tags?: Array<{ name: string; count?: number }>;
    }>;
  };

  const candidates = data.artists || [];
  const exact = candidates.find((a) => normalizeArtistKey(a.name) === normKey);
  const best = exact || candidates[0];

  if (!best) {
    upsertArtistCache({
      artist_name_norm: normKey,
      artist_name: artistName,
      mbid: '',
      country_code: null,
      nationality: null,
      tags_json: '[]',
    });
    return { nationality: null, countryCode: null, genres: [], subgenres: [], moods: [], fromCache: false };
  }

  const countryCode =
    best.country || best.area?.['iso-3166-1-codes']?.[0] || null;
  const nationality = countryCodeToNationality(countryCode);
  const rawTags = (best.tags || [])
    .sort((a, b) => (b.count || 0) - (a.count || 0))
    .map((t) => t.name);

  upsertArtistCache({
    artist_name_norm: normKey,
    artist_name: best.name || artistName,
    mbid: best.id || '',
    country_code: countryCode,
    nationality,
    tags_json: JSON.stringify(rawTags),
  });

  const mapped = mapRawTagsToTaxonomy(rawTags);
  return {
    nationality,
    countryCode,
    genres: mapped.genres,
    subgenres: mapped.subgenres,
    moods: mapped.moods,
    fromCache: false,
  };
}
