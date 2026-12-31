import crypto from 'node:crypto';
import type { Request } from 'express';
import { config } from './config.js';
import { getSetting, getSpotifyAuth, saveSpotifyAuth } from './db.js';

const SPOTIFY_ACCOUNTS_BASE = 'https://accounts.spotify.com';
const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

export const SPOTIFY_SCOPES = [
  'user-library-read',
  'user-library-modify',
  'user-read-recently-played',
  'user-read-email',
  'user-read-private',
  'playlist-read-private',
  'playlist-read-collaborative',
  'playlist-modify-private',
  'playlist-modify-public',
  'ugc-image-upload',
].join(' ');

export function hasSpotifyScope(scope: string): boolean {
  const auth = getSpotifyAuth();
  if (!auth?.scope) return false;
  return auth.scope.split(/\s+/).includes(scope);
}

interface PendingOAuthState {
  createdAt: number;
  redirectUri: string;
}

const pendingStates = new Map<string, PendingOAuthState>();

export function getSpotifyCredentials(): { clientId: string; clientSecret: string } {
  const clientId = (getSetting('spotify_client_id') || config.envSpotifyClientId || '').trim();
  const clientSecret = (
    getSetting('spotify_client_secret') ||
    config.envSpotifyClientSecret ||
    ''
  ).trim();
  return { clientId, clientSecret };
}

export function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === '127.0.0.1' || h === '[::1]' || h === '::1';
}

export function resolveRedirectInfo(req?: Request): {
  redirectUri: string;
  isLanHttp: boolean;
  detectedOrigin: string;
} {
  const configured = (getSetting('public_url') || config.publicUrl || '').trim();
  if (configured) {
    const clean = configured.replace(/\/+$/, '');
    try {
      const parsed = new URL(clean);
      const secure = parsed.protocol === 'https:' || isLoopbackHost(parsed.hostname);
      if (secure) {
        return {
          redirectUri: `${clean}/api/auth/callback`,
          isLanHttp: false,
          detectedOrigin: clean,
        };
      }
      // If user accidentally typed an insecure LAN http:// URL, fall back to 127.0.0.1:<port>
      const port = parsed.port || String(config.port);
      return {
        redirectUri: `http://127.0.0.1:${port}/api/auth/callback`,
        isLanHttp: true,
        detectedOrigin: clean,
      };
    } catch {
      // ignore invalid URL and fall through
    }
  }

  if (req) {
    const proto =
      (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol;
    const host =
      (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host');
    if (host) {
      const origin = `${proto}://${host}`;
      try {
        const parsed = new URL(origin);
        if (parsed.protocol === 'https:') {
          return {
            redirectUri: `${origin}/api/auth/callback`,
            isLanHttp: false,
            detectedOrigin: origin,
          };
        }
        const port = parsed.port || String(config.port);
        if (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') {
          return {
            redirectUri: `http://127.0.0.1:${port}/api/auth/callback`,
            isLanHttp: false,
            detectedOrigin: origin,
          };
        }
        // LAN HTTP (e.g. http://192.168.1.237:8788 or http://abdullahserver:8788):
        // Spotify rejects non-loopback http:// with "redirect_uri: Insecure".
        // Use Spotify-approved loopback URI + assisted paste-back flow in Setup Wizard.
        return {
          redirectUri: `http://127.0.0.1:${port}/api/auth/callback`,
          isLanHttp: true,
          detectedOrigin: origin,
        };
      } catch {
        // fall through
      }
    }
  }

  const fallback = `http://127.0.0.1:${config.port}`;
  return {
    redirectUri: `${fallback}/api/auth/callback`,
    isLanHttp: false,
    detectedOrigin: fallback,
  };
}

export function getRedirectUri(req?: Request): string {
  return resolveRedirectInfo(req).redirectUri;
}

export function buildAuthorizeDetails(req?: Request): {
  url: string;
  redirectUri: string;
  isLanHttp: boolean;
} {
  const { clientId } = getSpotifyCredentials();
  if (!clientId) {
    throw new Error('Spotify Client ID is not configured yet.');
  }

  const now = Date.now();
  for (const [k, entry] of pendingStates.entries()) {
    if (now - entry.createdAt > 20 * 60 * 1000) pendingStates.delete(k);
  }

  const info = resolveRedirectInfo(req);
  const state = crypto.randomBytes(16).toString('hex');
  pendingStates.set(state, { createdAt: now, redirectUri: info.redirectUri });

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: SPOTIFY_SCOPES,
    redirect_uri: info.redirectUri,
    state,
    show_dialog: 'true',
  });

  return {
    url: `${SPOTIFY_ACCOUNTS_BASE}/authorize?${params.toString()}`,
    redirectUri: info.redirectUri,
    isLanHttp: info.isLanHttp,
  };
}

export function consumeOAuthState(state: string): PendingOAuthState | null {
  if (!state) return null;
  const entry = pendingStates.get(state);
  if (!entry) return null;
  pendingStates.delete(state);
  return entry;
}

export async function exchangeCodeForTokens(
  code: string,
  redirectUri: string
): Promise<void> {
  const { clientId, clientSecret } = getSpotifyCredentials();
  if (!clientId || !clientSecret) {
    throw new Error('Spotify Client ID and Client Secret must be configured.');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
  });

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const tokenRes = await fetch(`${SPOTIFY_ACCOUNTS_BASE}/api/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Spotify token exchange failed (${tokenRes.status}): ${errText}`);
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope: string;
  };

  const meRes = await fetch(`${SPOTIFY_API_BASE}/me`, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!meRes.ok) {
    const errText = await meRes.text();
    throw new Error(`Failed to fetch Spotify profile (${meRes.status}): ${errText}`);
  }

  const profile = (await meRes.json()) as {
    id: string;
    display_name?: string;
    email?: string;
    images?: Array<{ url: string }>;
  };

  saveSpotifyAuth({
    user_id: profile.id,
    display_name: profile.display_name || profile.id,
    email: profile.email || '',
    avatar_url: profile.images?.[0]?.url || '',
    access_token: tokenData.access_token,
    refresh_token: tokenData.refresh_token,
    expires_at: Date.now() + tokenData.expires_in * 1000,
    scope: tokenData.scope || SPOTIFY_SCOPES,
  });
}

export async function getValidAccessToken(): Promise<string> {
  const auth = getSpotifyAuth();
  if (!auth) {
    throw new Error('Spotify account is not connected.');
  }

  if (Date.now() < auth.expires_at - 120_000) {
    return auth.access_token;
  }

  const { clientId, clientSecret } = getSpotifyCredentials();
  if (!clientId || !clientSecret) {
    throw new Error('Spotify credentials missing; cannot refresh token.');
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: auth.refresh_token,
  });
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const res = await fetch(`${SPOTIFY_ACCOUNTS_BASE}/api/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to refresh Spotify token (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
    scope?: string;
  };

  saveSpotifyAuth({
    user_id: auth.user_id,
    display_name: auth.display_name,
    email: auth.email,
    avatar_url: auth.avatar_url,
    access_token: data.access_token,
    refresh_token: data.refresh_token || auth.refresh_token,
    expires_at: Date.now() + data.expires_in * 1000,
    scope: data.scope || auth.scope,
  });

  return data.access_token;
}

export async function spotifyFetch<T>(
  endpoint: string,
  init?: RequestInit,
  retries = 3
): Promise<T> {
  const token = await getValidAccessToken();
  const url = endpoint.startsWith('http') ? endpoint : `${SPOTIFY_API_BASE}${endpoint}`;

  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 429 && retries > 0) {
    const retryAfterSec = Number(res.headers.get('Retry-After') || '2');
    const waitMs = Math.min(Math.max(retryAfterSec, 1), 30) * 1000;
    await new Promise((r) => setTimeout(r, waitMs));
    return spotifyFetch<T>(endpoint, init, retries - 1);
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Spotify API ${res.status} on ${endpoint}: ${text}`);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text.trim()) return undefined as T;
  return JSON.parse(text) as T;
}

export interface SpotifySavedTrackItem {
  added_at: string;
  track: {
    id: string | null;
    uri: string;
    name: string;
    duration_ms: number;
    popularity?: number;
    is_local?: boolean;
    external_urls?: { spotify?: string };
    artists: Array<{ id?: string; name: string }>;
    album: {
      name: string;
      release_date?: string;
      images?: Array<{ url: string }>;
    };
  } | null;
}

export interface SpotifySavedTracksPage {
  href: string;
  items: SpotifySavedTrackItem[];
  limit: number;
  next: string | null;
  offset: number;
  total: number;
}

export async function fetchLikedTracksPage(
  limit = 50,
  offset = 0
): Promise<SpotifySavedTracksPage> {
  return spotifyFetch<SpotifySavedTracksPage>(`/me/tracks?limit=${limit}&offset=${offset}`);
}

// --- Spotify Playlist Management (2026 Web API with safe fallback) ---

export interface SpotifyPlaylistCreated {
  id: string;
  name: string;
  external_urls?: { spotify?: string };
}

export async function createSpotifyPlaylist(
  name: string,
  description: string,
  isPublic = false
): Promise<SpotifyPlaylistCreated> {
  try {
    return await spotifyFetch<SpotifyPlaylistCreated>('/me/playlists', {
      method: 'POST',
      body: JSON.stringify({ name, description, public: isPublic }),
    });
  } catch (err) {
    // Fallback for older accounts/environments if /me/playlists returns 404/405
    const auth = getSpotifyAuth();
    if (auth && err instanceof Error && /Spotify API (404|405)/.test(err.message)) {
      return spotifyFetch<SpotifyPlaylistCreated>(
        `/users/${encodeURIComponent(auth.user_id)}/playlists`,
        {
          method: 'POST',
          body: JSON.stringify({ name, description, public: isPublic }),
        }
      );
    }
    throw err;
  }
}

export async function fetchPlaylistTrackIds(playlistId: string): Promise<Set<string>> {
  const ids = new Set<string>();
  const encodedId = encodeURIComponent(playlistId);
  // Spotify 2026 Web API: /playlists/{id}/items (replaces deprecated /tracks)
  let nextUrl: string | null = `/playlists/${encodedId}/items?limit=100&additional_types=track`;

  while (nextUrl) {
    let page: {
      items?: Array<{
        item?: { id?: string | null } | null;
        track?: { id?: string | null } | null;
      }>;
      next?: string | null;
    };
    try {
      page = await spotifyFetch(nextUrl);
    } catch (err) {
      // Fallback to legacy /tracks only on 404
      if (nextUrl.includes('/items') && err instanceof Error && /Spotify API 404/.test(err.message)) {
        nextUrl = `/playlists/${encodedId}/tracks?fields=items(track(id)),next&limit=100`;
        page = await spotifyFetch(nextUrl);
      } else {
        throw err;
      }
    }

    for (const entry of page.items || []) {
      const id = entry.item?.id || entry.track?.id;
      if (id) ids.add(id);
    }
    nextUrl = page.next || null;
  }

  return ids;
}

export interface SpotifyPlaylistTrackDetail {
  id: string;
  uri: string;
  name: string;
  artists: string[];
  primaryArtist: string;
  albumName: string;
  albumImageUrl: string;
  releaseYear: number | null;
  durationMs: number;
  externalUrl: string;
  addedAt: string | null;
}

export async function fetchPlaylistTracksDetailed(
  playlistId: string
): Promise<SpotifyPlaylistTrackDetail[]> {
  const results: SpotifyPlaylistTrackDetail[] = [];
  const encodedId = encodeURIComponent(playlistId);
  let nextUrl: string | null = `/playlists/${encodedId}/items?limit=100&additional_types=track`;

  while (nextUrl) {
    type RawTrack = {
      id?: string | null;
      uri?: string;
      name?: string;
      duration_ms?: number;
      is_local?: boolean;
      external_urls?: { spotify?: string };
      artists?: Array<{ name?: string }>;
      album?: {
        name?: string;
        release_date?: string;
        images?: Array<{ url: string }>;
      };
    };
    let page: {
      items?: Array<{
        added_at?: string;
        item?: RawTrack | null;
        track?: RawTrack | null;
      }>;
      next?: string | null;
    };
    try {
      page = await spotifyFetch(nextUrl);
    } catch (err) {
      if (nextUrl.includes('/items') && err instanceof Error && /Spotify API 404/.test(err.message)) {
        nextUrl = `/playlists/${encodedId}/tracks?limit=100`;
        page = await spotifyFetch(nextUrl);
      } else {
        throw err;
      }
    }

    for (const entry of page.items || []) {
      const t = entry.item || entry.track;
      if (!t || !t.id || t.is_local) continue;
      const artists = (t.artists || []).map((a) => a.name || '').filter(Boolean);
      const yearMatch = /^(\d{4})/.exec(t.album?.release_date || '');
      results.push({
        id: t.id,
        uri: t.uri || `spotify:track:${t.id}`,
        name: t.name || 'Unknown Track',
        artists,
        primaryArtist: artists[0] || 'Unknown Artist',
        albumName: t.album?.name || '',
        albumImageUrl: t.album?.images?.[0]?.url || '',
        releaseYear: yearMatch ? Number(yearMatch[1]) : null,
        durationMs: t.duration_ms || 0,
        externalUrl: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
        addedAt: entry.added_at || null,
      });
    }

    nextUrl = page.next || null;
  }

  return results;
}

export async function addTracksToSpotifyPlaylist(
  playlistId: string,
  uris: string[]
): Promise<void> {
  const encodedId = encodeURIComponent(playlistId);
  for (let i = 0; i < uris.length; i += 100) {
    const batch = uris.slice(i, i + 100);
    try {
      await spotifyFetch(`/playlists/${encodedId}/items`, {
        method: 'POST',
        body: JSON.stringify({ uris: batch }),
      });
    } catch (err) {
      if (err instanceof Error && /Spotify API 404/.test(err.message)) {
        await spotifyFetch(`/playlists/${encodedId}/tracks`, {
          method: 'POST',
          body: JSON.stringify({ uris: batch }),
        });
      } else {
        throw err;
      }
    }
  }
}

export async function removeTracksFromSpotifyPlaylist(
  playlistId: string,
  uris: string[]
): Promise<void> {
  const encodedId = encodeURIComponent(playlistId);
  for (let i = 0; i < uris.length; i += 100) {
    const batch = uris.slice(i, i + 100);
    try {
      await spotifyFetch(`/playlists/${encodedId}/items`, {
        method: 'DELETE',
        body: JSON.stringify({ items: batch.map((uri) => ({ uri })) }),
      });
    } catch (err) {
      if (err instanceof Error && /Spotify API (400|404)/.test(err.message)) {
        await spotifyFetch(`/playlists/${encodedId}/tracks`, {
          method: 'DELETE',
          body: JSON.stringify({ tracks: batch.map((uri) => ({ uri })) }),
        });
      } else {
        throw err;
      }
    }
  }
}

export async function replaceSpotifyPlaylistTracks(
  playlistId: string,
  uris: string[]
): Promise<void> {
  const encodedId = encodeURIComponent(playlistId);
  const firstBatch = uris.slice(0, 100);
  try {
    await spotifyFetch(`/playlists/${encodedId}/items`, {
      method: 'PUT',
      body: JSON.stringify({ uris: firstBatch }),
    });
  } catch (err) {
    if (err instanceof Error && /Spotify API 404/.test(err.message)) {
      await spotifyFetch(`/playlists/${encodedId}/tracks`, {
        method: 'PUT',
        body: JSON.stringify({ uris: firstBatch }),
      });
    } else {
      throw err;
    }
  }
  if (uris.length > 100) {
    await addTracksToSpotifyPlaylist(playlistId, uris.slice(100));
  }
}

function toTrackUri(idOrUri: string): string {
  return idOrUri.startsWith('spotify:track:') ? idOrUri : `spotify:track:${idOrUri}`;
}

export async function saveTracksToLikedSongs(trackIds: string[]): Promise<void> {
  // Spotify 2026 Web API: unified PUT /v1/me/library?uris=... (max 40 URIs per request)
  for (let i = 0; i < trackIds.length; i += 40) {
    const batch = trackIds.slice(i, i + 40);
    const uris = batch.map(toTrackUri).join(',');
    try {
      await spotifyFetch(`/me/library?uris=${encodeURIComponent(uris)}`, {
        method: 'PUT',
      });
    } catch (err) {
      if (err instanceof Error && /Spotify API 404/.test(err.message)) {
        await spotifyFetch('/me/tracks', {
          method: 'PUT',
          body: JSON.stringify({ ids: batch }),
        });
      } else {
        throw err;
      }
    }
  }
}

export async function removeTracksFromLikedSongs(trackIds: string[]): Promise<void> {
  // Spotify 2026 Web API: unified DELETE /v1/me/library?uris=... (max 40 URIs per request)
  for (let i = 0; i < trackIds.length; i += 40) {
    const batch = trackIds.slice(i, i + 40);
    const uris = batch.map(toTrackUri).join(',');
    try {
      await spotifyFetch(`/me/library?uris=${encodeURIComponent(uris)}`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (err instanceof Error && /Spotify API 404/.test(err.message)) {
        await spotifyFetch('/me/tracks', {
          method: 'DELETE',
          body: JSON.stringify({ ids: batch }),
        });
      } else {
        throw err;
      }
    }
  }
}

export interface SpotifyRecentlyPlayedItem {
  played_at: string;
  track: {
    id: string | null;
    name: string;
    duration_ms: number;
  } | null;
}

export async function fetchRecentlyPlayed(limit = 50): Promise<SpotifyRecentlyPlayedItem[]> {
  const res = await spotifyFetch<{ items?: SpotifyRecentlyPlayedItem[] }>(
    `/me/player/recently-played?limit=${Math.min(50, Math.max(1, limit))}`
  );
  return res.items || [];
}

export interface SpotifyUserPlaylistSummary {
  id: string;
  name: string;
  description: string;
  ownerName: string;
  trackCount: number;
  imageUrl: string;
  externalUrl: string;
}

export async function fetchUserSpotifyPlaylists(limit = 50): Promise<SpotifyUserPlaylistSummary[]> {
  const results: SpotifyUserPlaylistSummary[] = [];
  let nextUrl: string | null = `/me/playlists?limit=${Math.min(50, limit)}`;
  let pages = 0;

  while (nextUrl && pages < 4) {
    pages += 1;
    const page: {
      items?: Array<{
        id: string;
        name: string;
        description?: string;
        owner?: { display_name?: string };
        tracks?: { total?: number };
        images?: Array<{ url: string }>;
        external_urls?: { spotify?: string };
      } | null>;
      next?: string | null;
    } = await spotifyFetch(nextUrl);

    for (const item of page.items || []) {
      if (!item || !item.id) continue;
      results.push({
        id: item.id,
        name: item.name,
        description: item.description || '',
        ownerName: item.owner?.display_name || '',
        trackCount: item.tracks?.total || 0,
        imageUrl: item.images?.[0]?.url || '',
        externalUrl: item.external_urls?.spotify || `https://open.spotify.com/playlist/${item.id}`,
      });
    }
    nextUrl = page.next || null;
  }

  return results;
}

export async function updateSpotifyPlaylistDetails(
  playlistId: string,
  details: { name?: string; description?: string }
): Promise<void> {
  const encodedId = encodeURIComponent(playlistId);
  await spotifyFetch(`/playlists/${encodedId}`, {
    method: 'PUT',
    body: JSON.stringify(details),
  });
}

export async function unfollowSpotifyPlaylist(playlistId: string): Promise<void> {
  const uri = playlistId.startsWith('spotify:playlist:')
    ? playlistId
    : `spotify:playlist:${playlistId}`;
  try {
    // Spotify 2026 Web API: unified DELETE /v1/me/library?uris=spotify:playlist:{id}
    await spotifyFetch(`/me/library?uris=${encodeURIComponent(uri)}`, {
      method: 'DELETE',
    });
  } catch (err) {
    if (err instanceof Error && /Spotify API (400|404)/.test(err.message)) {
      await spotifyFetch(`/playlists/${encodeURIComponent(playlistId)}/followers`, {
        method: 'DELETE',
      });
    } else {
      throw err;
    }
  }
}

export async function uploadSpotifyPlaylistCover(
  playlistId: string,
  base64Jpeg: string
): Promise<void> {
  const token = await getValidAccessToken();
  const encodedId = encodeURIComponent(playlistId);
  const clean = base64Jpeg.replace(/^data:image\/jpeg;base64,/, '').trim();
  const byteSize = Buffer.byteLength(clean, 'base64');
  if (byteSize > 256 * 1024) {
    throw new Error(
      `Cover image is too large (${Math.round(byteSize / 1024)} KB). Spotify requires JPEG under 256 KB.`
    );
  }

  const res = await fetch(`${SPOTIFY_API_BASE}/playlists/${encodedId}/images`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'image/jpeg',
    },
    body: clean,
  });

  if (!res.ok) {
    const text = await res.text();
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `Spotify rejected cover upload (${res.status}). Reconnect Spotify in Settings to grant the "ugc-image-upload" permission.`
      );
    }
    throw new Error(`Spotify cover upload failed (${res.status}): ${text}`);
  }
}

export interface SpotifyTrackMarketCheck {
  id: string;
  uri: string;
  name: string;
  artists: Array<{ id?: string; name: string }>;
  album: {
    name: string;
    release_date?: string;
    images?: Array<{ url: string }>;
  };
  duration_ms: number;
  popularity?: number;
  is_playable?: boolean;
  restrictions?: { reason?: string };
  linked_from?: { id: string; uri: string };
  external_urls?: { spotify?: string };
}

export async function fetchSpotifyTracksMarketStatus(
  trackIds: string[]
): Promise<Map<string, SpotifyTrackMarketCheck>> {
  const result = new Map<string, SpotifyTrackMarketCheck>();
  for (let i = 0; i < trackIds.length; i += 50) {
    const batch = trackIds.slice(i, i + 50);
    const idsParam = batch.map((id) => encodeURIComponent(id)).join(',');
    const res = await spotifyFetch<{ tracks?: Array<SpotifyTrackMarketCheck | null> }>(
      `/tracks?ids=${idsParam}&market=from_token`
    );
    const items = res.tracks || [];
    for (let j = 0; j < batch.length; j++) {
      const requestedId = batch[j];
      const track = items[j];
      if (track) {
        result.set(requestedId, track);
      }
    }
  }
  return result;
}

export async function searchPlayableSpotifyTracks(
  title: string,
  artist: string
): Promise<SpotifyTrackMarketCheck[]> {
  const q = `track:${title} artist:${artist}`;
  const res = await spotifyFetch<{
    tracks?: { items?: SpotifyTrackMarketCheck[] };
  }>(`/search?q=${encodeURIComponent(q)}&type=track&limit=10&market=from_token`);
  return (res.tracks?.items || []).filter((t) => t && t.is_playable !== false);
}

export async function searchPublicSpotifyPlaylists(
  query: string,
  limit = 8,
  offset = 0
): Promise<SpotifyUserPlaylistSummary[]> {
  const safeLimit = Math.min(10, Math.max(1, limit));
  const res = await spotifyFetch<{
    playlists?: {
      items?: Array<{
        id: string;
        name: string;
        description?: string;
        owner?: { display_name?: string };
        tracks?: { total?: number };
        images?: Array<{ url: string }>;
        external_urls?: { spotify?: string };
      } | null>;
    };
  }>(`/search?q=${encodeURIComponent(query)}&type=playlist&limit=${safeLimit}&offset=${Math.max(0, offset)}`);

  return (res.playlists?.items || [])
    .filter((item): item is NonNullable<typeof item> => Boolean(item && item.id))
    .map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description || '',
      ownerName: item.owner?.display_name || 'Spotify',
      trackCount: item.tracks?.total || 0,
      imageUrl: item.images?.[0]?.url || '',
      externalUrl: item.external_urls?.spotify || `https://open.spotify.com/playlist/${item.id}`,
    }));
}

export async function fetchSpotifyPlaylistTracksLite(
  playlistId: string,
  limit = 60
): Promise<
  Array<{
    id: string;
    uri: string;
    title: string;
    artist: string;
    album: string;
    popularity: number;
    coverUrl: string | null;
  }>
> {
  const safeLimit = Math.min(100, Math.max(10, limit));
  const res = await spotifyFetch<{
    items?: Array<{
      track?: {
        id?: string | null;
        uri?: string;
        name?: string;
        popularity?: number;
        artists?: Array<{ name: string }>;
        album?: { name?: string; images?: Array<{ url: string }> };
      } | null;
    }>;
  }>(
    `/playlists/${encodeURIComponent(playlistId)}/tracks?limit=${safeLimit}&fields=items(track(id,uri,name,popularity,artists(name),album(name,images)))`
  );

  const out: Array<{
    id: string;
    uri: string;
    title: string;
    artist: string;
    album: string;
    popularity: number;
    coverUrl: string | null;
  }> = [];

  for (const item of res.items || []) {
    const t = item.track;
    if (!t || !t.id || !t.name) continue;
    out.push({
      id: t.id,
      uri: t.uri || `spotify:track:${t.id}`,
      title: t.name,
      artist: t.artists?.[0]?.name || '',
      album: t.album?.name || '',
      popularity: t.popularity || 0,
      coverUrl: t.album?.images?.[0]?.url || null,
    });
  }
  return out;
}
