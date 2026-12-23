import type { TrackRecord } from './db.js';
import {
  canonicalTrackFingerprint,
  normalizeArtistSimple,
} from './rules/filters.js';

export interface AlbumRadarEntry {
  key: string;
  albumName: string;
  primaryArtist: string;
  albumImageUrl: string;
  releaseYear: number | null;
  likedCount: number;
  likedTrackNames: string[];
}

export interface MissingAlbumTrack {
  title: string;
  artist: string;
  album: string;
  trackPosition: number;
  durationSec: number;
  previewUrl: string | null;
  coverUrl: string | null;
}

export function findAlbumCompletionCandidates(
  allTracks: TrackRecord[],
  minLikedPerAlbum = 3
): AlbumRadarEntry[] {
  const groups = new Map<string, TrackRecord[]>();

  for (const t of allTracks) {
    const album = (t.album_name || '').trim();
    if (!album) continue;
    // Skip obvious compilations / greatest hits
    if (/\b(greatest hits|best of|anthology|compilation|soundtrack|ost)\b/i.test(album)) {
      continue;
    }
    const key = `${album.toLowerCase()}::${normalizeArtistSimple(t.primary_artist)}`;
    const list = groups.get(key) || [];
    list.push(t);
    groups.set(key, list);
  }

  const results: AlbumRadarEntry[] = [];
  for (const [key, tracks] of groups.entries()) {
    // Deduplicate alternate editions within the same album
    const uniqueFps = new Set<string>();
    const uniqueTracks: TrackRecord[] = [];
    for (const t of tracks) {
      const fp = canonicalTrackFingerprint(t);
      if (!uniqueFps.has(fp)) {
        uniqueFps.add(fp);
        uniqueTracks.push(t);
      }
    }
    if (uniqueTracks.length < minLikedPerAlbum) continue;

    results.push({
      key,
      albumName: uniqueTracks[0].album_name,
      primaryArtist: uniqueTracks[0].primary_artist,
      albumImageUrl: uniqueTracks[0].album_image_url,
      releaseYear: uniqueTracks[0].release_year,
      likedCount: uniqueTracks.length,
      likedTrackNames: uniqueTracks.map((t) => t.name),
    });
  }

  return results.sort((a, b) => b.likedCount - a.likedCount);
}

export async function scanMissingTracksForAlbum(
  artist: string,
  albumName: string,
  allTracks: TrackRecord[]
): Promise<{
  albumTitle: string;
  totalAlbumTracks: number;
  missingTracks: MissingAlbumTrack[];
}> {
  const ownedFps = new Set(allTracks.map((t) => canonicalTrackFingerprint(t)));
  const cleanAlbum = albumName.replace(/"/g, '').trim();
  const cleanArtist = artist.replace(/"/g, '').trim();

  const q = encodeURIComponent(`artist:"${cleanArtist}" album:"${cleanAlbum}"`);
  const searchRes = await fetch(`https://api.deezer.com/search/album?q=${q}&limit=3`);
  if (!searchRes.ok) {
    throw new Error(`Deezer album search failed (${searchRes.status})`);
  }
  const searchData = (await searchRes.json()) as {
    data?: Array<{ id: number; title: string; cover_medium?: string }>;
  };

  let match = searchData.data?.[0];
  if (!match) {
    const looseRes = await fetch(
      `https://api.deezer.com/search/album?q=${encodeURIComponent(`${cleanArtist} ${cleanAlbum}`)}&limit=3`
    );
    const looseData = (await looseRes.json()) as {
      data?: Array<{ id: number; title: string; cover_medium?: string }>;
    };
    match = looseData.data?.[0];
  }

  if (!match) {
    return { albumTitle: albumName, totalAlbumTracks: 0, missingTracks: [] };
  }

  const tracksRes = await fetch(`https://api.deezer.com/album/${match.id}/tracks?limit=100`);
  if (!tracksRes.ok) {
    throw new Error(`Deezer album tracklist fetch failed (${tracksRes.status})`);
  }
  const tracksData = (await tracksRes.json()) as {
    data?: Array<{
      title?: string;
      track_position?: number;
      duration?: number;
      preview?: string;
      artist?: { name?: string };
    }>;
  };

  const rawTracks = tracksData.data || [];
  const missing: MissingAlbumTrack[] = [];

  for (let i = 0; i < rawTracks.length; i++) {
    const rt = rawTracks[i];
    if (!rt.title) continue;
    const trackArtist = rt.artist?.name || artist;
    const fp = canonicalTrackFingerprint({ name: rt.title, primary_artist: trackArtist });
    if (ownedFps.has(fp)) continue;

    missing.push({
      title: rt.title,
      artist: trackArtist,
      album: match.title || albumName,
      trackPosition: rt.track_position || i + 1,
      durationSec: rt.duration || 0,
      previewUrl: rt.preview || null,
      coverUrl: match.cover_medium || null,
    });
  }

  return {
    albumTitle: match.title || albumName,
    totalAlbumTracks: rawTracks.length,
    missingTracks: missing,
  };
}
