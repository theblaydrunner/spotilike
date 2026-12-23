import { getSpotifyAuth, type TrackRecord } from './db.js';
import type { ComboRuleGroup } from './rules/engine.js';
import {
  canonicalTrackFingerprint,
  normalizeArtistSimple,
} from './rules/filters.js';
import {
  fetchSpotifyPlaylistTracksLite,
  searchPublicSpotifyPlaylists,
} from './spotify.js';
import { normalizeDeezerRank } from './suggestions/deezer.js';

export type DnaSource = 'deezer' | 'listenbrainz' | 'spotify';

export interface HarvestedTrackItem {
  title: string;
  artist: string;
  album: string;
  bpm: number | null;
  popularity: number;
  previewUrl: string | null;
  coverUrl: string | null;
  spotifyId?: string;
  spotifyUri?: string;
  source: DnaSource;
  playlistName: string;
}

export interface ScannedPublicPlaylist {
  id: string;
  source: DnaSource;
  name: string;
  creator: string;
  description: string;
  trackCount: number;
  imageUrl: string;
  externalUrl: string;
  overlapCount: number;
  overlapPct: number;
}

export interface DnaLibraryMatch {
  trackId: string;
  uri: string;
  name: string;
  primaryArtist: string;
  albumName: string;
  albumImageUrl: string;
  playCount: number;
  addedAt: string;
  externalUrl: string;
  matchKind: 'exact_track' | 'artist_dna';
  playlistHits: number;
  matchedPlaylists: string[];
}

export interface DnaNewDiscovery {
  fingerprint: string;
  title: string;
  artist: string;
  album: string;
  playlistHits: number;
  sources: DnaSource[];
  popularity: number;
  bpm: number | null;
  previewUrl: string | null;
  coverUrl: string | null;
  spotifyUri?: string;
  matchedPlaylists: string[];
}

export interface PlaylistDnaReport {
  query: string;
  scannedPlaylists: ScannedPublicPlaylist[];
  totalTracksAnalyzed: number;
  libraryMatches: DnaLibraryMatch[];
  newDiscoveries: DnaNewDiscovery[];
  dnaSummary: {
    avgBpm: number | null;
    topArtists: Array<{ name: string; hits: number; inLibrary: boolean }>;
    topGenres: string[];
    topMoods: string[];
    topDecades: string[];
    suggestedRuleGroups: ComboRuleGroup[];
  };
  rotationOffset: number;
  scannedAt: string;
}

// --- 1. Deezer Public & Editorial Playlist Harvester (Free, No Key) ---

async function harvestDeezerPlaylists(
  query: string,
  maxPlaylists: number,
  offset: number
): Promise<{
  playlists: Array<{
    id: string;
    name: string;
    creator: string;
    description: string;
    imageUrl: string;
    externalUrl: string;
    tracks: HarvestedTrackItem[];
  }>;
}> {
  try {
    const searchUrl = `https://api.deezer.com/search/playlist?q=${encodeURIComponent(
      query
    )}&limit=${maxPlaylists + 4}&index=${Math.max(0, offset)}`;
    const res = await fetch(searchUrl, { signal: AbortSignal.timeout(9000) });
    if (!res.ok) return { playlists: [] };
    const data = (await res.json()) as {
      data?: Array<{
        id: number;
        title: string;
        nb_tracks?: number;
        link?: string;
        picture_medium?: string;
        user?: { name?: string };
      }>;
    };

    const candidates = (data.data || [])
      .filter((p) => (p.nb_tracks || 0) >= 8)
      .slice(0, maxPlaylists);

    const playlists = await Promise.all(
      candidates.map(async (pl) => {
        try {
          const trRes = await fetch(
            `https://api.deezer.com/playlist/${pl.id}/tracks?limit=60`,
            { signal: AbortSignal.timeout(8000) }
          );
          if (!trRes.ok) return null;
          const trData = (await trRes.json()) as {
            data?: Array<{
              title?: string;
              rank?: number;
              bpm?: number;
              preview?: string;
              artist?: { name?: string };
              album?: { title?: string; cover_medium?: string };
            }>;
          };

          const tracks: HarvestedTrackItem[] = (trData.data || [])
            .filter((t) => t.title && t.artist?.name)
            .map((t) => ({
              title: t.title!,
              artist: t.artist!.name!,
              album: t.album?.title || '',
              bpm: t.bpm && t.bpm > 40 ? Math.round(t.bpm) : null,
              popularity: normalizeDeezerRank(t.rank || 0),
              previewUrl: t.preview || null,
              coverUrl: t.album?.cover_medium || null,
              source: 'deezer',
              playlistName: pl.title,
            }));

          return {
            id: `dz:${pl.id}`,
            name: pl.title,
            creator: pl.user?.name || 'Deezer',
            description: `${tracks.length} tracks curated on Deezer`,
            imageUrl: pl.picture_medium || '',
            externalUrl: pl.link || `https://www.deezer.com/playlist/${pl.id}`,
            tracks,
          };
        } catch {
          return null;
        }
      })
    );

    return {
      playlists: playlists.filter((p): p is NonNullable<typeof p> => Boolean(p && p.tracks.length > 0)),
    };
  } catch {
    return { playlists: [] };
  }
}

// --- 2. ListenBrainz Public JSPF Playlist Harvester (Free, No Key) ---

async function harvestListenBrainzPlaylists(
  query: string,
  maxPlaylists: number,
  offset: number
): Promise<{
  playlists: Array<{
    id: string;
    name: string;
    creator: string;
    description: string;
    imageUrl: string;
    externalUrl: string;
    tracks: HarvestedTrackItem[];
  }>;
}> {
  if (query.trim().length < 3) return { playlists: [] };
  try {
    const searchUrl = `https://api.listenbrainz.org/1/playlist/search?query=${encodeURIComponent(
      query
    )}&count=${maxPlaylists + 2}&offset=${Math.max(0, offset)}`;
    const res = await fetch(searchUrl, {
      headers: { 'User-Agent': 'Spotilike/1.9.0 (self-hosted)' },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return { playlists: [] };

    const data = (await res.json()) as {
      playlists?: Array<{
        playlist?: {
          identifier?: string;
          title?: string;
          creator?: string;
          annotation?: string;
        };
      }>;
    };

    const hits = (data.playlists || []).slice(0, maxPlaylists);
    const playlists = await Promise.all(
      hits.map(async (entry) => {
        const meta = entry.playlist;
        if (!meta?.identifier || !meta.title) return null;
        const mbid = meta.identifier.split('/').pop() || '';
        if (!mbid) return null;
        try {
          const detailRes = await fetch(
            `https://api.listenbrainz.org/1/playlist/${encodeURIComponent(mbid)}`,
            {
              headers: { 'User-Agent': 'Spotilike/1.9.0 (self-hosted)' },
              signal: AbortSignal.timeout(8000),
            }
          );
          if (!detailRes.ok) return null;
          const detail = (await detailRes.json()) as {
            playlist?: {
              title?: string;
              creator?: string;
              annotation?: string;
              track?: Array<{
                title?: string;
                creator?: string;
                album?: string;
              }>;
            };
          };

          const rawTracks = detail.playlist?.track || [];
          const tracks: HarvestedTrackItem[] = rawTracks
            .filter((t) => t.title && t.creator)
            .slice(0, 60)
            .map((t) => ({
              title: t.title!,
              artist: t.creator!,
              album: t.album || '',
              bpm: null,
              popularity: 55,
              previewUrl: null,
              coverUrl: null,
              source: 'listenbrainz',
              playlistName: meta.title!,
            }));

          return {
            id: `lb:${mbid}`,
            name: meta.title,
            creator: meta.creator || 'ListenBrainz Community',
            description: (meta.annotation || '')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 160),
            imageUrl: '',
            externalUrl: `https://listenbrainz.org/playlist/${mbid}`,
            tracks,
          };
        } catch {
          return null;
        }
      })
    );

    return {
      playlists: playlists.filter((p): p is NonNullable<typeof p> => Boolean(p && p.tracks.length > 0)),
    };
  } catch {
    return { playlists: [] };
  }
}

// --- 3. Spotify Public Playlist Harvester (Uses Connected User Token) ---

async function harvestSpotifyPublicPlaylists(
  query: string,
  maxPlaylists: number,
  offset: number
): Promise<{
  playlists: Array<{
    id: string;
    name: string;
    creator: string;
    description: string;
    imageUrl: string;
    externalUrl: string;
    tracks: HarvestedTrackItem[];
  }>;
}> {
  if (!getSpotifyAuth()) return { playlists: [] };
  try {
    const found = await searchPublicSpotifyPlaylists(query, maxPlaylists, offset);
    const playlists = await Promise.all(
      found.slice(0, maxPlaylists).map(async (pl) => {
        try {
          const items = await fetchSpotifyPlaylistTracksLite(pl.id, 60);
          if (items.length === 0) return null;
          const tracks: HarvestedTrackItem[] = items.map((t) => ({
            title: t.title,
            artist: t.artist,
            album: t.album,
            bpm: null,
            popularity: t.popularity,
            previewUrl: null,
            coverUrl: t.coverUrl,
            spotifyId: t.id,
            spotifyUri: t.uri,
            source: 'spotify',
            playlistName: pl.name,
          }));
          return {
            id: `sp:${pl.id}`,
            name: pl.name,
            creator: pl.ownerName || 'Spotify',
            description: pl.description.replace(/<[^>]+>/g, ' ').trim().slice(0, 160),
            imageUrl: pl.imageUrl,
            externalUrl: pl.externalUrl,
            tracks,
          };
        } catch {
          return null;
        }
      })
    );

    return {
      playlists: playlists.filter((p): p is NonNullable<typeof p> => Boolean(p && p.tracks.length > 0)),
    };
  } catch {
    return { playlists: [] };
  }
}

// --- 4. Pure Consensus & DNA Synthesizer (Unit-Testable!) ---

export function synthesizePlaylistDna(
  query: string,
  harvestedPlaylists: Array<{
    id: string;
    source: DnaSource;
    name: string;
    creator: string;
    description: string;
    imageUrl: string;
    externalUrl: string;
    tracks: HarvestedTrackItem[];
  }>,
  allLibraryTracks: TrackRecord[],
  rotationOffset = 0
): PlaylistDnaReport {
  // Index user's Liked Songs by canonical fingerprint & normalized artist
  const libraryByFp = new Map<string, TrackRecord>();
  const libraryByArtist = new Map<string, TrackRecord[]>();

  for (const t of allLibraryTracks) {
    const fp = canonicalTrackFingerprint(t);
    if (!libraryByFp.has(fp)) libraryByFp.set(fp, t);
    const aNorm = normalizeArtistSimple(t.primary_artist);
    const arr = libraryByArtist.get(aNorm) || [];
    arr.push(t);
    libraryByArtist.set(aNorm, arr);
  }

  let totalTracksAnalyzed = 0;
  const bpmValues: number[] = [];
  const artistHits = new Map<string, { displayName: string; playlists: Set<string> }>();
  const exactLibraryHits = new Map<string, { track: TrackRecord; playlists: Set<string> }>();
  const unownedAgg = new Map<
    string,
    {
      title: string;
      artist: string;
      album: string;
      playlists: Set<string>;
      sources: Set<DnaSource>;
      popularity: number;
      bpm: number | null;
      previewUrl: string | null;
      coverUrl: string | null;
      spotifyUri?: string;
    }
  >();

  const scannedPlaylists: ScannedPublicPlaylist[] = [];

  for (const pl of harvestedPlaylists) {
    totalTracksAnalyzed += pl.tracks.length;
    let overlapCount = 0;
    const seenInThisPlaylist = new Set<string>();

    for (const item of pl.tracks) {
      const fp = canonicalTrackFingerprint({ name: item.title, primary_artist: item.artist });
      if (seenInThisPlaylist.has(fp)) continue;
      seenInThisPlaylist.add(fp);

      if (item.bpm) bpmValues.push(item.bpm);

      const aNorm = normalizeArtistSimple(item.artist);
      if (aNorm) {
        const ae = artistHits.get(aNorm) || {
          displayName: item.artist,
          playlists: new Set<string>(),
        };
        ae.playlists.add(pl.id);
        artistHits.set(aNorm, ae);
      }

      const owned = libraryByFp.get(fp);
      if (owned) {
        overlapCount += 1;
        const hit = exactLibraryHits.get(owned.id) || {
          track: owned,
          playlists: new Set<string>(),
        };
        hit.playlists.add(pl.name);
        exactLibraryHits.set(owned.id, hit);
      } else {
        const u = unownedAgg.get(fp) || {
          title: item.title,
          artist: item.artist,
          album: item.album,
          playlists: new Set<string>(),
          sources: new Set<DnaSource>(),
          popularity: item.popularity,
          bpm: item.bpm,
          previewUrl: item.previewUrl,
          coverUrl: item.coverUrl,
          spotifyUri: item.spotifyUri,
        };
        u.playlists.add(pl.name);
        u.sources.add(item.source);
        if (item.popularity > u.popularity) u.popularity = item.popularity;
        if (!u.bpm && item.bpm) u.bpm = item.bpm;
        if (!u.previewUrl && item.previewUrl) u.previewUrl = item.previewUrl;
        if (!u.coverUrl && item.coverUrl) u.coverUrl = item.coverUrl;
        if (!u.spotifyUri && item.spotifyUri) u.spotifyUri = item.spotifyUri;
        unownedAgg.set(fp, u);
      }
    }

    scannedPlaylists.push({
      id: pl.id,
      source: pl.source,
      name: pl.name,
      creator: pl.creator,
      description: pl.description,
      trackCount: pl.tracks.length,
      imageUrl: pl.imageUrl,
      externalUrl: pl.externalUrl,
      overlapCount,
      overlapPct: pl.tracks.length > 0 ? Math.round((overlapCount / pl.tracks.length) * 100) : 0,
    });
  }

  // Build Library Matches: exact track matches first, then same-artist DNA matches from top recurring artists
  const libraryMatches: DnaLibraryMatch[] = [];
  const includedLibraryIds = new Set<string>();

  const sortedExact = Array.from(exactLibraryHits.values()).sort(
    (a, b) => b.playlists.size - a.playlists.size || b.track.popularity - a.track.popularity
  );
  for (const h of sortedExact) {
    includedLibraryIds.add(h.track.id);
    libraryMatches.push({
      trackId: h.track.id,
      uri: h.track.uri,
      name: h.track.name,
      primaryArtist: h.track.primary_artist,
      albumName: h.track.album_name,
      albumImageUrl: h.track.album_image_url,
      playCount: h.track.play_count || 0,
      addedAt: h.track.added_at,
      externalUrl: h.track.external_url || `https://open.spotify.com/track/${h.track.id}`,
      matchKind: 'exact_track',
      playlistHits: h.playlists.size,
      matchedPlaylists: Array.from(h.playlists).slice(0, 5),
    });
  }

  // Add artist-DNA matches from artists appearing across 2+ public playlists (or 1+ if few exact matches)
  const topRecurringArtists = Array.from(artistHits.entries())
    .sort((a, b) => b[1].playlists.size - a[1].playlists.size)
    .slice(0, 25);

  for (const [aNorm, info] of topRecurringArtists) {
    const ownedByArtist = libraryByArtist.get(aNorm) || [];
    for (const t of ownedByArtist.slice(0, 3)) {
      if (includedLibraryIds.has(t.id)) continue;
      includedLibraryIds.add(t.id);
      libraryMatches.push({
        trackId: t.id,
        uri: t.uri,
        name: t.name,
        primaryArtist: t.primary_artist,
        albumName: t.album_name,
        albumImageUrl: t.album_image_url,
        playCount: t.play_count || 0,
        addedAt: t.added_at,
        externalUrl: t.external_url || `https://open.spotify.com/track/${t.id}`,
        matchKind: 'artist_dna',
        playlistHits: info.playlists.size,
        matchedPlaylists: [`Artist DNA (${info.playlists.size} playlists)`],
      });
    }
  }

  // Build New Crowd Favorites (unowned tracks ranked by consensus hits + cross-source bonus + popularity)
  const newDiscoveries: DnaNewDiscovery[] = Array.from(unownedAgg.entries())
    .map(([fp, u]) => ({
      fingerprint: fp,
      title: u.title,
      artist: u.artist,
      album: u.album,
      playlistHits: u.playlists.size,
      sources: Array.from(u.sources),
      popularity: u.popularity,
      bpm: u.bpm,
      previewUrl: u.previewUrl,
      coverUrl: u.coverUrl,
      spotifyUri: u.spotifyUri,
      matchedPlaylists: Array.from(u.playlists).slice(0, 5),
    }))
    .sort(
      (a, b) =>
        b.playlistHits - a.playlistHits ||
        b.sources.length - a.sources.length ||
        b.popularity - a.popularity
    )
    .slice(0, 80);

  // Extract learned DNA (genres, moods, decades from matched library tracks + top artists)
  const genreCounts = new Map<string, number>();
  const moodCounts = new Map<string, number>();
  const decadeCounts = new Map<string, number>();

  for (const m of libraryMatches.slice(0, 60)) {
    const rec = libraryByFp.get(
      canonicalTrackFingerprint({ name: m.name, primary_artist: m.primaryArtist })
    );
    if (!rec) continue;
    if (rec.decade) decadeCounts.set(rec.decade, (decadeCounts.get(rec.decade) || 0) + 1);
    for (const g of JSON.parse(rec.genres_json || '[]') as string[]) {
      genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
    }
    for (const md of JSON.parse(rec.moods_json || '[]') as string[]) {
      moodCounts.set(md, (moodCounts.get(md) || 0) + 1);
    }
  }

  const topKeys = (m: Map<string, number>, n: number) =>
    Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k]) => k);

  const topGenres = topKeys(genreCounts, 4);
  const topMoods = topKeys(moodCounts, 3);
  const topDecades = topKeys(decadeCounts, 3);

  const topArtists = topRecurringArtists.slice(0, 12).map(([aNorm, info]) => ({
    name: info.displayName,
    hits: info.playlists.size,
    inLibrary: libraryByArtist.has(aNorm),
  }));

  // Build ready-to-save live Spotilike rule from learned DNA
  const suggestedRuleGroups: ComboRuleGroup[] = [];
  for (const a of topArtists.filter((x) => x.inLibrary).slice(0, 6)) {
    suggestedRuleGroups.push({ conditions: [{ field: 'artist', value: a.name }] });
  }
  for (const g of topGenres.slice(0, 3)) {
    suggestedRuleGroups.push({ conditions: [{ field: 'genre', value: g }] });
  }
  if (suggestedRuleGroups.length === 0 && topMoods.length > 0) {
    suggestedRuleGroups.push({ conditions: [{ field: 'mood', value: topMoods[0] }] });
  }

  const avgBpm =
    bpmValues.length > 0
      ? Math.round(bpmValues.reduce((s, v) => s + v, 0) / bpmValues.length)
      : null;

  scannedPlaylists.sort((a, b) => b.overlapCount - a.overlapCount || b.trackCount - a.trackCount);

  return {
    query,
    scannedPlaylists,
    totalTracksAnalyzed,
    libraryMatches: libraryMatches.slice(0, 120),
    newDiscoveries,
    dnaSummary: {
      avgBpm,
      topArtists,
      topGenres,
      topMoods,
      topDecades,
      suggestedRuleGroups,
    },
    rotationOffset,
    scannedAt: new Date().toISOString(),
  };
}

export async function runPublicPlaylistDnaScan(
  query: string,
  allLibraryTracks: TrackRecord[],
  options?: {
    sources?: { deezer?: boolean; listenbrainz?: boolean; spotify?: boolean };
    depth?: 'quick' | 'deep';
    rotationOffset?: number;
  }
): Promise<PlaylistDnaReport> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    throw new Error('Enter a vibe, time, place, or theme to scan public playlists.');
  }

  const useDeezer = options?.sources?.deezer !== false;
  const useListenBrainz = options?.sources?.listenbrainz !== false;
  const useSpotify = options?.sources?.spotify !== false;
  const deep = options?.depth === 'deep';
  const offset = Math.max(0, options?.rotationOffset || 0);

  const [dzRes, lbRes, spRes] = await Promise.all([
    useDeezer
      ? harvestDeezerPlaylists(cleanQuery, deep ? 10 : 6, offset)
      : Promise.resolve({ playlists: [] }),
    useListenBrainz
      ? harvestListenBrainzPlaylists(cleanQuery, deep ? 6 : 4, offset)
      : Promise.resolve({ playlists: [] }),
    useSpotify
      ? harvestSpotifyPublicPlaylists(cleanQuery, deep ? 6 : 4, offset)
      : Promise.resolve({ playlists: [] }),
  ]);

  const combined = [
    ...dzRes.playlists.map((p) => ({ ...p, source: 'deezer' as const })),
    ...lbRes.playlists.map((p) => ({ ...p, source: 'listenbrainz' as const })),
    ...spRes.playlists.map((p) => ({ ...p, source: 'spotify' as const })),
  ];

  return synthesizePlaylistDna(cleanQuery, combined, allLibraryTracks, offset);
}
