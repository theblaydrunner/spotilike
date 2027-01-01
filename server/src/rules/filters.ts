import type { TrackRecord } from '../db.js';
import {
  applyMmrRerank,
  sequenceHarmonicFlow,
  sequenceIsoArc,
  type CurationStrategy,
} from '../enrichment/sonicDna.js';

export type PlaylistSortMode =
  | 'best_fit'
  | 'added_desc'
  | 'added_asc'
  | 'year_desc'
  | 'year_asc'
  | 'popularity_desc'
  | 'plays_desc'
  | 'plays_asc'
  | 'interleave_artists'
  | 'smart_shuffle'
  | 'energy_ramp'
  | 'energy_bell';

export interface PlaylistCurationFilters {
  dedupAlternateVersions?: boolean;
  dedupPreference?: 'officialness' | 'most_played';
  excludeLive?: boolean;
  excludeAcoustic?: boolean;
  excludeRemix?: boolean;
  excludeSkits?: boolean;
  maxTracksPerArtist?: number | null;
  minPopularity?: number | null;
  maxTracks?: number | null;
  sortMode?: PlaylistSortMode;
  curationStrategy?: CurationStrategy;
  // Smart Discovery Auto-Infusion settings (v1.9.1)
  autoInfuseEnabled?: boolean;
  autoInfuseCount?: number; // how many fresh unowned songs to infuse per trigger (default 10)
  autoInfuseMinNewLikes?: number; // only trigger after N new liked songs added (default 50)
  autoInfuseLastLibraryCount?: number;
  autoInfuseQuery?: string; // optional custom DNA query override (defaults to playlist name)
  autoInfuseSource?: 'both' | 'ai' | 'dna';
  // Public Playlist DNA Consensus Blending (v2.9.0)
  dnaConsensusMode?: 'off' | 'boost' | 'amalgamate';
  dnaConsensusQuery?: string;
  dnaConsensusTrackIds?: string[];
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

export function estimateTrackEnergy(track: TrackRecord): number {
  let score = 50;
  let signals = 0;

  const moods: string[] = (() => {
    try {
      return JSON.parse(track.moods_json || '[]');
    } catch {
      return [];
    }
  })();
  const genres: string[] = (() => {
    try {
      return JSON.parse(track.genres_json || '[]');
    } catch {
      return [];
    }
  })();

  const moodEnergy: Record<string, number> = {
    chill: 22,
    moody: 38,
    beats: 58,
    upbeat: 72,
    party: 84,
    'high energy': 95,
  };

  for (const m of moods) {
    const val = moodEnergy[m.toLowerCase()];
    if (val !== undefined) {
      score += val;
      signals += 1;
    }
  }

  const genreEnergy: Record<string, number> = {
    ambient: 15,
    classical: 20,
    acoustic: 25,
    folk: 32,
    jazz: 38,
    blues: 42,
    rnb: 48,
    soul: 50,
    indie: 55,
    pop: 65,
    funk: 72,
    disco: 76,
    'hip hop': 74,
    rap: 78,
    trap: 80,
    house: 82,
    techno: 86,
    trance: 84,
    rock: 78,
    grunge: 80,
    punk: 90,
    metal: 94,
    'drum and bass': 94,
    industrial: 90,
  };

  for (const g of genres) {
    const val = genreEnergy[g.toLowerCase()];
    if (val !== undefined) {
      score += val;
      signals += 1;
    }
  }

  const base = signals > 0 ? Math.round((score - 50) / signals) : 50;
  // Mild tie-breaker from popularity so unenriched tracks still have smooth gradients
  return Math.max(5, Math.min(100, base + Math.round(((track.popularity || 50) - 50) * 0.1)));
}

/**
 * Anti-Fatigue "True Smart Shuffle":
 * Weights tracks AGAINST recently played timestamps + interleaves artists + spreads eras.
 */
export function smartAntiFatigueShuffle(tracks: TrackRecord[], now = new Date()): TrackRecord[] {
  const nowMs = now.getTime();
  const scored = tracks.map((t) => {
    let freshnessBoost = 1.0;
    if (t.last_played_at) {
      const daysSince = (nowMs - new Date(t.last_played_at).getTime()) / (1000 * 60 * 60 * 24);
      if (daysSince < 3) freshnessBoost = 0.12;
      else if (daysSince < 14) freshnessBoost = 0.35;
      else if (daysSince < 45) freshnessBoost = 0.7;
      else freshnessBoost = 1.15;
    } else {
      freshnessBoost = 1.25; // Never-played tracks get priority
    }
    const weight = freshnessBoost * (0.65 + Math.random() * 0.7);
    return { track: t, weight };
  });

  scored.sort((a, b) => b.weight - a.weight);
  return interleaveByArtist(scored.map((s) => s.track));
}

/**
 * Sequences tracks along an Energy Curve:
 * - 'ramp': Warm-Up -> Peak (ascending energy)
 * - 'bell': Warm-Up -> Peak (~60%) -> Cool-Down (smooth arc)
 */
export function sequenceEnergyCurve(
  tracks: TrackRecord[],
  shape: 'ramp' | 'bell'
): TrackRecord[] {
  if (tracks.length <= 2) return tracks;

  const ascending = [...tracks].sort((a, b) => estimateTrackEnergy(a) - estimateTrackEnergy(b));
  if (shape === 'ramp') {
    return ascending;
  }

  // Bell curve: build up to peak around 60% of the playlist, then glide down
  const up: TrackRecord[] = [];
  const down: TrackRecord[] = [];
  for (let i = 0; i < ascending.length; i++) {
    // 3 out of 5 go to ramp-up side, 2 out of 5 to cool-down side
    if (i % 5 === 1 || i % 5 === 3) {
      down.unshift(ascending[i]);
    } else {
      up.push(ascending[i]);
    }
  }
  return [...up, ...down];
}

export function applyCurationFilters(
  inputTracks: TrackRecord[],
  filters?: PlaylistCurationFilters | null,
  relevanceScores?: Map<string, number>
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

  // 3. Sorting (applied before artist cap & maxTracks so strict caps keep the strongest fits!)
  const sortMode = filters.sortMode || (filters.maxTracks ? 'best_fit' : 'added_desc');
  const fitScore = (t: TrackRecord): number => {
    const ruleHits = relevanceScores?.get(t.id) || 1;
    const isAiTagged = (t.enrichment_sources_json || '').includes('ai:') ? 12 : 0;
    return (
      ruleHits * 40 +
      isAiTagged +
      Math.min(40, (t.play_count || 0) * 6) +
      scoreTrackOfficialness(t) * 0.35 +
      (t.popularity || 0) * 0.2
    );
  };

  if (sortMode === 'best_fit') {
    current.sort((a, b) => fitScore(b) - fitScore(a) || b.added_at.localeCompare(a.added_at));
  } else if (sortMode === 'added_desc') {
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
  } else if (filters.maxTracks && filters.maxTracks > 0) {
    // Even with flow sort modes (interleave/smart_shuffle/energy), pre-rank by best fit BEFORE capping to maxTracks!
    current.sort((a, b) => fitScore(b) - fitScore(a));
  }

  // 3b. Optional mainstream / popularity floor (only enforced if tracks actually carry Spotify popularity scores)
  if (filters.minPopularity && filters.minPopularity > 0) {
    const hasPopData = current.some((t) => (t.popularity || 0) > 0);
    if (hasPopData) {
      const floor = Math.floor(filters.minPopularity);
      current = current.filter((t) => (t.popularity || 0) >= floor);
    }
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

  // 5. Optional total playlist size cap — apply MMR diversity re-ranking when hybrid or mmr_diverse strategy is active
  const strategy = filters.curationStrategy || 'tags_strict';
  if (
    (strategy === 'hybrid' || strategy === 'mmr_diverse') &&
    current.length > 3
  ) {
    const targetLimit =
      filters.maxTracks && filters.maxTracks > 0 ? Math.floor(filters.maxTracks) : current.length;
    current = applyMmrRerank(
      current,
      fitScore,
      targetLimit,
      strategy === 'mmr_diverse' ? 0.62 : 0.74
    );
  } else if (filters.maxTracks && filters.maxTracks > 0 && current.length > filters.maxTracks) {
    current = current.slice(0, Math.floor(filters.maxTracks));
  }

  // 6. Flow sequencing (run after artist cap & size cap)
  if (strategy === 'harmonic_dj' || strategy === 'hybrid') {
    current = sequenceHarmonicFlow(current);
  } else if (strategy === 'iso_arc') {
    current = sequenceIsoArc(current);
  } else if (sortMode === 'interleave_artists') {
    current = interleaveByArtist(current);
  } else if (sortMode === 'smart_shuffle') {
    current = smartAntiFatigueShuffle(current);
  } else if (sortMode === 'energy_ramp') {
    current = sequenceEnergyCurve(current, 'ramp');
  } else if (sortMode === 'energy_bell') {
    current = sequenceEnergyCurve(current, 'bell');
  }

  return {
    tracks: current,
    removedByVariants,
    removedByDedup,
    removedByArtistCap,
  };
}
