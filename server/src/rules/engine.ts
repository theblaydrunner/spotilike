import type { TrackRecord } from '../db.js';

export type PlaylistCategory =
  | 'mood'
  | 'genre'
  | 'decade'
  | 'nationality'
  | 'liked_at'
  | 'latest'
  | 'randomized'
  | 'everything'
  | 'partition';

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
  cadence?: 'daily' | 'weekly';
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
  const flip: Record<'Spring' | 'Summer' | 'Autumn' | 'Winter', 'Spring' | 'Summer' | 'Autumn' | 'Winter'> = {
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

export function evaluatePlaylistRule(
  rule: PlaylistRule,
  allTracks: TrackRecord[],
  now = new Date()
): TrackRecord[] {
  // Ensure consistent newest-liked-first ordering as baseline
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
        return sorted.filter((t) => {
          const d = new Date(t.added_at);
          return d.getUTCFullYear() === targetYear;
        });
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
      // Partitions slice chronologically oldest-first so Partition 1 stays stable as you like more songs
      const chronological = [...sorted].reverse();
      const start = (idx - 1) * size;
      return chronological.slice(start, start + size);
    }

    default:
      return [];
  }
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
  return rule.category === 'latest' || rule.category === 'randomized';
}
