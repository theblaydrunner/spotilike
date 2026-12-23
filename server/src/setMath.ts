import type { ManagedPlaylistRecord, TrackRecord } from './db.js';
import { getPlaylistOverrides } from './db.js';
import {
  evaluatePlaylistWithCuration,
  type PlaylistRule,
} from './rules/engine.js';
import type { PlaylistCurationFilters } from './rules/filters.js';

export interface SetMathComparison {
  setALabel: string;
  setBLabel: string;
  countA: number;
  countB: number;
  overlapCount: number;
  overlapPctOfA: number;
  aMinusBCount: number;
  bMinusACount: number;
  unionCount: number;
  aMinusB: TrackRecord[];
  overlap: TrackRecord[];
  bMinusA: TrackRecord[];
  union: TrackRecord[];
}

export function resolveVirtualOrManagedSet(
  setKey: string,
  allTracks: TrackRecord[],
  managedPlaylists: ManagedPlaylistRecord[],
  now = new Date()
): { label: string; tracks: TrackRecord[] } {
  const nowMs = now.getTime();
  const dayMs = 1000 * 60 * 60 * 24;

  if (setKey === '__all_liked__') {
    return { label: 'All Liked Songs', tracks: allTracks };
  }
  if (setKey === '__played_14d__') {
    return {
      label: 'Played in Last 14 Days',
      tracks: allTracks.filter(
        (t) => t.last_played_at && (nowMs - new Date(t.last_played_at).getTime()) / dayMs <= 14
      ),
    };
  }
  if (setKey === '__played_30d__') {
    return {
      label: 'Played in Last 30 Days',
      tracks: allTracks.filter(
        (t) => t.last_played_at && (nowMs - new Date(t.last_played_at).getTime()) / dayMs <= 30
      ),
    };
  }
  if (setKey === '__unplayed__') {
    return {
      label: 'Never Played (0 plays)',
      tracks: allTracks.filter((t) => (t.play_count || 0) === 0),
    };
  }

  const pl = managedPlaylists.find((p) => p.id === setKey);
  if (!pl) {
    return { label: 'Unknown Set', tracks: [] };
  }

  const rule = JSON.parse(pl.rule_json) as PlaylistRule;
  const filters = JSON.parse(pl.filters_json || '{}') as PlaylistCurationFilters;
  const overrides = getPlaylistOverrides(pl.id).map((o) => ({
    trackId: o.track_id,
    action: o.action,
  }));
  const matched = evaluatePlaylistWithCuration(rule, allTracks, { filters, overrides, now }).tracks;
  return { label: pl.name, tracks: matched };
}

export function computeSetMath(
  labelA: string,
  tracksA: TrackRecord[],
  labelB: string,
  tracksB: TrackRecord[]
): SetMathComparison {
  const mapA = new Map(tracksA.map((t) => [t.id, t]));
  const mapB = new Map(tracksB.map((t) => [t.id, t]));

  const overlap: TrackRecord[] = [];
  const aMinusB: TrackRecord[] = [];
  const bMinusA: TrackRecord[] = [];

  for (const [id, t] of mapA.entries()) {
    if (mapB.has(id)) overlap.push(t);
    else aMinusB.push(t);
  }
  for (const [id, t] of mapB.entries()) {
    if (!mapA.has(id)) bMinusA.push(t);
  }

  const union = [...aMinusB, ...overlap, ...bMinusA];
  const overlapPctOfA = mapA.size > 0 ? Math.round((overlap.length / mapA.size) * 100) : 0;

  return {
    setALabel: labelA,
    setBLabel: labelB,
    countA: mapA.size,
    countB: mapB.size,
    overlapCount: overlap.length,
    overlapPctOfA,
    aMinusBCount: aMinusB.length,
    bMinusACount: bMinusA.length,
    unionCount: union.length,
    aMinusB,
    overlap,
    bMinusA,
    union,
  };
}

export function findOrphanTrackIds(
  allTracks: TrackRecord[],
  managedPlaylists: ManagedPlaylistRecord[]
): Set<string> {
  const covered = new Set<string>();
  const active = managedPlaylists.filter((p) => p.enabled === 1 && p.category !== 'everything');

  for (const pl of active) {
    const rule = JSON.parse(pl.rule_json) as PlaylistRule;
    const filters = JSON.parse(pl.filters_json || '{}') as PlaylistCurationFilters;
    const overrides = getPlaylistOverrides(pl.id).map((o) => ({
      trackId: o.track_id,
      action: o.action,
    }));
    const matched = evaluatePlaylistWithCuration(rule, allTracks, { filters, overrides }).tracks;
    for (const t of matched) covered.add(t.id);
  }

  const orphans = new Set<string>();
  for (const t of allTracks) {
    if (!covered.has(t.id)) orphans.add(t.id);
  }
  return orphans;
}
