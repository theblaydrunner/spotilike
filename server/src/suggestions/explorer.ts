import { getAllTracks, getSetting, getSpotifyAuth, listManagedPlaylists, type TrackRecord } from '../db.js';
import { callAiPrompt } from '../enrichment/llm.js';
import { getEnrichmentSettings } from '../enrichment/pipeline.js';
import { getTrackSonicDna } from '../enrichment/sonicDna.js';
import { formatSpotifyPlaylistTitle } from '../rules/syncPlaylists.js';
import {
  canonicalTrackFingerprint,
  normalizeArtistSimple,
  normalizeCanonicalTitle,
} from '../rules/filters.js';
import { addTracksToSpotifyPlaylist, createSpotifyPlaylist } from '../spotify.js';
import { resolveTrackToSpotify } from './resolver.js';

export type ExploreKind = 'artist' | 'album' | 'track' | 'mood';

export interface ExploreSimilarArtist {
  id: string;
  name: string;
  imageUrl: string | null;
  similarity: number; // 0..100
  inLibraryCount: number;
  sharedGenres: string[];
  justification: string;
  topTrack?: {
    title: string;
    previewUrl: string | null;
  };
}

export interface ExploreSimilarAlbum {
  id: string;
  title: string;
  artist: string;
  year: number | null;
  coverUrl: string | null;
  similarity: number; // 0..100
  relationKind: 'same_artist' | 'cross_artist';
  inLibraryCount: number;
  justification: string;
}

export interface ExploreSimilarTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string | null;
  previewUrl: string | null;
  bpm: number | null;
  inLibrary: boolean;
  similarity: number;
  justification: string;
}

export interface ExploreWebNode {
  id: string;
  kind: ExploreKind;
  label: string;
  sublabel: string;
  imageUrl: string | null;
  similarity: number;
  inLibraryCount: number;
  justification: string;
  previewUrl?: string | null;
  isCenter?: boolean;
  relationKind?: 'same_artist' | 'cross_artist';
}

export interface ExploreWebEdge {
  source: string;
  target: string;
  kind: 'similar_artist' | 'same_artist_album' | 'cross_artist_album' | 'artist_album' | 'similar_track';
  weight: number;
}

export interface ArtistCatalogTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number | null;
  coverUrl: string | null;
  previewUrl: string | null;
  bpm: number | null;
  rank: number;
  inLibrary: boolean;
  reason: string;
}

export interface ExploreResult {
  center: {
    kind: ExploreKind;
    title: string;
    subtitle: string;
    imageUrl: string | null;
    year: number | null;
    genres: string[];
    inLibraryCount: number;
    previewUrl: string | null;
  };
  artistCatalog?: {
    likedTracks: ArtistCatalogTrack[];
    recommendedForYou: ArtistCatalogTrack[];
    mostPopular: ArtistCatalogTrack[];
    hiddenGems: ArtistCatalogTrack[];
  };
  similarArtists: ExploreSimilarArtist[];
  similarAlbums: ExploreSimilarAlbum[];
  similarTracks: ExploreSimilarTrack[];
  graph: {
    nodes: ExploreWebNode[];
    edges: ExploreWebEdge[];
  };
  aiEnhanced: boolean;
}

export interface DiscoverHomeFeed {
  recommendedTracks: Array<{
    id: string;
    title: string;
    artist: string;
    album: string;
    coverUrl: string | null;
    previewUrl: string | null;
    bpm: number | null;
    reason: string;
    seedArtist: string;
  }>;
  recommendedAlbums: Array<{
    id: string;
    title: string;
    artist: string;
    year: number | null;
    coverUrl: string | null;
    reason: string;
    contextLabel: string;
  }>;
  featuredArtists: Array<{
    name: string;
    likedCount: number;
    imageUrl: string | null;
    topGenre: string | null;
  }>;
  generatedAt: string;
}

async function deezerJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Spotilike/2.11 (+https://github.com/theblaydrunner/spotilike)' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface DzArtist {
  id: number;
  name: string;
  picture_medium?: string;
  picture_big?: string;
  nb_fan?: number;
}

interface DzAlbum {
  id: number;
  title: string;
  cover_medium?: string;
  cover_big?: string;
  release_date?: string;
  record_type?: string;
  fans?: number;
  artist?: { id: number; name: string; picture_medium?: string };
}

interface DzTrack {
  id: number;
  title: string;
  preview?: string;
  bpm?: number;
  rank?: number;
  artist?: { id: number; name: string; picture_medium?: string };
  album?: { id: number; title: string; cover_medium?: string };
}

function parseYear(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const m = String(dateStr).match(/^(\d{4})/);
  return m ? Number(m[1]) : null;
}

function parseJsonList(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

function isStudioAlbum(a: DzAlbum): boolean {
  const t = (a.title || '').toLowerCase();
  if (a.record_type && a.record_type !== 'album') return false;
  if (/\b(live|greatest hits|best of|anthology|collection|compilation|karaoke|tribute|instrumental|remix|acoustic sessions|unplugged|commentary|demo)\b/i.test(t)) {
    return false;
  }
  return true;
}

const EDITION_PENALTY_RE =
  /\b(deluxe|remaster|remastered|expanded|anniversary|special edition|bonus|super deluxe|complete edition|collector|legacy edition|platinum edition|tour edition|reissue)\b/i;

function canonicalAlbumKey(title: string, artist: string): string {
  return `${normalizeCanonicalTitle(title)}::${normalizeArtistSimple(artist)}`;
}

/**
 * Deduplicates multiple editions of the same album (e.g. "21" vs "21 (Deluxe Edition)" vs "21 - Remastered")
 * and always keeps the cleanest original studio edition.
 */
function dedupCanonicalStudioAlbums(albums: DzAlbum[], artistName: string): DzAlbum[] {
  const groups = new Map<string, DzAlbum[]>();
  for (const a of albums) {
    if (!isStudioAlbum(a)) continue;
    const key = canonicalAlbumKey(a.title, artistName);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(a);
  }
  const winners: DzAlbum[] = [];
  for (const list of groups.values()) {
    list.sort((a, b) => {
      const penA = EDITION_PENALTY_RE.test(a.title) ? 1 : 0;
      const penB = EDITION_PENALTY_RE.test(b.title) ? 1 : 0;
      if (penA !== penB) return penA - penB;
      if (a.title.length !== b.title.length) return a.title.length - b.title.length;
      return (b.fans || 0) - (a.fans || 0);
    });
    const best = list[0];
    // Strip trailing "(Deluxe Edition)" / "- Remastered" cleanly if only a remaster existed on Deezer
    const cleanTitle = best.title
      .replace(/\s*[-–—]\s*(\d{4}\s+)?(remaster(ed)?|deluxe|expanded|anniversary|special|bonus).*$/i, '')
      .replace(/\s*[\(\[]([^)\]]*(deluxe|remaster|expanded|anniversary|special edition|bonus|explicit|clean)[^)\]]*)[\)\]]/gi, '')
      .trim();
    winners.push({ ...best, title: cleanTitle || best.title });
  }
  return winners;
}

function buildLibraryIndexes(allTracks: TrackRecord[]) {
  const artistCount = new Map<string, number>();
  const artistGenres = new Map<string, Set<string>>();
  const albumCount = new Map<string, number>();
  const ownedFps = new Set<string>();

  for (const t of allTracks) {
    const ak = normalizeArtistSimple(t.primary_artist);
    artistCount.set(ak, (artistCount.get(ak) || 0) + 1);
    if (!artistGenres.has(ak)) artistGenres.set(ak, new Set());
    for (const g of parseJsonList(t.genres_json)) {
      artistGenres.get(ak)!.add(g);
    }
    const albKey = `${(t.album_name || '').toLowerCase().trim()}::${ak}`;
    albumCount.set(albKey, (albumCount.get(albKey) || 0) + 1);
    ownedFps.add(canonicalTrackFingerprint(t));
  }

  return { artistCount, artistGenres, albumCount, ownedFps };
}

export async function runSimilarityExplore(options: {
  kind: ExploreKind;
  query: string;
  artist?: string;
  useAi?: boolean;
}): Promise<ExploreResult> {
  const kind = options.kind;
  const query = options.query.trim();
  const artistHint = (options.artist || '').trim();
  if (!query) throw new Error('Please enter an artist, album, song, or mood to explore.');

  const allTracks = getAllTracks();
  const lib = buildLibraryIndexes(allTracks);

  let centerArtist: DzArtist | null = null;
  let centerTitle = query;
  let centerSubtitle = '';
  let centerImage: string | null = null;
  let centerYear: number | null = null;
  let centerPreview: string | null = null;
  let centerGenres: string[] = [];
  let centerInLib = 0;

  const similarArtists: ExploreSimilarArtist[] = [];
  const similarAlbums: ExploreSimilarAlbum[] = [];
  const similarTracks: ExploreSimilarTrack[] = [];
  let artistCatalog: ExploreResult['artistCatalog'];

  const seenArtistKeys = new Set<string>();
  const seenAlbumKeys = new Set<string>();
  const seenTrackFps = new Set<string>();

  // --- 1. RESOLVE CENTER ENTITY ---
  if (kind === 'artist') {
    const res = await deezerJson<{ data?: DzArtist[] }>(
      `https://api.deezer.com/search/artist?q=${encodeURIComponent(query)}&limit=5`
    );
    centerArtist = res?.data?.[0] || null;
    if (centerArtist) {
      centerTitle = centerArtist.name;
      centerImage = centerArtist.picture_big || centerArtist.picture_medium || null;
    }
    const ak = normalizeArtistSimple(centerTitle);
    centerInLib = lib.artistCount.get(ak) || 0;
    centerGenres = Array.from(lib.artistGenres.get(ak) || []).slice(0, 4);
    centerSubtitle =
      centerInLib > 0
        ? `Artist · ${centerInLib} song${centerInLib === 1 ? '' : 's'} in your Likes`
        : 'Artist · Sonic Similarity Web';
    seenArtistKeys.add(ak);
  } else if (kind === 'album') {
    const searchQ = artistHint ? `${query} ${artistHint}` : query;
    const res = await deezerJson<{ data?: DzAlbum[] }>(
      `https://api.deezer.com/search/album?q=${encodeURIComponent(searchQ)}&limit=6`
    );
    const alb = res?.data?.[0] || null;
    if (alb) {
      centerTitle = alb.title;
      centerImage = alb.cover_big || alb.cover_medium || null;
      centerYear = parseYear(alb.release_date);
      if (alb.artist) {
        centerArtist = {
          id: alb.artist.id,
          name: alb.artist.name,
          picture_medium: alb.artist.picture_medium,
        };
      }
      // Pull album tracks for preview & track list
      const albTracks = await deezerJson<{ data?: DzTrack[] }>(
        `https://api.deezer.com/album/${alb.id}/tracks?limit=15`
      );
      if (albTracks?.data?.length) {
        centerPreview = albTracks.data.find((t) => t.preview)?.preview || null;
      }
    } else if (artistHint) {
      const aRes = await deezerJson<{ data?: DzArtist[] }>(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(artistHint)}&limit=3`
      );
      centerArtist = aRes?.data?.[0] || null;
    }
    const ak = normalizeArtistSimple(centerArtist?.name || artistHint);
    centerGenres = Array.from(lib.artistGenres.get(ak) || []).slice(0, 4);
    centerInLib = lib.albumCount.get(`${centerTitle.toLowerCase().trim()}::${ak}`) || 0;
    centerSubtitle = `${centerArtist?.name || artistHint || 'Album'}${centerYear ? ` · ${centerYear}` : ''}`;
    seenAlbumKeys.add(canonicalAlbumKey(centerTitle, centerArtist?.name || artistHint));
  } else if (kind === 'track') {
    const searchQ = artistHint ? `${query} ${artistHint}` : query;
    const res = await deezerJson<{ data?: DzTrack[] }>(
      `https://api.deezer.com/search/track?q=${encodeURIComponent(searchQ)}&limit=5`
    );
    const tr = res?.data?.[0] || null;
    if (tr) {
      centerTitle = tr.title;
      centerImage = tr.album?.cover_medium || tr.artist?.picture_medium || null;
      centerPreview = tr.preview || null;
      if (tr.artist) {
        centerArtist = {
          id: tr.artist.id,
          name: tr.artist.name,
          picture_medium: tr.artist.picture_medium,
        };
      }
      centerSubtitle = `${tr.artist?.name || artistHint}${tr.album?.title ? ` · ${tr.album.title}` : ''}`;
    } else {
      centerSubtitle = artistHint || 'Track';
    }
    const ak = normalizeArtistSimple(centerArtist?.name || artistHint);
    centerGenres = Array.from(lib.artistGenres.get(ak) || []).slice(0, 4);
    const fp = canonicalTrackFingerprint({
      name: centerTitle,
      primary_artist: centerArtist?.name || artistHint,
    });
    centerInLib = lib.ownedFps.has(fp) ? 1 : 0;
    seenTrackFps.add(fp);
  } else {
    // kind === 'mood'
    const qLower = query.toLowerCase();
    const moodTracks = allTracks.filter((t) => {
      const moods = parseJsonList(t.moods_json).map((m) => m.toLowerCase());
      const genres = parseJsonList(t.genres_json).map((g) => g.toLowerCase());
      const vibes = parseJsonList(t.vibes_json).map((v) => v.toLowerCase());
      return (
        moods.some((m) => m.includes(qLower)) ||
        genres.some((g) => g.includes(qLower)) ||
        vibes.some((v) => v.includes(qLower))
      );
    });
    centerInLib = moodTracks.length;
    centerSubtitle = `Mood / Vibe · ${moodTracks.length} matching tracks in your Likes`;

    // Find top representative artists for this mood in user's library
    const topArtMap = new Map<string, { name: string; count: number; img: string | null }>();
    for (const t of moodTracks) {
      const ak = normalizeArtistSimple(t.primary_artist);
      const cur = topArtMap.get(ak) || {
        name: t.primary_artist,
        count: 0,
        img: t.album_image_url || null,
      };
      cur.count += 1;
      topArtMap.set(ak, cur);
    }
    const topMoodArtists = Array.from(topArtMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    if (topMoodArtists[0]) {
      centerImage = topMoodArtists[0].img;
      const aRes = await deezerJson<{ data?: DzArtist[] }>(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(topMoodArtists[0].name)}&limit=2`
      );
      centerArtist = aRes?.data?.[0] || null;
    }

    // Seed similarArtists directly with top mood artists from library
    for (let i = 0; i < topMoodArtists.length; i++) {
      const a = topMoodArtists[i];
      const ak = normalizeArtistSimple(a.name);
      seenArtistKeys.add(ak);
      const sharedG = Array.from(lib.artistGenres.get(ak) || []).slice(0, 3);
      similarArtists.push({
        id: `lib-art-${ak}`,
        name: a.name,
        imageUrl: a.img,
        similarity: Math.max(72, 95 - i * 4),
        inLibraryCount: a.count,
        sharedGenres: sharedG,
        justification: `Anchor artist for "${query}" in your library (${a.count} Liked Songs${sharedG.length ? ` · ${sharedG.join(', ')}` : ''})`,
      });
    }
  }

  // --- 2. EXPAND SIMILAR ARTISTS + SAME-ARTIST & CROSS-ARTIST ALBUMS + SIMILAR TRACKS ---
  if (centerArtist) {
    const [relatedRes, ownAlbumsRes, ownTopRes] = await Promise.all([
      deezerJson<{ data?: DzArtist[] }>(
        `https://api.deezer.com/artist/${centerArtist.id}/related?limit=12`
      ),
      deezerJson<{ data?: DzAlbum[] }>(
        `https://api.deezer.com/artist/${centerArtist.id}/albums?limit=18`
      ),
      deezerJson<{ data?: DzTrack[] }>(
        `https://api.deezer.com/artist/${centerArtist.id}/top?limit=35`
      ),
    ]);

    // Build Artist Deep-Dive Catalog (Liked vs Matches Your Vibe vs Most Popular vs Hidden Gems)
    if (kind === 'artist') {
      const akCenter = normalizeArtistSimple(centerArtist.name);
      const userLikedByArtist = allTracks.filter(
        (t) => normalizeArtistSimple(t.primary_artist) === akCenter
      );
      const likedAvgBpm =
        userLikedByArtist.length > 0
          ? userLikedByArtist.reduce((acc, t) => acc + getTrackSonicDna(t).bpm, 0) /
            userLikedByArtist.length
          : 0;
      const likedTrackNames = userLikedByArtist.slice(0, 3).map((t) => t.name);

      const likedCatalog: ArtistCatalogTrack[] = userLikedByArtist.slice(0, 15).map((t) => ({
        id: t.id,
        title: t.name,
        artist: t.primary_artist,
        album: t.album_name,
        year: t.release_year,
        coverUrl: t.album_image_url || centerImage,
        previewUrl: null,
        bpm: t.bpm ? Math.round(t.bpm) : null,
        rank: t.popularity || 50,
        inLibrary: true,
        reason: 'In your Liked Songs',
      }));

      const unownedCatalog: ArtistCatalogTrack[] = [];
      const seenCatFp = new Set<string>();
      for (const dt of ownTopRes?.data || []) {
        const fp = canonicalTrackFingerprint({
          name: dt.title,
          primary_artist: dt.artist?.name || centerArtist.name,
        });
        if (seenCatFp.has(fp) || lib.ownedFps.has(fp)) continue;
        seenCatFp.add(fp);
        const bpm = dt.bpm && dt.bpm > 40 ? Math.round(dt.bpm) : null;
        const bpmDiff = bpm && likedAvgBpm > 0 ? Math.abs(bpm - likedAvgBpm) : 25;
        const vibeHint =
          likedTrackNames.length > 0
            ? bpm && bpmDiff <= 18
              ? `Matches your "${likedTrackNames[0]}" tempo (~${bpm} BPM)`
              : `Recommended next to "${likedTrackNames[0]}"`
            : `Essential ${centerArtist.name} cut`;
        unownedCatalog.push({
          id: `cat-${dt.id}`,
          title: dt.title,
          artist: dt.artist?.name || centerArtist.name,
          album: dt.album?.title || '',
          year: null,
          coverUrl: dt.album?.cover_medium || centerImage,
          previewUrl: dt.preview || null,
          bpm,
          rank: dt.rank || 0,
          inLibrary: false,
          reason: vibeHint,
        });
      }

      const mostPopular = [...unownedCatalog]
        .sort((a, b) => b.rank - a.rank)
        .slice(0, 14)
        .map((t, idx) => ({
          ...t,
          reason: `#${idx + 1} most popular unowned ${centerArtist!.name} track`,
        }));

      const hiddenGems = [...unownedCatalog]
        .sort((a, b) => a.rank - b.rank)
        .slice(0, 14)
        .map((t) => ({
          ...t,
          reason: `Deep cut / lesser-known ${centerArtist!.name} gem`,
        }));

      const recommendedForYou = [...unownedCatalog]
        .sort((a, b) => {
          const da = a.bpm && likedAvgBpm > 0 ? Math.abs(a.bpm - likedAvgBpm) : 30;
          const db = b.bpm && likedAvgBpm > 0 ? Math.abs(b.bpm - likedAvgBpm) : 30;
          return da - db || b.rank - a.rank;
        })
        .slice(0, 14);

      artistCatalog = {
        likedTracks: likedCatalog,
        recommendedForYou,
        mostPopular,
        hiddenGems,
      };
    }

    // Own top tracks (great for artist/album playlists & previews)
    if (ownTopRes?.data) {
      if (!centerPreview) {
        centerPreview = ownTopRes.data.find((t) => t.preview)?.preview || null;
      }
      for (let i = 0; i < Math.min(5, ownTopRes.data.length); i++) {
        const t = ownTopRes.data[i];
        const fp = canonicalTrackFingerprint({
          name: t.title,
          primary_artist: t.artist?.name || centerArtist.name,
        });
        if (seenTrackFps.has(fp)) continue;
        seenTrackFps.add(fp);
        similarTracks.push({
          id: `dz-tr-${t.id}`,
          title: t.title,
          artist: t.artist?.name || centerArtist.name,
          album: t.album?.title || '',
          coverUrl: t.album?.cover_medium || centerImage,
          previewUrl: t.preview || null,
          bpm: t.bpm && t.bpm > 40 ? Math.round(t.bpm) : null,
          inLibrary: lib.ownedFps.has(fp),
          similarity: Math.max(78, 94 - i * 3),
          justification: `Signature track by ${centerArtist.name}`,
        });
      }
    }

    // Same-Artist Companion Albums (deduped canonical studio albums — e.g. Adele: 19, 21, 25, 30)
    if (ownAlbumsRes?.data) {
      const studioOwn = dedupCanonicalStudioAlbums(ownAlbumsRes.data, centerArtist.name);
      studioOwn.sort((a, b) => {
        if (centerYear) {
          const da = Math.abs((parseYear(a.release_date) || centerYear) - centerYear);
          const db = Math.abs((parseYear(b.release_date) || centerYear) - centerYear);
          return da - db;
        }
        return (b.fans || 0) - (a.fans || 0);
      });

      const ak = normalizeArtistSimple(centerArtist.name);
      for (const alb of studioOwn) {
        if (similarAlbums.length >= 6) break;
        const key = canonicalAlbumKey(alb.title, centerArtist.name);
        if (seenAlbumKeys.has(key)) continue;
        seenAlbumKeys.add(key);
        const yr = parseYear(alb.release_date);
        const inLib = lib.albumCount.get(`${alb.title.toLowerCase().trim()}::${ak}`) || 0;
        const eraNote =
          centerYear && yr
            ? Math.abs(yr - centerYear) <= 3
              ? `Same ${Math.floor(yr / 10) * 10}s creative peak (${yr})`
              : `Companion ${centerArtist.name} studio era (${yr})`
            : `Core ${centerArtist.name} studio album${yr ? ` (${yr})` : ''}`;
        similarAlbums.push({
          id: `dz-alb-${alb.id}`,
          title: alb.title,
          artist: centerArtist.name,
          year: yr,
          coverUrl: alb.cover_big || alb.cover_medium || null,
          similarity: Math.max(74, 93 - similarAlbums.length * 4),
          relationKind: 'same_artist',
          inLibraryCount: inLib,
          justification: `${eraNote}${inLib > 0 ? ` · ${inLib} liked` : ''}`,
        });
      }
    }

    // Related Artists from Deezer
    const relatedList = (relatedRes?.data || []).slice(0, 10);
    // Fetch top albums & top tracks for the top 6 related artists in parallel
    const relatedDetails = await Promise.all(
      relatedList.slice(0, 6).map(async (ra) => {
        const [albs, tops] = await Promise.all([
          deezerJson<{ data?: DzAlbum[] }>(
            `https://api.deezer.com/artist/${ra.id}/albums?limit=8`
          ),
          deezerJson<{ data?: DzTrack[] }>(
            `https://api.deezer.com/artist/${ra.id}/top?limit=4`
          ),
        ]);
        return { ra, albums: albs?.data || [], tracks: tops?.data || [] };
      })
    );

    for (let i = 0; i < relatedList.length; i++) {
      const ra = relatedList[i];
      const ak = normalizeArtistSimple(ra.name);
      if (seenArtistKeys.has(ak)) continue;
      seenArtistKeys.add(ak);

      const inLib = lib.artistCount.get(ak) || 0;
      const raGenres = Array.from(lib.artistGenres.get(ak) || []);
      const shared = raGenres.filter((g) => centerGenres.includes(g));
      const detail = relatedDetails.find((d) => d.ra.id === ra.id);
      const topT = detail?.tracks?.[0];

      const reasons: string[] = [];
      reasons.push(`#${i + 1} sonic neighbor to ${centerArtist.name}`);
      if (shared.length > 0) reasons.push(`Shared ${shared.slice(0, 2).join(' / ')}`);
      else if (centerGenres.length > 0) reasons.push(`${centerGenres[0]} lineage`);
      if (inLib > 0) reasons.push(`${inLib} track${inLib === 1 ? '' : 's'} in your Likes`);

      similarArtists.push({
        id: `dz-art-${ra.id}`,
        name: ra.name,
        imageUrl: ra.picture_big || ra.picture_medium || null,
        similarity: Math.max(60, 96 - i * 4),
        inLibraryCount: inLib,
        sharedGenres: shared.length > 0 ? shared.slice(0, 3) : centerGenres.slice(0, 2),
        justification: reasons.join(' · '),
        topTrack: topT ? { title: topT.title, previewUrl: topT.preview || null } : undefined,
      });

      // Add Cross-Artist Similar Albums (1–2 best canonical studio albums per top related artist)
      if (detail) {
        const studioRel = dedupCanonicalStudioAlbums(detail.albums, ra.name);
        studioRel.sort((a, b) => {
          if (centerYear) {
            const da = Math.abs((parseYear(a.release_date) || centerYear) - centerYear);
            const db = Math.abs((parseYear(b.release_date) || centerYear) - centerYear);
            return da - db;
          }
          return (b.fans || 0) - (a.fans || 0);
        });
        for (const alb of studioRel.slice(0, 2)) {
          if (similarAlbums.length >= 12) break;
          const albKey = canonicalAlbumKey(alb.title, ra.name);
          if (seenAlbumKeys.has(albKey)) continue;
          seenAlbumKeys.add(albKey);
          const yr = parseYear(alb.release_date);
          const albInLib = lib.albumCount.get(`${alb.title.toLowerCase().trim()}::${ak}`) || 0;
          similarAlbums.push({
            id: `dz-alb-${alb.id}`,
            title: alb.title,
            artist: ra.name,
            year: yr,
            coverUrl: alb.cover_big || alb.cover_medium || null,
            similarity: Math.max(62, 91 - i * 4),
            relationKind: 'cross_artist',
            inLibraryCount: albInLib,
            justification: `Cross-artist sibling by ${ra.name}${yr ? ` (${yr})` : ''} · Mirrors ${centerTitle}'s sonic DNA`,
          });
        }

        // Add Similar Tracks from related artists
        for (const tr of detail.tracks.slice(0, 2)) {
          if (similarTracks.length >= 16) break;
          const fp = canonicalTrackFingerprint({ name: tr.title, primary_artist: ra.name });
          if (seenTrackFps.has(fp)) continue;
          seenTrackFps.add(fp);
          similarTracks.push({
            id: `dz-tr-${tr.id}`,
            title: tr.title,
            artist: ra.name,
            album: tr.album?.title || '',
            coverUrl: tr.album?.cover_medium || ra.picture_medium || null,
            previewUrl: tr.preview || null,
            bpm: tr.bpm && tr.bpm > 40 ? Math.round(tr.bpm) : null,
            inLibrary: lib.ownedFps.has(fp),
            similarity: Math.max(64, 92 - i * 4),
            justification: `Related artist match (${ra.name}) · Connected to ${centerArtist.name}`,
          });
        }
      }
    }
  }

  // --- 3. LOCAL LIBRARY SONIC DNA PEERS (if track mode & track exists in library) ---
  if (kind === 'track' && similarTracks.length < 10) {
    const qLow = centerTitle.toLowerCase();
    const localSeed = allTracks.find((t) => t.name.toLowerCase().includes(qLow));
    if (localSeed) {
      const seedDna = getTrackSonicDna(localSeed);
      const scored = allTracks
        .filter((t) => t.id !== localSeed.id)
        .map((t) => {
          const d = getTrackSonicDna(t);
          const dist =
            Math.abs(d.valence - seedDna.valence) * 0.4 +
            Math.abs(d.arousal - seedDna.arousal) * 0.4 +
            Math.min(1, Math.abs(d.bpm - seedDna.bpm) / 60) * 0.2;
          return { t, sim: Math.round(Math.max(40, (1 - dist) * 100)), bpm: d.bpm };
        })
        .sort((a, b) => b.sim - a.sim)
        .slice(0, 6);
      for (const s of scored) {
        const fp = canonicalTrackFingerprint(s.t);
        if (seenTrackFps.has(fp)) continue;
        seenTrackFps.add(fp);
        similarTracks.push({
          id: `lib-tr-${s.t.id}`,
          title: s.t.name,
          artist: s.t.primary_artist,
          album: s.t.album_name,
          coverUrl: s.t.album_image_url || null,
          previewUrl: null,
          bpm: s.bpm,
          inLibrary: true,
          similarity: s.sim,
          justification: `Library Sonic DNA twin (~${s.bpm} BPM)`,
        });
      }
    }
  }

  // --- 4. OPTIONAL 1-CALL AI EDITORIAL JUSTIFICATION BOOST ---
  let aiEnhanced = false;
  const enrichSettings = getEnrichmentSettings();
  if (options.useAi && enrichSettings.ai.provider !== 'none') {
    try {
      const artList = similarArtists.slice(0, 8).map((a, i) => `A${i}: ${a.name}`).join('\n');
      const albList = similarAlbums
        .slice(0, 8)
        .map((a, i) => `B${i}: "${a.title}" by ${a.artist}${a.year ? ` (${a.year})` : ''}`)
        .join('\n');
      const prompt = `You are a music critic explaining sonic connections for "${centerTitle}" (${kind}${centerSubtitle ? ` — ${centerSubtitle}` : ''}).
Write a sharp, specific 8-14 word sonic justification for why each similar artist and album connects to "${centerTitle}" (mention instrumentation, riffs, vocals, production, or era).
Return ONLY valid JSON: {"artists":{"A0":"..."},"albums":{"B0":"..."}}

Artists:
${artList}

Albums:
${albList}`;

      const raw = await callAiPrompt(enrichSettings.ai, prompt, 0.3);
      const clean = raw
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const s = clean.indexOf('{');
      const e = clean.lastIndexOf('}');
      if (s !== -1 && e > s) {
        const parsed = JSON.parse(clean.slice(s, e + 1)) as {
          artists?: Record<string, string>;
          albums?: Record<string, string>;
        };
        if (parsed.artists) {
          for (const [k, text] of Object.entries(parsed.artists)) {
            const idx = Number(k.replace(/^A/i, ''));
            if (Number.isFinite(idx) && similarArtists[idx] && typeof text === 'string') {
              similarArtists[idx].justification = text.trim();
            }
          }
        }
        if (parsed.albums) {
          for (const [k, text] of Object.entries(parsed.albums)) {
            const idx = Number(k.replace(/^B/i, ''));
            if (Number.isFinite(idx) && similarAlbums[idx] && typeof text === 'string') {
              similarAlbums[idx].justification = text.trim();
            }
          }
        }
        aiEnhanced = true;
      }
    } catch {
      // Keep free justifications if AI call fails
    }
  }

  // --- 5. BUILD ELECTRIC SIMILARITY WEB GRAPH ---
  const nodes: ExploreWebNode[] = [];
  const edges: ExploreWebEdge[] = [];
  const centerNodeId = 'center';

  nodes.push({
    id: centerNodeId,
    kind,
    label: centerTitle,
    sublabel: centerSubtitle,
    imageUrl: centerImage,
    similarity: 100,
    inLibraryCount: centerInLib,
    justification: `Focused ${kind}: ${centerTitle}`,
    previewUrl: centerPreview,
    isCenter: true,
  });

  const artistNodeByNorm = new Map<string, string>();
  if (kind === 'artist') {
    artistNodeByNorm.set(normalizeArtistSimple(centerTitle), centerNodeId);
  }

  for (const a of similarArtists.slice(0, 9)) {
    const nid = `node-art-${a.id}`;
    artistNodeByNorm.set(normalizeArtistSimple(a.name), nid);
    nodes.push({
      id: nid,
      kind: 'artist',
      label: a.name,
      sublabel: a.inLibraryCount > 0 ? `${a.inLibraryCount} in Likes` : 'Similar Artist',
      imageUrl: a.imageUrl,
      similarity: a.similarity,
      inLibraryCount: a.inLibraryCount,
      justification: a.justification,
      previewUrl: a.topTrack?.previewUrl || null,
    });
    edges.push({
      source: centerNodeId,
      target: nid,
      kind: 'similar_artist',
      weight: a.similarity / 100,
    });
  }

  for (const alb of similarAlbums.slice(0, 10)) {
    const nid = `node-alb-${alb.id}`;
    nodes.push({
      id: nid,
      kind: 'album',
      label: alb.title,
      sublabel: `${alb.artist}${alb.year ? ` (${alb.year})` : ''}`,
      imageUrl: alb.coverUrl,
      similarity: alb.similarity,
      inLibraryCount: alb.inLibraryCount,
      justification: alb.justification,
      relationKind: alb.relationKind,
    });
    edges.push({
      source: centerNodeId,
      target: nid,
      kind: alb.relationKind === 'same_artist' ? 'same_artist_album' : 'cross_artist_album',
      weight: alb.similarity / 100,
    });
    // Chain album to its artist node if that artist is also in the web!
    const artNodeId = artistNodeByNorm.get(normalizeArtistSimple(alb.artist));
    if (artNodeId && artNodeId !== centerNodeId) {
      edges.push({
        source: artNodeId,
        target: nid,
        kind: 'artist_album',
        weight: 0.85,
      });
    }
  }

  for (const tr of similarTracks.slice(0, 6)) {
    const nid = `node-tr-${tr.id}`;
    nodes.push({
      id: nid,
      kind: 'track',
      label: tr.title,
      sublabel: tr.artist,
      imageUrl: tr.coverUrl,
      similarity: tr.similarity,
      inLibraryCount: tr.inLibrary ? 1 : 0,
      justification: tr.justification,
      previewUrl: tr.previewUrl,
    });
    const artNodeId = artistNodeByNorm.get(normalizeArtistSimple(tr.artist));
    edges.push({
      source: artNodeId || centerNodeId,
      target: nid,
      kind: 'similar_track',
      weight: tr.similarity / 100,
    });
  }

  return {
    center: {
      kind,
      title: centerTitle,
      subtitle: centerSubtitle,
      imageUrl: centerImage,
      year: centerYear,
      genres: centerGenres,
      inLibraryCount: centerInLib,
      previewUrl: centerPreview,
    },
    artistCatalog,
    similarArtists,
    similarAlbums,
    similarTracks,
    graph: { nodes, edges },
    aiEnhanced,
  };
}

let cachedDiscoverHome: { feed: DiscoverHomeFeed; at: number } | null = null;

export async function buildDiscoverHome(forceRefresh = false): Promise<DiscoverHomeFeed> {
  if (!forceRefresh && cachedDiscoverHome && Date.now() - cachedDiscoverHome.at < 10 * 60 * 1000) {
    return cachedDiscoverHome.feed;
  }

  const allTracks = getAllTracks();
  const lib = buildLibraryIndexes(allTracks);
  const managed = listManagedPlaylists();

  // Rank user's top artists from Liked Songs
  const artStats = new Map<string, { name: string; count: number; img: string | null }>();
  for (const t of allTracks) {
    const ak = normalizeArtistSimple(t.primary_artist);
    const cur = artStats.get(ak) || {
      name: t.primary_artist,
      count: 0,
      img: t.album_image_url || null,
    };
    cur.count += 1;
    if (!cur.img && t.album_image_url) cur.img = t.album_image_url;
    artStats.set(ak, cur);
  }
  const rankedArtists = Array.from(artStats.values()).sort((a, b) => b.count - a.count);

  const featuredArtists = rankedArtists.slice(0, 10).map((a) => {
    const ak = normalizeArtistSimple(a.name);
    const topGenre = Array.from(lib.artistGenres.get(ak) || [])[0] || null;
    return {
      name: a.name,
      likedCount: a.count,
      imageUrl: a.img,
      topGenre,
    };
  });

  // Pick 4 seed artists (shuffled slightly on refresh so Discover Home feels fresh)
  const pool = rankedArtists.slice(0, 16);
  const pickedSeeds = forceRefresh
    ? [...pool].sort(() => Math.random() - 0.5).slice(0, 4)
    : pool.slice(0, 4);

  const recommendedTracks: DiscoverHomeFeed['recommendedTracks'] = [];
  const recommendedAlbums: DiscoverHomeFeed['recommendedAlbums'] = [];
  const seenTr = new Set<string>();
  const seenAlb = new Set<string>();

  await Promise.all(
    pickedSeeds.map(async (seed) => {
      const aSearch = await deezerJson<{ data?: DzArtist[] }>(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(seed.name)}&limit=1`
      );
      const dzArt = aSearch?.data?.[0];
      if (!dzArt) return;

      const relRes = await deezerJson<{ data?: DzArtist[] }>(
        `https://api.deezer.com/artist/${dzArt.id}/related?limit=4`
      );
      const related = (relRes?.data || []).slice(0, 3);

      await Promise.all(
        related.map(async (ra) => {
          const [topRes, albRes] = await Promise.all([
            deezerJson<{ data?: DzTrack[] }>(`https://api.deezer.com/artist/${ra.id}/top?limit=4`),
            deezerJson<{ data?: DzAlbum[] }>(
              `https://api.deezer.com/artist/${ra.id}/albums?limit=5`
            ),
          ]);
          for (const tr of topRes?.data || []) {
            if (recommendedTracks.length >= 16) break;
            const fp = canonicalTrackFingerprint({ name: tr.title, primary_artist: ra.name });
            if (seenTr.has(fp) || lib.ownedFps.has(fp)) continue;
            seenTr.add(fp);
            recommendedTracks.push({
              id: `home-tr-${tr.id}`,
              title: tr.title,
              artist: ra.name,
              album: tr.album?.title || '',
              coverUrl: tr.album?.cover_medium || ra.picture_medium || null,
              previewUrl: tr.preview || null,
              bpm: tr.bpm && tr.bpm > 40 ? Math.round(tr.bpm) : null,
              reason: `Because you like ${seed.name}`,
              seedArtist: seed.name,
            });
            break;
          }
          const cleanAlbs = dedupCanonicalStudioAlbums(albRes?.data || [], ra.name);
          const bestAlb = cleanAlbs[0];
          if (bestAlb && recommendedAlbums.length < 10) {
            const ak = normalizeArtistSimple(ra.name);
            const albKey = canonicalAlbumKey(bestAlb.title, ra.name);
            if (!seenAlb.has(albKey) && (lib.albumCount.get(`${bestAlb.title.toLowerCase().trim()}::${ak}`) || 0) === 0) {
              seenAlb.add(albKey);
              const plContext = managed[0]?.name;
              recommendedAlbums.push({
                id: `home-alb-${bestAlb.id}`,
                title: bestAlb.title,
                artist: ra.name,
                year: parseYear(bestAlb.release_date),
                coverUrl: bestAlb.cover_big || bestAlb.cover_medium || null,
                reason: plContext
                  ? `Matches "${plContext}" & your ${seed.name} likes`
                  : `Because you love ${seed.name}`,
                contextLabel: plContext || seed.name,
              });
            }
          }
        })
      );
    })
  );

  const feed: DiscoverHomeFeed = {
    recommendedTracks: recommendedTracks.slice(0, 12),
    recommendedAlbums: recommendedAlbums.slice(0, 8),
    featuredArtists,
    generatedAt: new Date().toISOString(),
  };
  cachedDiscoverHome = { feed, at: Date.now() };
  return feed;
}

export async function createPlaylistFromExplore(options: {
  name: string;
  description?: string;
  mode: 'artist_playlist' | 'album_playlist' | 'web_blend';
  tracks: Array<{ title: string; artist: string }>;
  albums?: Array<{ title: string; artist: string }>;
  artists?: string[];
  limit?: number;
}): Promise<{ ok: boolean; trackCount: number; spotifyUrl: string }> {
  if (!getSpotifyAuth()) {
    throw new Error('Spotify is not connected.');
  }

  const limit = Math.min(60, Math.max(10, options.limit || 30));
  const candidatePairs: Array<{ title: string; artist: string }> = [...(options.tracks || [])];

  // If album_playlist, fetch tracks from the listed albums via Deezer so we get full album cuts
  if (options.mode === 'album_playlist' && options.albums && options.albums.length > 0) {
    for (const alb of options.albums.slice(0, 4)) {
      const search = await deezerJson<{ data?: DzAlbum[] }>(
        `https://api.deezer.com/search/album?q=${encodeURIComponent(`${alb.title} ${alb.artist}`)}&limit=1`
      );
      const hit = search?.data?.[0];
      if (!hit) continue;
      const trRes = await deezerJson<{ data?: DzTrack[] }>(
        `https://api.deezer.com/album/${hit.id}/tracks?limit=10`
      );
      for (const t of (trRes?.data || []).slice(0, 8)) {
        candidatePairs.push({ title: t.title, artist: t.artist?.name || alb.artist });
      }
    }
  }

  // If artist_playlist, pull top tracks for each artist via Deezer
  if (options.mode === 'artist_playlist' && options.artists && options.artists.length > 0) {
    for (const artName of options.artists.slice(0, 6)) {
      const search = await deezerJson<{ data?: DzArtist[] }>(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(artName)}&limit=1`
      );
      const hit = search?.data?.[0];
      if (!hit) continue;
      const trRes = await deezerJson<{ data?: DzTrack[] }>(
        `https://api.deezer.com/artist/${hit.id}/top?limit=6`
      );
      for (const t of (trRes?.data || []).slice(0, 5)) {
        candidatePairs.push({ title: t.title, artist: t.artist?.name || artName });
      }
    }
  }

  const seenFp = new Set<string>();
  const uris: string[] = [];
  for (const pair of candidatePairs) {
    if (uris.length >= limit) break;
    const fp = canonicalTrackFingerprint({ name: pair.title, primary_artist: pair.artist });
    if (seenFp.has(fp)) continue;
    seenFp.add(fp);
    try {
      const resolved = await resolveTrackToSpotify(pair.title, pair.artist, {
        preferCanonicalAlbum: true,
      });
      if (resolved?.uri && !uris.includes(resolved.uri)) {
        uris.push(resolved.uri);
      }
    } catch {
      // skip unresolved
    }
  }

  const title = formatSpotifyPlaylistTitle(
    options.name.trim() || 'Spotilike Sonic Web Mix',
    0,
    getSetting('playlist_name_prefix') || ''
  );
  const created = await createSpotifyPlaylist(
    title,
    options.description || 'Curated from Spotilike Sonic Similarity Explorer & Electric Web.',
    false
  );
  if (uris.length > 0) {
    await addTracksToSpotifyPlaylist(created.id, uris);
  }
  return {
    ok: true,
    trackCount: uris.length,
    spotifyUrl: created.external_urls?.spotify || `https://open.spotify.com/playlist/${created.id}`,
  };
}
