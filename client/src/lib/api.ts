export type AiProviderType = 'none' | 'gemini' | 'claude' | 'openai' | 'openai_compatible';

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

export interface EnrichmentState {
  running: boolean;
  processed: number;
  totalTarget: number;
  currentTrack: string | null;
  startedAt: string | null;
  lastFinishedAt: string | null;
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
  enrichmentState: EnrichmentState;
  enrichmentSummary: {
    autoRun: boolean;
    musicbrainzEnabled: boolean;
    hasLastfmKey: boolean;
    aiProvider: AiProviderType;
  };
  stats: {
    totalTracks: number;
    enrichedTracks: number;
    pendingEnrichment: number;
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
  enrichmentAutoRun: boolean;
  musicbrainzEnabled: boolean;
  hasLastfmApiKey: boolean;
  aiProvider: AiProviderType;
  hasAiApiKey: boolean;
  aiModel: string;
  aiBaseUrl: string;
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
  enrichedAt: string | null;
  genres: string[];
  subgenres: string[];
  moods: string[];
  vibes: string[];
  nationality: string | null;
  enrichmentSources: string[];
  enrichmentError: string | null;
  manualOverride: boolean;
}

export interface LibraryResponse {
  total: number;
  page: number;
  limit: number;
  decades: Array<{ decade: string; count: number }>;
  nationalities: Array<{ nationality: string; count: number }>;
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
    throw new Error(body.error || body.message || `Request failed (${res.status})`);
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
    enrichmentAutoRun?: boolean;
    musicbrainzEnabled?: boolean;
    lastfmApiKey?: string;
    clearLastfmApiKey?: boolean;
    aiProvider?: AiProviderType;
    aiApiKey?: string;
    clearAiApiKey?: boolean;
    aiModel?: string;
    aiBaseUrl?: string;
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
  triggerEnrichment: (limit = 100, force = false) =>
    request<{ ok: boolean; enrichmentState: EnrichmentState }>('/api/enrichment/trigger', {
      method: 'POST',
      body: JSON.stringify({ limit, force }),
    }),
  stopEnrichment: () => request<{ ok: boolean }>('/api/enrichment/stop', { method: 'POST' }),
  testLastFm: (apiKey?: string) =>
    request<{ ok: boolean; message: string }>('/api/enrichment/test-lastfm', {
      method: 'POST',
      body: JSON.stringify({ apiKey }),
    }),
  testAi: (payload: {
    provider: AiProviderType;
    apiKey?: string;
    model?: string;
    baseUrl?: string;
  }) =>
    request<{ ok: boolean; message: string }>('/api/enrichment/test-ai', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  disconnectSpotify: () => request<{ ok: boolean }>('/api/auth/disconnect', { method: 'POST' }),
  getLibrary: (params: {
    q?: string;
    decade?: string;
    genre?: string;
    mood?: string;
    nationality?: string;
    enriched?: string;
    sort?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.decade) qs.set('decade', params.decade);
    if (params.genre) qs.set('genre', params.genre);
    if (params.mood) qs.set('mood', params.mood);
    if (params.nationality) qs.set('nationality', params.nationality);
    if (params.enriched) qs.set('enriched', params.enriched);
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return request<LibraryResponse>(`/api/library?${qs.toString()}`);
  },
  updateTrackTags: (
    id: string,
    payload: {
      genres: string[];
      subgenres: string[];
      moods: string[];
      vibes: string[];
      nationality: string | null;
    }
  ) =>
    request<{ ok: boolean; track: LibraryTrack }>(`/api/library/${encodeURIComponent(id)}/tags`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  enrichSingleTrack: (id: string) =>
    request<{ ok: boolean; track: LibraryTrack }>(`/api/library/${encodeURIComponent(id)}/enrich`, {
      method: 'POST',
    }),
};

export function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}
