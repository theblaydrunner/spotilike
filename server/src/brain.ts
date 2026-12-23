import type { TrackRecord } from './db.js';
import type { PlaylistRule } from './rules/engine.js';

export type BrainNodeKind = 'genre' | 'mood' | 'decade' | 'artist';
export type BrainFocus = 'all' | 'genre' | 'mood' | 'decade';

export interface BrainSampleTrack {
  id: string;
  name: string;
  artist: string;
  albumName: string;
  albumImageUrl: string;
  playCount: number;
  externalUrl: string;
}

export interface BrainNode {
  id: string;
  kind: BrainNodeKind;
  label: string;
  trackCount: number;
  playCount: number;
  radius: number;
  color: string;
  imageUrl?: string;
  primaryTag?: string;
  tags: string[];
  sampleTracks: BrainSampleTrack[];
}

export interface BrainEdge {
  source: string;
  target: string;
  weight: number;
  kind: 'hub' | 'similarity';
}

export interface SonicBrainGraph {
  nodes: BrainNode[];
  edges: BrainEdge[];
  stats: {
    totalTracksAnalyzed: number;
    artistNodes: number;
    hubNodes: number;
    edgeCount: number;
  };
}

const NODE_COLORS: Record<BrainNodeKind, string> = {
  genre: '#10b981', // emerald
  mood: '#a855f7', // violet
  decade: '#f59e0b', // amber
  artist: '#38bdf8', // sky
};

function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function buildSonicBrainGraph(
  tracks: TrackRecord[],
  options?: {
    maxArtists?: number;
    maxHubsPerKind?: number;
    focus?: BrainFocus;
  }
): SonicBrainGraph {
  const maxArtists = Math.min(160, Math.max(20, options?.maxArtists ?? 75));
  const maxHubsPerKind = Math.min(20, Math.max(4, options?.maxHubsPerKind ?? 10));
  const focus: BrainFocus = options?.focus || 'all';

  // Aggregate artists
  const artistMap = new Map<
    string,
    {
      name: string;
      tracks: TrackRecord[];
      playCount: number;
      genres: Map<string, number>;
      moods: Map<string, number>;
      decades: Map<string, number>;
      imageUrl: string;
    }
  >();

  // Global hub counts
  const genreCounts = new Map<string, { tracks: TrackRecord[]; plays: number }>();
  const moodCounts = new Map<string, { tracks: TrackRecord[]; plays: number }>();
  const decadeCounts = new Map<string, { tracks: TrackRecord[]; plays: number }>();

  for (const t of tracks) {
    const artist = (t.primary_artist || 'Unknown Artist').trim();
    let aEntry = artistMap.get(artist);
    if (!aEntry) {
      aEntry = {
        name: artist,
        tracks: [],
        playCount: 0,
        genres: new Map(),
        moods: new Map(),
        decades: new Map(),
        imageUrl: t.album_image_url || '',
      };
      artistMap.set(artist, aEntry);
    }
    aEntry.tracks.push(t);
    aEntry.playCount += t.play_count || 0;
    if (!aEntry.imageUrl && t.album_image_url) aEntry.imageUrl = t.album_image_url;

    const genres = parseJsonArray(t.genres_json);
    for (const g of genres) {
      aEntry.genres.set(g, (aEntry.genres.get(g) || 0) + 1);
      const gc = genreCounts.get(g) || { tracks: [], plays: 0 };
      gc.tracks.push(t);
      gc.plays += t.play_count || 0;
      genreCounts.set(g, gc);
    }

    const moods = parseJsonArray(t.moods_json);
    for (const m of moods) {
      aEntry.moods.set(m, (aEntry.moods.get(m) || 0) + 1);
      const mc = moodCounts.get(m) || { tracks: [], plays: 0 };
      mc.tracks.push(t);
      mc.plays += t.play_count || 0;
      moodCounts.set(m, mc);
    }

    if (t.decade) {
      aEntry.decades.set(t.decade, (aEntry.decades.get(t.decade) || 0) + 1);
      const dc = decadeCounts.get(t.decade) || { tracks: [], plays: 0 };
      dc.tracks.push(t);
      dc.plays += t.play_count || 0;
      decadeCounts.set(t.decade, dc);
    }
  }

  const nodes: BrainNode[] = [];
  const edges: BrainEdge[] = [];
  const hubIds = new Set<string>();

  const toSampleTracks = (list: TrackRecord[]): BrainSampleTrack[] =>
    [...list]
      .sort((a, b) => (b.play_count || 0) - (a.play_count || 0) || b.popularity - a.popularity)
      .slice(0, 8)
      .map((t) => ({
        id: t.id,
        name: t.name,
        artist: t.primary_artist,
        albumName: t.album_name,
        albumImageUrl: t.album_image_url,
        playCount: t.play_count || 0,
        externalUrl: t.external_url || `https://open.spotify.com/track/${t.id}`,
      }));

  const addHubs = (
    kind: 'genre' | 'mood' | 'decade',
    sourceMap: Map<string, { tracks: TrackRecord[]; plays: number }>,
    limit: number
  ) => {
    const top = Array.from(sourceMap.entries())
      .sort((a, b) => b[1].tracks.length - a[1].tracks.length)
      .slice(0, limit);

    for (const [label, info] of top) {
      const id = `${kind}:${label}`;
      hubIds.add(id);
      nodes.push({
        id,
        kind,
        label,
        trackCount: info.tracks.length,
        playCount: info.plays,
        radius: Math.min(34, Math.max(15, 11 + Math.sqrt(info.tracks.length) * 1.35)),
        color: NODE_COLORS[kind],
        tags: [kind],
        sampleTracks: toSampleTracks(info.tracks),
      });
    }
  };

  if (focus === 'all' || focus === 'genre') {
    addHubs('genre', genreCounts, focus === 'genre' ? maxHubsPerKind + 6 : maxHubsPerKind);
  }
  if (focus === 'all' || focus === 'mood') {
    addHubs('mood', moodCounts, focus === 'mood' ? maxHubsPerKind + 4 : Math.max(6, maxHubsPerKind - 2));
  }
  if (focus === 'all' || focus === 'decade') {
    addHubs('decade', decadeCounts, 8);
  }

  // Pick top artists by track count + play activity
  const topArtists = Array.from(artistMap.values())
    .sort((a, b) => b.tracks.length - a.tracks.length || b.playCount - a.playCount)
    .slice(0, maxArtists);

  const artistHubSets = new Map<string, Set<string>>();

  for (const a of topArtists) {
    const id = `artist:${a.name}`;
    const topGenres = Array.from(a.genres.entries())
      .sort((x, y) => y[1] - x[1])
      .slice(0, 2);
    const topMoods = Array.from(a.moods.entries())
      .sort((x, y) => y[1] - x[1])
      .slice(0, 2);
    const topDecades = Array.from(a.decades.entries())
      .sort((x, y) => y[1] - x[1])
      .slice(0, 1);

    const connectedHubs = new Set<string>();

    for (const [g, count] of topGenres) {
      const hid = `genre:${g}`;
      if (hubIds.has(hid)) {
        connectedHubs.add(hid);
        edges.push({ source: id, target: hid, weight: count, kind: 'hub' });
      }
    }
    for (const [m, count] of topMoods) {
      const hid = `mood:${m}`;
      if (hubIds.has(hid)) {
        connectedHubs.add(hid);
        edges.push({ source: id, target: hid, weight: count, kind: 'hub' });
      }
    }
    for (const [d, count] of topDecades) {
      const hid = `decade:${d}`;
      if (hubIds.has(hid)) {
        connectedHubs.add(hid);
        edges.push({ source: id, target: hid, weight: count, kind: 'hub' });
      }
    }

    artistHubSets.set(id, connectedHubs);

    const primaryTag = topGenres[0]?.[0] || topMoods[0]?.[0] || topDecades[0]?.[0] || undefined;
    const tagList = [
      ...topGenres.map(([g]) => g),
      ...topMoods.map(([m]) => m),
      ...topDecades.map(([d]) => d),
    ];

    nodes.push({
      id,
      kind: 'artist',
      label: a.name,
      trackCount: a.tracks.length,
      playCount: a.playCount,
      radius: Math.min(22, Math.max(7, 6 + Math.sqrt(a.tracks.length) * 1.9)),
      color: NODE_COLORS.artist,
      imageUrl: a.imageUrl || undefined,
      primaryTag,
      tags: tagList,
      sampleTracks: toSampleTracks(a.tracks),
    });
  }

  // Add sparse Artist <-> Artist similarity edges (max 2 strongest peers per artist)
  const artistIds = topArtists.map((a) => `artist:${a.name}`);
  const addedPeerPairs = new Set<string>();
  for (let i = 0; i < artistIds.length; i++) {
    const idA = artistIds[i];
    const hubsA = artistHubSets.get(idA);
    if (!hubsA || hubsA.size === 0) continue;

    const candidates: Array<{ idB: string; shared: number }> = [];
    for (let j = i + 1; j < artistIds.length; j++) {
      const idB = artistIds[j];
      const hubsB = artistHubSets.get(idB);
      if (!hubsB || hubsB.size === 0) continue;
      let shared = 0;
      for (const h of hubsA) {
        if (hubsB.has(h)) shared += 1;
      }
      if (shared >= 2) {
        candidates.push({ idB, shared });
      }
    }

    candidates.sort((x, y) => y.shared - x.shared);
    for (const c of candidates.slice(0, 2)) {
      const pairKey = idA < c.idB ? `${idA}|${c.idB}` : `${c.idB}|${idA}`;
      if (!addedPeerPairs.has(pairKey)) {
        addedPeerPairs.add(pairKey);
        edges.push({
          source: idA,
          target: c.idB,
          weight: c.shared,
          kind: 'similarity',
        });
      }
    }
  }

  return {
    nodes,
    edges,
    stats: {
      totalTracksAnalyzed: tracks.length,
      artistNodes: topArtists.length,
      hubNodes: hubIds.size,
      edgeCount: edges.length,
    },
  };
}

export function buildPlaylistRuleFromBrainNode(
  kind: BrainNodeKind,
  label: string
): { name: string; description: string; rule: PlaylistRule } {
  if (kind === 'genre') {
    return {
      name: `Brain Cluster: ${label}`,
      description: `Live Sonic Brain cluster for genre "${label}".`,
      rule: { category: 'genre', value: label },
    };
  }
  if (kind === 'mood') {
    return {
      name: `Brain Cluster: ${label}`,
      description: `Live Sonic Brain cluster for mood "${label}".`,
      rule: { category: 'mood', value: label },
    };
  }
  if (kind === 'decade') {
    return {
      name: `Brain Cluster: ${label}`,
      description: `Live Sonic Brain cluster for ${label}.`,
      rule: { category: 'decade', value: label },
    };
  }
  return {
    name: `Artist Spotlight: ${label}`,
    description: `All your Liked Songs by ${label}, spawned from Sonic Brain.`,
    rule: {
      category: 'combination',
      groups: [{ conditions: [{ field: 'artist', value: label }] }],
    },
  };
}
