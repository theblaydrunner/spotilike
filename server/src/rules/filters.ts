import type { TrackRecord } from '../db.js';

export type PlaylistSortMode =
  | 'added_desc'
  | 'added_asc'
  | 'year_desc'
  | 'year_asc'
  | 'popularity_desc'
  | 'plays_desc'
  | 'plays_asc'
  | 'interleave_artists';

export interface PlaylistCurationFilters {
  dedupAlternateVersions?: boolean;
  dedupPreference?: 'officialness' | 'most_played';
  excludeLive?: boolean;
  excludeAcoustic?: boolean;
  excludeRemix?: boolean;
  excludeSkits?: boolean;
  maxTracksPerArtist?: number | null;
  sortMode?: PlaylistSortMode;
}

export interface CurationResult {
  tracks: TrackRecord[];
  removedByVariants: number;
  removedByDedup: number;
  removedByArtistCap: number;
}

const LIVE_PATTERN = /\b(live|in concert|mtv unplugged|live at|live from|live in)\b/i;
const ACOUSTIC_PATTERN = /\b(acoustic|unplugged|demo|stripped|instrumental)\b/i;
const REMIX_PATTERN = /\b(remix|club mix|dub mix|vip mix|extended mix|edit mix|rework|bootleg)\b/i;

const EDITION_STRIP_PATTERNS: RegExp[] = [
  /\s*[-–—]\s*(\d{4}\s+)?(remaster(ed)?|deluxe|expanded|anniversary|special|bonus|radio edit|single version|album version|explicit|clean|mono|stereo|live.*|acoustic.*|demo.*|from\s+["'].*["'].*).*$/i,
  /\s*\(([^)]*(remaster|deluxe|expanded|anniversary|special|bonus|radio edit|single|album|explicit|clean|feat\.?|ft\.?|with |live|acoustic|demo|version|edition|soundtrack)[^)]*)\)/gi,
  /\s*\[([^\]]*(remaster|deluxe|expanded|anniversary|special|bonus|feat\.?|ft\.?|live|acoustic|demo|edition)[^\]]*)\]/gi,
];

export function normalizeCanonicalTitle(title: string): string {
  let clean = (title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');

  for (const pat of EDITION_STRIP_PATTERNS) {
    clean = clean.replace(pat, '');
  }

  return clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeArtistSimple(artist: string): string {
  return (artist || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function canonicalTrackFingerprint(track: Pick<TrackRecord, 'name' | 'primary_artist'>): string {
  return `${normalizeCanonicalTitle(track.name)}::${normalizeArtistSimple(track.primary_artist)}`;
}

/**
 * Scores a track's "Officialness / Canonical Edition" priority:
 * Higher score = more canonical studio album edition (over Deluxe, Remaster, Compilation, Live).
 */
export function scoreTrackOfficialness(track: TrackRecord): number {
  let score = 100;
  const album = track.album_name || '';
  const name = track.name || '';

  if (/\b(greatest hits|best of|anthology|collection|essentials|compilation|now that's what|hits of|soundtrack|ost)\b/i.test(album)) {
    score -= 40;
  }
  if (/\b(deluxe|expanded|super deluxe|anniversary|collector|special edition|bonus track)\b/i.test(album)) {
    score -= 15;
  }
  if (/\b(remaster|remastered)\b/i.test(album) || /\b(remaster|remastered)\b/i.test(name)) {
    score -= 8;
  }
  if (LIVE_PATTERN.test(name) || LIVE_PATTERN.test(album)) {
    score -= 35;
  }
  if (ACOUSTIC_PATTERN.test(name)) {
    score -= 25;
  }
  if (REMIX_PATTERN.test(name)) {
    score -= 25;
  }

  // Slight tie-breaker toward higher popularity & earlier studio release
  score += Math.min(10, Math.floor((track.popularity || 0) / 10));
  return score;
}

export function isLiveTrack(track: TrackRecord): boolean {
  return LIVE_PATTERN.test(track.name) || /\blive\b/i.test(track.album_name);
}

export function isAcousticTrack(track: TrackRecord): boolean {
  return ACOUSTIC_PATTERN.test(track.name);
}

export function isRemixTrack(track: TrackRecord): boolean {
  return REMIX_PATTERN.test(track.name);
}

export function interleaveByArtist(tracks: TrackRecord[]): TrackRecord[] {
  const buckets = new Map<string, TrackRecord[]>();
  for (const t of tracks) {
    const key = normalizeArtistSimple(t.primary_artist) || t.id;
    const list = buckets.get(key) || [];
    list.push(t);
    buckets.set(key, list);
  }

  // Sort buckets by size descending so frequent artists spread evenly
  const queues = Array.from(buckets.values()).sort((a, b) => b.length - a.length);
  const result: TrackRecord[] = [];

  let remaining = tracks.length;
  while (remaining > 0) {
    let progressed = false;
    for (const q of queues) {
      const next = q.shift();
      if (next) {
        result.push(next);
        remaining -= 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  return result;
}

export function applyCurationFilters(
  inputTracks: TrackRecord[],
  filters?: PlaylistCurationFilters | null
): CurationResult {
  if (!filters) {
    return {
      tracks: inputTracks,
      removedByVariants: 0,
      removedByDedup: 0,
      removedByArtistCap: 0,
    };
  }

  let current = [...inputTracks];
  let removedByVariants = 0;
  let removedByDedup = 0;
  let removedByArtistCap = 0;

  // 1. Variant exclusions
  if (filters.excludeLive || filters.excludeAcoustic || filters.excludeRemix || filters.excludeSkits) {
    const before = current.length;
    current = current.filter((t) => {
      if (filters.excludeLive && isLiveTrack(t)) return false;
      if (filters.excludeAcoustic && isAcousticTrack(t)) return false;
      if (filters.excludeRemix && isRemixTrack(t)) return false;
      if (filters.excludeSkits && t.duration_ms > 0 && t.duration_ms < 90_000) return false;
      return true;
    });
    removedByVariants = before - current.length;
  }

  // 2. Canonical alternate-version deduplication ("Master of Puppets" fix)
  if (filters.dedupAlternateVersions) {
    const preferPlays = filters.dedupPreference === 'most_played';
    const bestByFp = new Map<string, TrackRecord>();
    const order: string[] = [];

    const isBetter = (candidate: TrackRecord, existing: TrackRecord): boolean => {
      if (preferPlays) {
        const cPlays = candidate.play_count || 0;
        const ePlays = existing.play_count || 0;
        if (cPlays !== ePlays) return cPlays > ePlays;
      }
      return scoreTrackOfficialness(candidate) > scoreTrackOfficialness(existing);
    };

    for (const t of current) {
      const fp = canonicalTrackFingerprint(t);
      const existing = bestByFp.get(fp);
      if (!existing) {
        bestByFp.set(fp, t);
        order.push(fp);
      } else if (isBetter(t, existing)) {
        bestByFp.set(fp, t);
      }
    }

    const deduped = order.map((fp) => bestByFp.get(fp)!);
    removedByDedup = current.length - deduped.length;
    current = deduped;
  }

  // 3. Sorting (applied before artist cap so cap keeps top-ranked tracks)
  const sortMode = filters.sortMode || 'added_desc';
  if (sortMode === 'added_desc') {
    current.sort((a, b) => b.added_at.localeCompare(a.added_at));
  } else if (sortMode === 'added_asc') {
    current.sort((a, b) => a.added_at.localeCompare(b.added_at));
  } else if (sortMode === 'year_desc') {
    current.sort((a, b) => (b.release_year || 0) - (a.release_year || 0));
  } else if (sortMode === 'year_asc') {
    current.sort((a, b) => (a.release_year || 9999) - (b.release_year || 9999));
  } else if (sortMode === 'popularity_desc') {
    current.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  } else if (sortMode === 'plays_desc') {
    current.sort((a, b) => (b.play_count || 0) - (a.play_count || 0));
  } else if (sortMode === 'plays_asc') {
    current.sort((a, b) => (a.play_count || 0) - (b.play_count || 0));
  }

  // 4. Max tracks per artist cap
  if (filters.maxTracksPerArtist && filters.maxTracksPerArtist > 0) {
    const cap = Math.floor(filters.maxTracksPerArtist);
    const counts = new Map<string, number>();
    const capped: TrackRecord[] = [];
    for (const t of current) {
      const key = normalizeArtistSimple(t.primary_artist) || t.id;
      const seen = counts.get(key) || 0;
      if (seen < cap) {
        counts.set(key, seen + 1);
        capped.push(t);
      } else {
        removedByArtistCap += 1;
      }
    }
    current = capped;
  }

  // 5. Artist interleaving (if requested, run after artist cap)
  if (sortMode === 'interleave_artists') {
    current = interleaveByArtist(current);
  }

  return {
    tracks: current,
    removedByVariants,
    removedByDedup,
    removedByArtistCap,
  };
}
