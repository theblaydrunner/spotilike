export const CORE_MOODS = [
  'Beats',
  'Chill',
  'High Energy',
  'Moody',
  'Party',
  'Upbeat',
] as const;

export const CORE_GENRES = [
  'Acoustic',
  'Ambient',
  'Baroque',
  'Bluegrass',
  'Blues',
  'Classical',
  'Country',
  'Dancehall',
  'Disco',
  'Drum and Bass',
  'Dub',
  'Electronic',
  'Emo',
  'Folk',
  'Funk',
  'Grunge',
  'Hip Hop',
  'House',
  'Indie',
  'Industrial',
  'J-Pop',
  'Jazz',
  'K-Pop',
  'Latin',
  'Metal',
  'Pop',
  'Punk',
  'Rap',
  'Reggae',
  'RnB',
  'Rock',
  'Ska',
  'Soul',
  'Swing',
  'Techno',
  'Trance',
  'Trap',
] as const;

export const COUNTRY_TO_NATIONALITY: Record<string, string> = {
  AR: 'Argentine',
  AU: 'Australian',
  AT: 'Austrian',
  BE: 'Belgian',
  BR: 'Brazilian',
  GB: 'British',
  UK: 'British',
  CA: 'Canadian',
  CL: 'Chilean',
  CN: 'Chinese',
  CO: 'Colombian',
  CZ: 'Czech',
  DK: 'Danish',
  NL: 'Dutch',
  FI: 'Finnish',
  FR: 'French',
  DE: 'German',
  GR: 'Greek',
  HU: 'Hungarian',
  IS: 'Icelandic',
  IN: 'Indian',
  ID: 'Indonesian',
  IE: 'Irish',
  IL: 'Israeli',
  IT: 'Italian',
  JM: 'Jamaican',
  JP: 'Japanese',
  NZ: 'Kiwi',
  KR: 'Korean',
  MX: 'Mexican',
  NG: 'Nigerian',
  NO: 'Norwegian',
  PL: 'Polish',
  PT: 'Portuguese',
  PR: 'Puerto Rican',
  ZA: 'South African',
  ES: 'Spanish',
  SE: 'Swedish',
  CH: 'Swiss',
  TW: 'Taiwan',
  TH: 'Thai',
  TR: 'Turkish',
  UA: 'Ukrainian',
  US: 'American',
};

const GENRE_ALIASES: Array<[RegExp, string]> = [
  [/\b(hip[- ]?hop|boom bap|west coast|east coast|gangsta)\b/i, 'Hip Hop'],
  [/\b(rap|conscious rap|uk rap)\b/i, 'Rap'],
  [/\b(trap)\b/i, 'Trap'],
  [/\b(r&b|rnb|rhythm and blues|neo[- ]?soul|contemporary r&b)\b/i, 'RnB'],
  [/\b(soul|motown)\b/i, 'Soul'],
  [/\b(funk|p-funk|nu-funk)\b/i, 'Funk'],
  [/\b(disco|nu-disco)\b/i, 'Disco'],
  [/\b(drum and bass|drum & bass|dnb|d&b|jungle|liquid dnb)\b/i, 'Drum and Bass'],
  [/\b(house|deep house|tech house|progressive house|french house)\b/i, 'House'],
  [/\b(techno|minimal techno|acid techno)\b/i, 'Techno'],
  [/\b(trance|psytrance|uplifting trance)\b/i, 'Trance'],
  [/\b(dubstep|dub)\b/i, 'Dub'],
  [/\b(electronic|electronica|edm|electro|synthwave|synthpop|idm|downtempo)\b/i, 'Electronic'],
  [/\b(ambient|dark ambient|drone)\b/i, 'Ambient'],
  [/\b(metal|heavy metal|thrash|metalcore|nu[- ]?metal|death metal|black metal|progressive metal)\b/i, 'Metal'],
  [/\b(grunge)\b/i, 'Grunge'],
  [/\b(punk|pop punk|post-punk|hardcore punk)\b/i, 'Punk'],
  [/\b(emo|screamo)\b/i, 'Emo'],
  [/\b(ska)\b/i, 'Ska'],
  [/\b(industrial)\b/i, 'Industrial'],
  [/\b(indie|indie rock|indie pop|shoegaze|dream pop|lo-?fi)\b/i, 'Indie'],
  [/\b(rock|classic rock|alt[- ]?rock|alternative rock|hard rock|psychedelic rock|prog rock)\b/i, 'Rock'],
  [/\b(k-?pop|korean pop)\b/i, 'K-Pop'],
  [/\b(j-?pop|japanese pop|city pop)\b/i, 'J-Pop'],
  [/\b(latin|reggaeton|salsa|bachata|bossa nova|latin pop)\b/i, 'Latin'],
  [/\b(reggae|roots reggae)\b/i, 'Reggae'],
  [/\b(dancehall)\b/i, 'Dancehall'],
  [/\b(jazz|bebop|acid jazz|smooth jazz|fusion)\b/i, 'Jazz'],
  [/\b(swing|big band)\b/i, 'Swing'],
  [/\b(blues|delta blues|electric blues)\b/i, 'Blues'],
  [/\b(country|alt-country|americana)\b/i, 'Country'],
  [/\b(bluegrass)\b/i, 'Bluegrass'],
  [/\b(folk|indie folk|singer-songwriter)\b/i, 'Folk'],
  [/\b(acoustic|unplugged)\b/i, 'Acoustic'],
  [/\b(baroque)\b/i, 'Baroque'],
  [/\b(classical|orchestral|symphony|soundtrack|score)\b/i, 'Classical'],
  [/\b(pop|dance pop|electropop|art pop|synth-pop)\b/i, 'Pop'],
];

const MOOD_ALIASES: Array<[RegExp, string]> = [
  [/\b(chill|chillout|relax|relaxing|calm|mellow|ambient|downtempo|lounge|lo-?fi|dreamy|smooth|acoustic|soft rock|folk|jazz|soul|r&b|rnb|bossa)\b/i, 'Chill'],
  [/\b(high energy|energetic|workout|gym|hype|aggressive|intense|adrenaline|heavy|thrash|metal|hard rock|arena rock|glam|punk|industrial|drum and bass|hardstyle|techno|trance)\b/i, 'High Energy'],
  [/\b(party|club|dance|danceable|festival|banger|house|disco|reggaeton|edm|rave|electronic)\b/i, 'Party'],
  [/\b(upbeat|happy|feel good|sunny|uplifting|fun|cheerful|bright|summer|funk|pop rock|new wave|ska|reggae|dancehall|latin|j-pop|k-pop|pop)\b/i, 'Upbeat'],
  [/\b(moody|sad|melanchol|dark|brooding|emotional|introspective|nostalgic|somber|bittersweet|emo|grunge|post-punk|blues|shoegaze|gothic|psychedelic|progressive|classical|soundtrack|score|indie)\b/i, 'Moody'],
  [/\b(beats|instrumental|hip[- ]?hop|rap|trap|groove|groovy|rhythmic|boombap|trip-hop|phonk|dub)\b/i, 'Beats'],
];

export function inferMoodsFromGenresAndSubgenres(
  genres: string[],
  subgenres: string[]
): string[] {
  const inferred = new Set<string>();
  const combined = [...subgenres, ...genres];
  for (const tag of combined) {
    for (const [pattern, mood] of MOOD_ALIASES) {
      if (pattern.test(tag)) {
        inferred.add(mood);
      }
    }
  }
  // Fallback for generic plain "Rock" or "Country" when no subgenre matched
  if (inferred.size === 0) {
    const lowerGenres = genres.map((g) => g.toLowerCase());
    if (lowerGenres.includes('rock')) inferred.add('High Energy');
    else if (lowerGenres.includes('country') || lowerGenres.includes('bluegrass')) {
      inferred.add('Chill');
    } else if (lowerGenres.includes('swing') || lowerGenres.includes('baroque')) {
      inferred.add('Moody');
    }
  }
  return Array.from(inferred).slice(0, 3);
}

export function countryCodeToNationality(code?: string | null): string | null {
  if (!code) return null;
  const upper = code.trim().toUpperCase();
  return COUNTRY_TO_NATIONALITY[upper] || null;
}

export function normalizeArtistKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function mapRawTagsToTaxonomy(rawTags: string[]): {
  genres: string[];
  subgenres: string[];
  moods: string[];
} {
  const genres = new Set<string>();
  const subgenres = new Set<string>();
  const moods = new Set<string>();

  for (const raw of rawTags) {
    const tag = raw.trim();
    if (!tag || tag.length < 2 || tag.length > 40) continue;
    // Ignore noisy Last.fm user tags
    if (/^(seen live|favorites|favourites|my |albums i own|spotify|under 2000|\d{4}s?)$/i.test(tag)) {
      continue;
    }

    let matchedGenre = false;
    for (const [pattern, canonical] of GENRE_ALIASES) {
      if (pattern.test(tag)) {
        genres.add(canonical);
        matchedGenre = true;
        if (tag.toLowerCase() !== canonical.toLowerCase()) {
          subgenres.add(toTitleCase(tag));
        }
      }
    }

    for (const [pattern, mood] of MOOD_ALIASES) {
      if (pattern.test(tag)) {
        moods.add(mood);
      }
    }

    if (!matchedGenre && tag.split(/\s+/).length <= 3 && !/\d{4}/.test(tag)) {
      // Keep clean descriptive genre-like tags as subgenres (capped later)
      if (/(rock|pop|metal|rap|hop|wave|core|step|funk|jazz|soul|house|techno|folk|punk|blues|electro)/i.test(tag)) {
        subgenres.add(toTitleCase(tag));
      }
    }
  }

  if (moods.size === 0 && (genres.size > 0 || subgenres.size > 0)) {
    for (const m of inferMoodsFromGenresAndSubgenres(
      Array.from(genres),
      Array.from(subgenres)
    )) {
      moods.add(m);
    }
  }

  return {
    genres: Array.from(genres).slice(0, 6),
    subgenres: Array.from(subgenres).slice(0, 8),
    moods: Array.from(moods).slice(0, 4),
  };
}

export function toTitleCase(input: string): string {
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
}

export function uniqueStrings(items: string[], max = 10): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}
