import { getAllTracks, getManagedPlaylistById } from './db.js';
import { evaluatePlaylistWithCuration, type PlaylistRule } from './rules/engine.js';
import type { PlaylistCurationFilters } from './rules/filters.js';
import { hasSpotifyScope, uploadSpotifyPlaylistCover } from './spotify.js';

export interface CoverPalette {
  id: string;
  label: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  text: string;
}

export const COVER_PALETTES: Record<string, CoverPalette> = {
  emerald: {
    id: 'emerald',
    label: 'Spotilike Emerald',
    bgStart: '#06281e',
    bgEnd: '#0b1018',
    accent: '#10b981',
    text: '#f8fafc',
  },
  violet: {
    id: 'violet',
    label: 'Midnight Violet',
    bgStart: '#1f1135',
    bgEnd: '#0b1018',
    accent: '#a855f7',
    text: '#f8fafc',
  },
  crimson: {
    id: 'crimson',
    label: 'High-Energy Crimson',
    bgStart: '#360c1a',
    bgEnd: '#0d0f17',
    accent: '#f43f5e',
    text: '#f8fafc',
  },
  amber: {
    id: 'amber',
    label: 'Golden Vinyl',
    bgStart: '#2f1c07',
    bgEnd: '#0d1017',
    accent: '#f59e0b',
    text: '#f8fafc',
  },
  cyan: {
    id: 'cyan',
    label: 'Electric Cyan',
    bgStart: '#072434',
    bgEnd: '#0a0f18',
    accent: '#06b6d4',
    text: '#f8fafc',
  },
  obsidian: {
    id: 'obsidian',
    label: 'Obsidian Minimal',
    bgStart: '#1e293b',
    bgEnd: '#090d14',
    accent: '#38bdf8',
    text: '#f8fafc',
  },
};

export function pickDefaultPalette(category: string, name: string): CoverPalette {
  const lower = `${category} ${name}`.toLowerCase();
  if (/metal|rock|gym|workout|rage|angry|energetic|punk|hype/.test(lower)) {
    return COVER_PALETTES.crimson;
  }
  if (/night|chill|ambient|sad|melancholy|lofi|sleep|dream|late/.test(lower)) {
    return COVER_PALETTES.violet;
  }
  if (/decade|70s|80s|90s|2000s|classic|vintage|throwback|gold|vault/.test(lower)) {
    return COVER_PALETTES.amber;
  }
  if (/ai|discover|radar|electronic|synth|cyber|future|focus/.test(lower)) {
    return COVER_PALETTES.cyan;
  }
  if (category === 'living' || category === 'everything' || category === 'latest') {
    return COVER_PALETTES.emerald;
  }
  return COVER_PALETTES.obsidian;
}

const ALLOWED_IMAGE_HOSTS = new Set([
  'i.scdn.co',
  'mosaic.scdn.co',
  'image-cdn-ak.spotifycdn.com',
  'image-cdn-fa.spotifycdn.com',
  'e-cdns-images.dzcdn.net',
  'cdn-images.dzcdn.net',
]);

async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || !ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) {
      return null;
    }
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 2 * 1024 * 1024) return null;
    return `data:${contentType};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export interface PlaylistCoverData {
  playlistId: string;
  name: string;
  subtitle: string;
  category: string;
  trackCount: number;
  spotifyPlaylistIds: string[];
  canUploadToSpotify: boolean;
  defaultPalette: CoverPalette;
  palettes: CoverPalette[];
  collageImages: string[];
}

export async function getPlaylistCoverData(playlistId: string): Promise<PlaylistCoverData> {
  const record = getManagedPlaylistById(playlistId);
  if (!record) {
    throw new Error('Managed playlist not found.');
  }

  const rule = JSON.parse(record.rule_json) as PlaylistRule;
  const filters = JSON.parse(record.filters_json || '{}') as PlaylistCurationFilters;
  const matched = evaluatePlaylistWithCuration(rule, getAllTracks(), { filters }).tracks;

  // Pick up to 4 distinct album images
  const uniqueUrls: string[] = [];
  const seenAlbums = new Set<string>();
  for (const t of matched) {
    if (!t.album_image_url) continue;
    const albumKey = t.album_name.toLowerCase();
    if (seenAlbums.has(albumKey)) continue;
    seenAlbums.add(albumKey);
    uniqueUrls.push(t.album_image_url);
    if (uniqueUrls.length >= 4) break;
  }

  const fetched = await Promise.all(uniqueUrls.map((u) => fetchImageAsDataUrl(u)));
  const collageImages = fetched.filter((v): v is string => Boolean(v));

  const spotifyIds: string[] = JSON.parse(record.spotify_playlist_ids_json || '[]');
  const subtitle = `${matched.length} tracks • ${record.category.replace('_', ' ')}`;

  return {
    playlistId: record.id,
    name: record.name,
    subtitle,
    category: record.category,
    trackCount: matched.length,
    spotifyPlaylistIds: spotifyIds,
    canUploadToSpotify: hasSpotifyScope('ugc-image-upload'),
    defaultPalette: pickDefaultPalette(record.category, record.name),
    palettes: Object.values(COVER_PALETTES),
    collageImages,
  };
}

export async function pushPlaylistCoverToSpotify(
  playlistId: string,
  base64Jpeg: string
): Promise<{ uploadedCount: number; spotifyPlaylistIds: string[] }> {
  const record = getManagedPlaylistById(playlistId);
  if (!record) {
    throw new Error('Managed playlist not found.');
  }
  const spotifyIds: string[] = JSON.parse(record.spotify_playlist_ids_json || '[]');
  if (spotifyIds.length === 0) {
    throw new Error('Sync this playlist to Spotify first before uploading custom cover art.');
  }

  for (const spId of spotifyIds) {
    await uploadSpotifyPlaylistCover(spId, base64Jpeg);
  }

  return {
    uploadedCount: spotifyIds.length,
    spotifyPlaylistIds: spotifyIds,
  };
}
