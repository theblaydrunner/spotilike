import { normalizeCanonicalTitle } from '../rules/filters.js';
import { mapRawTagsToTaxonomy } from './taxonomy.js';

export interface ItunesGenreResult {
  primaryGenre: string | null;
  genres: string[];
  subgenres: string[];
  moods: string[];
}

let lastItunesReq = 0;
const artistGenreCache = new Map<string, ItunesGenreResult>();

async function throttleItunes(): Promise<void> {
  const elapsed = Date.now() - lastItunesReq;
  if (elapsed < 350) {
    await new Promise((r) => setTimeout(r, 350 - elapsed));
  }
  lastItunesReq = Date.now();
}

function mapApplePrimaryGenre(primary: string | null): ItunesGenreResult {
  if (!primary) {
    return { primaryGenre: null, genres: [], subgenres: [], moods: [] };
  }
  // Split compound Apple genre names like "Hip-Hop/Rap" or "R&B/Soul"
  const parts = primary.split('/').map((p) => p.trim()).filter(Boolean);
  const mapped = mapRawTagsToTaxonomy([primary, ...parts]);
  return {
    primaryGenre: primary,
    genres: mapped.genres,
    subgenres: mapped.subgenres,
    moods: mapped.moods,
  };
}

export async function lookupItunesArtistGenre(artist: string): Promise<ItunesGenreResult> {
  const key = artist.trim().toLowerCase();
  if (!key) return { primaryGenre: null, genres: [], subgenres: [], moods: [] };
  const cached = artistGenreCache.get(key);
  if (cached) return cached;

  await throttleItunes();
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(artist.trim())}&entity=musicArtist&limit=1`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return { primaryGenre: null, genres: [], subgenres: [], moods: [] };
    const data = (await res.json()) as {
      results?: Array<{ primaryGenreName?: string }>;
    };
    const result = mapApplePrimaryGenre(data.results?.[0]?.primaryGenreName?.trim() || null);
    artistGenreCache.set(key, result);
    return result;
  } catch {
    return { primaryGenre: null, genres: [], subgenres: [], moods: [] };
  }
}

export async function lookupItunesGenre(
  artist: string,
  track: string
): Promise<ItunesGenreResult> {
  await throttleItunes();

  // Strip "- Remastered 2012", "- 2018 Remaster", "(feat. ...)", "(Deluxe)", etc. before searching
  const cleanTitle = normalizeCanonicalTitle(track) || track.trim();
  const term = encodeURIComponent(`${artist.trim()} ${cleanTitle}`.trim());
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${term}&entity=song&limit=1`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        results?: Array<{ primaryGenreName?: string }>;
      };
      const primary = data.results?.[0]?.primaryGenreName?.trim() || null;
      const mapped = mapApplePrimaryGenre(primary);
      if (mapped.genres.length > 0) {
        return mapped;
      }
    }
  } catch {
    // fall through to artist fallback
  }

  // Fallback: look up the primary artist's genre on iTunes (cached per artist)
  return lookupItunesArtistGenre(artist);
}
