export interface SyncLog {
  id: number;
  started_at: string;
  finished_at: string | null;
  mode: string;
  status: string;
  tracks_fetched: number;
  tracks_added: number;
  message: string | null;
}

export interface LiveSyncState {
  running: boolean;
  mode: 'incremental' | 'full' | null;
  startedAt: string | null;
  fetched: number;
  added: number;
  totalEstimate: number | null;
  lastError: string | null;
}

export interface AppStatus {
  version: string;
  setupCompleted: boolean;
  redirectUri: string;
  hasCredentials: boolean;
  spotifyConnected: boolean;
  user: {
    id: string;
    displayName: string;
    email: string;
    avatarUrl: string;
    tokenExpiresAt: number;
  } | null;
  syncIntervalMinutes: number;
  syncState: LiveSyncState;
  stats: {
    totalTracks: number;
    enrichedTracks: number;
    decadesCount: number;
    newestAddedAt: string | null;
    oldestAddedAt: string | null;
  };
  recentLogs: SyncLog[];
}

export interface SettingsPayload {
  spotifyClientId: string;
  hasSpotifyClientSecret: boolean;
  publicUrl: string;
  redirectUri: string;
  syncIntervalMinutes: number;
  setupCompleted: boolean;
}

export interface LibraryTrack {
  id: string;
  uri: string;
  name: string;
  artists: Array<{ id: string; name: string }>;
  primaryArtist: string;
  albumName: string;
  albumImageUrl: string;
  releaseDate: string;
  releaseYear: number | null;
  decade: string | null;
  durationMs: number;
  popularity: number;
  addedAt: string;
  externalUrl: string;
  genres: string[];
  moods: string[];
  nationality: string | null;
}

export interface LibraryResponse {
  total: number;
  page: number;
  limit: number;
  decades: Array<{ decade: string; count: number }>;
  items: LibraryTrack[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getStatus: () => request<AppStatus>('/api/status'),
  getSettings: () => request<SettingsPayload>('/api/settings'),
  saveSettings: (data: {
    spotifyClientId?: string;
    spotifyClientSecret?: string;
    publicUrl?: string;
    syncIntervalMinutes?: number;
    setupCompleted?: boolean;
  }) =>
    request<{ ok: boolean; redirectUri: string }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  triggerSync: (mode: 'incremental' | 'full' = 'incremental') =>
    request<{ ok: boolean; mode: string; syncState: LiveSyncState }>('/api/sync/trigger', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),
  disconnectSpotify: () => request<{ ok: boolean }>('/api/auth/disconnect', { method: 'POST' }),
  getLibrary: (params: { q?: string; decade?: string; sort?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.decade) qs.set('decade', params.decade);
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return request<LibraryResponse>(`/api/library?${qs.toString()}`);
  },
};

export function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}
