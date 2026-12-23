import { mapRawTagsToTaxonomy } from './taxonomy.js';

export interface ItunesGenreResult {
  primaryGenre: string | null;
  genres: string[];
  subgenres: string[];
  moods: string[];
}

let lastItunesReq = 0;

export async function lookupItunesGenre(
  artist: string,
  track: string
): Promise<ItunesGenreResult> {
  const elapsed = Date.now() - lastItunesReq;
  if (elapsed < 350) {
    await new Promise((r) => setTimeout(r, 350 - elapsed));
  }
  lastItunesReq = Date.now();

  const term = encodeURIComponent(`${artist} ${track}`.trim());
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${term}&entity=song&limit=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) {
      return { primaryGenre: null, genres: [], subgenres: [], moods: [] };
    }
    const data = (await res.json()) as {
      results?: Array<{ primaryGenreName?: string }>;
    };
    const primary = data.results?.[0]?.primaryGenreName?.trim() || null;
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
  } catch {
    return { primaryGenre: null, genres: [], subgenres: [], moods: [] };
  }
}
