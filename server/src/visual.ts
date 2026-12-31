import type { TrackRecord } from './db.js';

export interface WorldRegionStat {
  nationality: string;
  trackCount: number;
  pct: number;
  artistCount: number;
  topArtists: Array<{ name: string; count: number }>;
  sampleTracks: Array<{
    id: string;
    name: string;
    artist: string;
    albumImageUrl: string;
    year: number | null;
  }>;
}

export interface VinylAlbumEntry {
  key: string;
  albumName: string;
  artist: string;
  coverUrl: string;
  year: number | null;
  decade: string | null;
  likedCount: number;
  genres: string[];
  subgenres: string[];
  moods: string[];
  vibes: string[];
  representativeTrack: {
    id: string;
    name: string;
    externalUrl: string;
    playCount: number;
  };
  tracks: Array<{
    id: string;
    name: string;
    externalUrl: string;
  }>;
}

function parseList(json: string): string[] {
  try {
    const arr = JSON.parse(json || '[]');
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

export function buildWorldMapData(tracks: TrackRecord[]): {
  totalWithOrigin: number;
  regions: WorldRegionStat[];
} {
  const byNat = new Map<
    string,
    {
      tracks: TrackRecord[];
      artists: Map<string, number>;
    }
  >();

  let totalWithOrigin = 0;
  for (const t of tracks) {
    const nat = (t.nationality || '').trim();
    if (!nat) continue;
    totalWithOrigin += 1;
    let bucket = byNat.get(nat);
    if (!bucket) {
      bucket = { tracks: [], artists: new Map() };
      byNat.set(nat, bucket);
    }
    bucket.tracks.push(t);
    bucket.artists.set(t.primary_artist, (bucket.artists.get(t.primary_artist) || 0) + 1);
  }

  const regions: WorldRegionStat[] = Array.from(byNat.entries())
    .map(([nationality, bucket]) => {
      const topArtists = Array.from(bucket.artists.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, count]) => ({ name, count }));

      const sampleTracks = bucket.tracks.slice(0, 8).map((t) => ({
        id: t.id,
        name: t.name,
        artist: t.primary_artist,
        albumImageUrl: t.album_image_url,
        year: t.release_year,
      }));

      return {
        nationality,
        trackCount: bucket.tracks.length,
        pct: totalWithOrigin > 0 ? Math.round((bucket.tracks.length / totalWithOrigin) * 1000) / 10 : 0,
        artistCount: bucket.artists.size,
        topArtists,
        sampleTracks,
      };
    })
    .sort((a, b) => b.trackCount - a.trackCount);

  return { totalWithOrigin, regions };
}

export function buildVinylCrateData(tracks: TrackRecord[], limit = 200): VinylAlbumEntry[] {
  const byAlbum = new Map<
    string,
    {
      albumName: string;
      artist: string;
      coverUrl: string;
      year: number | null;
      decade: string | null;
      genres: Set<string>;
      subgenres: Set<string>;
      moods: Set<string>;
      vibes: Set<string>;
      tracks: TrackRecord[];
    }
  >();

  for (const t of tracks) {
    if (!t.album_image_url) continue;
    const key = `${t.primary_artist.trim().toLowerCase()}::${t.album_name.trim().toLowerCase()}`;
    let entry = byAlbum.get(key);
    if (!entry) {
      entry = {
        albumName: t.album_name,
        artist: t.primary_artist,
        coverUrl: t.album_image_url,
        year: t.release_year,
        decade: t.decade,
        genres: new Set(),
        subgenres: new Set(),
        moods: new Set(),
        vibes: new Set(),
        tracks: [],
      };
      byAlbum.set(key, entry);
    }
    entry.tracks.push(t);
    for (const g of parseList(t.genres_json)) entry.genres.add(g);
    for (const sg of parseList(t.subgenres_json)) entry.subgenres.add(sg);
    for (const m of parseList(t.moods_json)) entry.moods.add(m);
    for (const v of parseList(t.vibes_json)) entry.vibes.add(v);
  }

  return Array.from(byAlbum.entries())
    .map(([key, e]) => {
      const rep = e.tracks[0];
      return {
        key,
        albumName: e.albumName,
        artist: e.artist,
        coverUrl: e.coverUrl,
        year: e.year,
        decade: e.decade,
        likedCount: e.tracks.length,
        genres: Array.from(e.genres).slice(0, 3),
        subgenres: Array.from(e.subgenres).slice(0, 3),
        moods: Array.from(e.moods).slice(0, 3),
        vibes: Array.from(e.vibes).slice(0, 4),
        representativeTrack: {
          id: rep.id,
          name: rep.name,
          externalUrl: rep.external_url,
          playCount: rep.play_count || 0,
        },
        tracks: e.tracks.slice(0, 12).map((tr) => ({
          id: tr.id,
          name: tr.name,
          externalUrl: tr.external_url,
        })),
      };
    })
    .slice(0, limit);
}
