import type { TrackRecord } from '../db.js';
import { getTrackSonicDna } from '../enrichment/sonicDna.js';
import {
  applyCurationFilters,
  estimateTrackEnergy,
  smartAntiFatigueShuffle,
  type CurationResult,
  type PlaylistCurationFilters,
} from './filters.js';

export type PlaylistCategory =
  | 'mood'
  | 'genre'
  | 'decade'
  | 'nationality'
  | 'liked_at'
  | 'latest'
  | 'randomized'
  | 'everything'
  | 'partition'
  | 'combination'
  | 'exile_return'
  | 'unplayed_vault'
  | 'dayparting';

export type ComboConditionField =
  | 'genre'
  | 'mood'
  | 'decade'
  | 'nationality'
  | 'artist'
  | 'liked_year'
  | 'vibe'
  | 'min_plays'
  | 'max_plays'
  | 'title_regex'
  | 'min_duration_sec'
  | 'max_duration_sec'
  | 'min_popularity'
  | 'max_popularity'
  | 'min_valence'
  | 'max_valence'
  | 'min_arousal'
  | 'max_arousal';

export interface ComboCondition {
  field: ComboConditionField;
  value: string;
  negate?: boolean;
}

export interface ComboRuleGroup {
  conditions: ComboCondition[];
}

export interface PlaylistRule {
  category: PlaylistCategory;
  // For mood, genre, decade, nationality
  value?: string;
  // For liked_at
  granularity?: 'month' | 'rolling_month' | 'season_north' | 'season_south' | 'year';
  year?: number;
  month?: number; // 1-12
  season?: 'Spring' | 'Summer' | 'Autumn' | 'Winter';
  // For latest, randomized, partition
  count?: number;
  size?: number;
  partitionIndex?: number; // 1-based
  cadence?: 'daily' | 'weekly' | 'dayparting';
  // For exile_return & unplayed_vault
  likedMinDaysAgo?: number;
  unplayedDays?: number;
  // For dayparting
  timezoneOffsetHours?: number;
  // For combination (OR of AND-groups)
  groups?: ComboRuleGroup[];
}

export type DaypartSlot = 'morning' | 'midday' | 'afternoon' | 'night';

export function getActiveDaypartSlot(now = new Date(), timezoneOffsetHours?: number): DaypartSlot {
  const hour =
    timezoneOffsetHours !== undefined && Number.isFinite(timezoneOffsetHours)
      ? (((now.getUTCHours() + timezoneOffsetHours) % 24) + 24) % 24
      : now.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'midday';
  if (hour >= 17 && hour < 22) return 'afternoon';
  return 'night';
}

export interface TrackOverrideEntry {
  trackId: string;
  action: 'pin' | 'exclude';
}

export const SPOTIFY_PLAYLIST_MAX_TRACKS = 10_000;

export function getSeasonForMonth(
  month1To12: number,
  hemisphere: 'north' | 'south'
): 'Spring' | 'Summer' | 'Autumn' | 'Winter' {
  const north: Record<number, 'Spring' | 'Summer' | 'Autumn' | 'Winter'> = {
    12: 'Winter',
    1: 'Winter',
    2: 'Winter',
    3: 'Spring',
    4: 'Spring',
    5: 'Spring',
    6: 'Summer',
    7: 'Summer',
    8: 'Summer',
    9: 'Autumn',
    10: 'Autumn',
    11: 'Autumn',
  };
  const flip: Record<
    'Spring' | 'Summer' | 'Autumn' | 'Winter',
    'Spring' | 'Summer' | 'Autumn' | 'Winter'
  > = {
    Spring: 'Autumn',
    Summer: 'Winter',
    Autumn: 'Spring',
    Winter: 'Summer',
  };
  const base = north[month1To12] || 'Winter';
  return hemisphere === 'north' ? base : flip[base];
}

function parseList(json: string): string[] {
  try {
    const arr = JSON.parse(json || '[]');
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

function shuffleTracks(tracks: TrackRecord[]): TrackRecord[] {
  const copy = [...tracks];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function trackMatchesCondition(track: TrackRecord, cond: ComboCondition): boolean {
  const val = (cond.value || '').trim().toLowerCase();
  if (!val) return true;

  let matched = false;
  switch (cond.field) {
    case 'genre': {
      const genres = parseList(track.genres_json).map((g) => g.toLowerCase());
      const subgenres = parseList(track.subgenres_json).map((s) => s.toLowerCase());
      matched =
        genres.includes(val) ||
        subgenres.includes(val) ||
        subgenres.some((s) => s.includes(val));
      break;
    }
    case 'mood': {
      const moods = parseList(track.moods_json).map((m) => m.toLowerCase());
      const vibes = parseList(track.vibes_json).map((v) => v.toLowerCase());
      matched = moods.includes(val) || vibes.includes(val) || vibes.some((v) => v.includes(val));
      break;
    }
    case 'vibe': {
      const vibes = parseList(track.vibes_json).map((v) => v.toLowerCase());
      const subgenres = parseList(track.subgenres_json).map((s) => s.toLowerCase());
      const moods = parseList(track.moods_json).map((m) => m.toLowerCase());
      matched =
        vibes.some((v) => v.includes(val)) ||
        subgenres.some((s) => s.includes(val)) ||
        moods.some((m) => m.includes(val));
      break;
    }
    case 'decade': {
      matched = (track.decade || '').toLowerCase() === val;
      break;
    }
    case 'nationality': {
      matched = (track.nationality || '').toLowerCase() === val;
      break;
    }
    case 'artist': {
      matched = track.primary_artist.toLowerCase().includes(val);
      break;
    }
    case 'liked_year': {
      const yr = Number(val);
      matched = Number.isFinite(yr) && new Date(track.added_at).getUTCFullYear() === yr;
      break;
    }
    case 'min_plays': {
      const minP = Number(val);
      matched = Number.isFinite(minP) && (track.play_count || 0) >= minP;
      break;
    }
    case 'max_plays': {
      const maxP = Number(val);
      matched = Number.isFinite(maxP) && (track.play_count || 0) <= maxP;
      break;
    }
    case 'title_regex': {
      try {
        const re = new RegExp(cond.value, 'i');
        matched = re.test(track.name || '');
      } catch {
        matched = (track.name || '').toLowerCase().includes(val);
      }
      break;
    }
    case 'min_duration_sec': {
      const sec = Number(val);
      matched = Number.isFinite(sec) && (track.duration_ms || 0) >= sec * 1000;
      break;
    }
    case 'max_duration_sec': {
      const sec = Number(val);
      matched = Number.isFinite(sec) && (track.duration_ms || 0) > 0 && (track.duration_ms || 0) <= sec * 1000;
      break;
    }
    case 'min_popularity': {
      const pop = Number(val);
      matched = Number.isFinite(pop) && (track.popularity || 0) >= pop;
      break;
    }
    case 'max_popularity': {
      const pop = Number(val);
      matched = Number.isFinite(pop) && (track.popularity || 0) <= pop;
      break;
    }
    case 'min_valence': {
      const v = Number(val);
      matched = Number.isFinite(v) && getTrackSonicDna(track).valence >= v;
      break;
    }
    case 'max_valence': {
      const v = Number(val);
      matched = Number.isFinite(v) && getTrackSonicDna(track).valence <= v;
      break;
    }
    case 'min_arousal': {
      const a = Number(val);
      matched = Number.isFinite(a) && getTrackSonicDna(track).arousal >= a;
      break;
    }
    case 'max_arousal': {
      const a = Number(val);
      matched = Number.isFinite(a) && getTrackSonicDna(track).arousal <= a;
      break;
    }
  }

  return cond.negate ? !matched : matched;
}

export function evaluatePlaylistRule(
  rule: PlaylistRule,
  allTracks: TrackRecord[],
  now = new Date()
): TrackRecord[] {
  const sorted = [...allTracks].sort((a, b) => b.added_at.localeCompare(a.added_at));

  switch (rule.category) {
    case 'mood': {
      const target = (rule.value || '').trim().toLowerCase();
      if (!target) return [];
      return sorted.filter((t) => {
        const moods = parseList(t.moods_json).map((m) => m.toLowerCase());
        const vibes = parseList(t.vibes_json).map((v) => v.toLowerCase());
        return moods.includes(target) || vibes.includes(target);
      });
    }

    case 'genre': {
      const target = (rule.value || '').trim().toLowerCase();
      if (!target) return [];
      return sorted.filter((t) => {
        const genres = parseList(t.genres_json).map((g) => g.toLowerCase());
        const subgenres = parseList(t.subgenres_json).map((s) => s.toLowerCase());
        return genres.includes(target) || subgenres.includes(target);
      });
    }

    case 'decade': {
      const target = (rule.value || '').trim().toLowerCase();
      if (!target) return [];
      return sorted.filter((t) => (t.decade || '').toLowerCase() === target);
    }

    case 'nationality': {
      const target = (rule.value || '').trim().toLowerCase();
      if (!target) return [];
      return sorted.filter((t) => (t.nationality || '').toLowerCase() === target);
    }

    case 'liked_at': {
      const gran = rule.granularity || 'month';
      const targetYear = rule.year ?? now.getUTCFullYear();
      const targetMonth = rule.month ?? now.getUTCMonth() + 1;

      if (gran === 'year') {
        return sorted.filter((t) => new Date(t.added_at).getUTCFullYear() === targetYear);
      }

      if (gran === 'month' || gran === 'rolling_month') {
        const yr = gran === 'rolling_month' ? now.getUTCFullYear() : targetYear;
        const mo = gran === 'rolling_month' ? now.getUTCMonth() + 1 : targetMonth;
        return sorted.filter((t) => {
          const d = new Date(t.added_at);
          return d.getUTCFullYear() === yr && d.getUTCMonth() + 1 === mo;
        });
      }

      if (gran === 'season_north' || gran === 'season_south') {
        const hemi = gran === 'season_north' ? 'north' : 'south';
        const targetSeason = rule.season || getSeasonForMonth(now.getUTCMonth() + 1, hemi);
        return sorted.filter((t) => {
          const d = new Date(t.added_at);
          const s = getSeasonForMonth(d.getUTCMonth() + 1, hemi);
          return d.getUTCFullYear() === targetYear && s === targetSeason;
        });
      }

      return [];
    }

    case 'latest': {
      const count = Math.max(1, Math.min(5000, rule.count || 100));
      return sorted.slice(0, count);
    }

    case 'randomized': {
      const count = Math.max(1, Math.min(1000, rule.count || 50));
      return shuffleTracks(sorted).slice(0, count);
    }

    case 'everything': {
      return sorted;
    }

    case 'partition': {
      const size = Math.max(10, Math.min(5000, rule.size || 100));
      const idx = Math.max(1, rule.partitionIndex || 1);
      const chronological = [...sorted].reverse();
      const start = (idx - 1) * size;
      return chronological.slice(start, start + size);
    }

    case 'combination': {
      const groups = (rule.groups || []).filter((g) => g.conditions && g.conditions.length > 0);
      if (groups.length === 0) return [];
      return sorted.filter((track) =>
        groups.some((group) =>
          group.conditions.every((cond) => trackMatchesCondition(track, cond))
        )
      );
    }

    case 'exile_return': {
      const likedMinDays = Math.max(1, rule.likedMinDaysAgo ?? 180);
      const unplayedDays = Math.max(1, rule.unplayedDays ?? 90);
      const count = Math.max(5, Math.min(200, rule.count ?? 40));
      const nowMs = now.getTime();
      const dayMs = 1000 * 60 * 60 * 24;

      const eligible = sorted.filter((t) => {
        const addedAgeDays = (nowMs - new Date(t.added_at).getTime()) / dayMs;
        if (addedAgeDays < likedMinDays) return false;
        if (!t.last_played_at) return true;
        const lastPlayAgeDays = (nowMs - new Date(t.last_played_at).getTime()) / dayMs;
        return lastPlayAgeDays >= unplayedDays;
      });
      return smartAntiFatigueShuffle(eligible, now).slice(0, count);
    }

    case 'unplayed_vault': {
      const likedMinDays = Math.max(0, rule.likedMinDaysAgo ?? 30);
      const count = Math.max(5, Math.min(200, rule.count ?? 30));
      const nowMs = now.getTime();
      const dayMs = 1000 * 60 * 60 * 24;

      const eligible = sorted.filter((t) => {
        if ((t.play_count || 0) > 0) return false;
        const addedAgeDays = (nowMs - new Date(t.added_at).getTime()) / dayMs;
        return addedAgeDays >= likedMinDays;
      });
      return smartAntiFatigueShuffle(eligible, now).slice(0, count);
    }

    case 'dayparting': {
      const count = Math.max(10, Math.min(150, rule.count ?? 40));
      const slot = getActiveDaypartSlot(now, rule.timezoneOffsetHours);
      const slotPrefs: Record<DaypartSlot, { moods: string[]; genres: string[]; minE: number; maxE: number }> = {
        morning: {
          moods: ['chill', 'upbeat'],
          genres: ['acoustic', 'folk', 'indie', 'pop', 'soul'],
          minE: 25,
          maxE: 75,
        },
        midday: {
          moods: ['beats', 'upbeat', 'chill'],
          genres: ['indie', 'electronic', 'jazz', 'rock', 'hip hop', 'funk'],
          minE: 40,
          maxE: 80,
        },
        afternoon: {
          moods: ['high energy', 'party', 'beats'],
          genres: ['metal', 'rock', 'hip hop', 'rap', 'drum and bass', 'punk', 'house', 'trap'],
          minE: 65,
          maxE: 100,
        },
        night: {
          moods: ['moody', 'chill'],
          genres: ['ambient', 'rnb', 'soul', 'electronic', 'indie', 'jazz'],
          minE: 0,
          maxE: 58,
        },
      };

      const pref = slotPrefs[slot];
      const matches = sorted.filter((t) => {
        const moods = parseList(t.moods_json).map((m) => m.toLowerCase());
        const genres = parseList(t.genres_json).map((g) => g.toLowerCase());
        const energy = estimateTrackEnergy(t);
        const tagHit =
          moods.some((m) => pref.moods.includes(m)) ||
          genres.some((g) => pref.genres.includes(g));
        return tagHit || (energy >= pref.minE && energy <= pref.maxE);
      });

      const pool = matches.length >= 10 ? matches : sorted;
      return smartAntiFatigueShuffle(pool, now).slice(0, count);
    }

    default:
      return [];
  }
}

function computeRuleRelevanceScores(
  rule: PlaylistRule,
  tracks: TrackRecord[]
): Map<string, number> {
  const scores = new Map<string, number>();
  if (rule.category !== 'combination' || !rule.groups || rule.groups.length === 0) {
    return scores;
  }
  const activeGroups = rule.groups.filter((g) => g.conditions && g.conditions.length > 0);
  for (const t of tracks) {
    let groupHits = 0;
    for (const g of activeGroups) {
      if (g.conditions.every((c) => trackMatchesCondition(t, c))) {
        groupHits += 1;
      }
    }
    scores.set(t.id, Math.max(1, groupHits));
  }
  return scores;
}

export function evaluatePlaylistWithCuration(
  rule: PlaylistRule,
  allTracks: TrackRecord[],
  options?: {
    filters?: PlaylistCurationFilters | null;
    overrides?: TrackOverrideEntry[];
    now?: Date;
  }
): CurationResult {
  let baseMatched = evaluatePlaylistRule(rule, allTracks, options?.now);
  const relevanceScores = computeRuleRelevanceScores(rule, baseMatched);

  // Public Playlist DNA Consensus Blending (v2.9.0 + v2.9.1 Sonic Sanity Gate)
  const dnaMode = options?.filters?.dnaConsensusMode;
  const dnaIds = options?.filters?.dnaConsensusTrackIds;
  if (dnaMode && dnaMode !== 'off' && Array.isArray(dnaIds) && dnaIds.length > 0) {
    const dnaSet = new Set(dnaIds);
    if (dnaMode === 'amalgamate') {
      const present = new Set(baseMatched.map((t) => t.id));
      // Build a sonic/genre profile of baseMatched so off-vibe Top-50 leaks (e.g. Eminem in Morning Coffee) are blocked
      const baseGenres = new Set<string>();
      const baseMoods = new Set<string>();
      let sumArousal = 0;
      for (const bt of baseMatched) {
        for (const g of parseList(bt.genres_json)) baseGenres.add(g.toLowerCase());
        for (const m of parseList(bt.moods_json)) baseMoods.add(m.toLowerCase());
        sumArousal += getTrackSonicDna(bt).arousal;
      }
      const avgArousal = baseMatched.length > 0 ? sumArousal / baseMatched.length : 0.5;
      const enforceGate = baseMatched.length >= 10;

      const extras = allTracks.filter((t) => {
        if (!dnaSet.has(t.id) || present.has(t.id)) return false;
        if (!enforceGate) return true;
        const tGenres = parseList(t.genres_json).map((g) => g.toLowerCase());
        const tMoods = parseList(t.moods_json).map((m) => m.toLowerCase());
        const genreOverlap = tGenres.some((g) => baseGenres.has(g));
        const moodOverlap = tMoods.some((m) => baseMoods.has(m));
        const arousalDiff = Math.abs(getTrackSonicDna(t).arousal - avgArousal);
        return (genreOverlap && arousalDiff <= 0.35) || (moodOverlap && arousalDiff <= 0.25);
      });
      if (extras.length > 0) {
        baseMatched = [...baseMatched, ...extras];
      }
    }
    for (const t of baseMatched) {
      if (dnaSet.has(t.id)) {
        relevanceScores.set(t.id, (relevanceScores.get(t.id) ?? 1) + 3);
      }
    }
  }

  const curated = applyCurationFilters(baseMatched, options?.filters, relevanceScores);

  if (!options?.overrides || options.overrides.length === 0) {
    return curated;
  }

  const excludedIds = new Set(
    options.overrides.filter((o) => o.action === 'exclude').map((o) => o.trackId)
  );
  const pinnedIds = options.overrides
    .filter((o) => o.action === 'pin')
    .map((o) => o.trackId);

  let tracks = curated.tracks.filter((t) => !excludedIds.has(t.id));
  const presentIds = new Set(tracks.map((t) => t.id));

  if (pinnedIds.length > 0) {
    const trackById = new Map(allTracks.map((t) => [t.id, t]));
    const pinnedTracks: TrackRecord[] = [];
    for (const id of pinnedIds) {
      if (!presentIds.has(id) && !excludedIds.has(id)) {
        const found = trackById.get(id);
        if (found) {
          pinnedTracks.push(found);
          presentIds.add(id);
        }
      }
    }
    tracks = [...pinnedTracks, ...tracks];
  }

  return {
    ...curated,
    tracks,
  };
}

export function chunkTracksForOverflow(
  tracks: TrackRecord[],
  maxPerPlaylist = SPOTIFY_PLAYLIST_MAX_TRACKS
): TrackRecord[][] {
  if (tracks.length === 0) return [[]];
  const chunks: TrackRecord[][] = [];
  for (let i = 0; i < tracks.length; i += maxPerPlaylist) {
    chunks.push(tracks.slice(i, i + maxPerPlaylist));
  }
  return chunks;
}

export function overflowPlaylistName(baseName: string, chunkIndex: number): string {
  return chunkIndex === 0 ? baseName : `${baseName} ${chunkIndex + 1}`;
}

export function isReplaceModeRule(rule: PlaylistRule): boolean {
  return (
    rule.category === 'latest' ||
    rule.category === 'randomized' ||
    rule.category === 'exile_return' ||
    rule.category === 'unplayed_vault' ||
    rule.category === 'dayparting'
  );
}
