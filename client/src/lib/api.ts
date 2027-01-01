export type AiProviderType = 'none' | 'gemini' | 'claude' | 'openai' | 'openai_compatible';

export type PlaylistCategory =
  | 'mood'
  | 'genre'
  | 'decade'
  | 'nationality'
  | 'liked_at'
  | 'latest'
  | 'randomized'
  | 'everything'
  | 'partition'
  | 'combination'
  | 'exile_return'
  | 'unplayed_vault'
  | 'dayparting';

export type ComboConditionField =
  | 'genre'
  | 'mood'
  | 'decade'
  | 'nationality'
  | 'artist'
  | 'liked_year'
  | 'vibe'
  | 'min_plays'
  | 'max_plays'
  | 'min_valence'
  | 'max_valence'
  | 'min_arousal'
  | 'max_arousal';

export interface ComboCondition {
  field: ComboConditionField;
  value: string;
  negate?: boolean;
}

export interface ComboRuleGroup {
  conditions: ComboCondition[];
}

export type PlaylistSortMode =
  | 'best_fit'
  | 'added_desc'
  | 'added_asc'
  | 'year_desc'
  | 'year_asc'
  | 'popularity_desc'
  | 'plays_desc'
  | 'plays_asc'
  | 'interleave_artists'
  | 'smart_shuffle'
  | 'energy_ramp'
  | 'energy_bell';

export type CurationStrategy =
  | 'hybrid'
  | 'tags_strict'
  | 'mmr_diverse'
  | 'harmonic_dj'
  | 'iso_arc';

export interface PlaylistCurationFilters {
  dedupAlternateVersions?: boolean;
  dedupPreference?: 'officialness' | 'most_played';
  excludeLive?: boolean;
  excludeAcoustic?: boolean;
  excludeRemix?: boolean;
  excludeSkits?: boolean;
  maxTracksPerArtist?: number | null;
  minPopularity?: number | null;
  maxTracks?: number | null;
  sortMode?: PlaylistSortMode;
  curationStrategy?: CurationStrategy;
  autoInfuseEnabled?: boolean;
  autoInfuseCount?: number;
  autoInfuseMinNewLikes?: number;
  autoInfuseLastLibraryCount?: number;
  autoInfuseQuery?: string;
  autoInfuseSource?: 'both' | 'ai' | 'dna';
  dnaConsensusMode?: 'off' | 'boost' | 'amalgamate';
  dnaConsensusQuery?: string;
  dnaConsensusTrackIds?: string[];
}

export interface PlaylistRule {
  category: PlaylistCategory;
  value?: string;
  granularity?: 'month' | 'rolling_month' | 'season_north' | 'season_south' | 'year';
  year?: number;
  month?: number;
  season?: 'Spring' | 'Summer' | 'Autumn' | 'Winter';
  count?: number;
  size?: number;
  partitionIndex?: number;
  cadence?: 'daily' | 'weekly';
  groups?: ComboRuleGroup[];
}

export interface ManagedPlaylist {
  id: string;
  name: string;
  description: string;
  category: PlaylistCategory;
  folder: string;
  rule: PlaylistRule;
  filters?: PlaylistCurationFilters;
  overridesCount?: number;
  spotifyPlaylistIds: string[];
  spotifyUrl: string | null;
  enabled: boolean;
  unlikeSync: boolean;
  publicPlaylist: boolean;
  refreshCadence: 'live' | 'daily' | 'weekly' | 'dayparting';
  lastSyncedAt: string | null;
  lastTrackCount: number;
  liveMatchCount: number;
  lastError: string | null;
  createdAt: string;
}

export interface DryRunPreviewResponse {
  totalMatched: number;
  removedByVariants: number;
  removedByDedup: number;
  removedByArtistCap: number;
  sampleTracks: LibraryTrack[];
}

export interface PlaylistArchive {
  id: string;
  sourcePlaylistId: string;
  sourceName: string;
  archivePlaylistId: string | null;
  archiveUrl: string | null;
  archiveName: string;
  cadence: 'daily' | 'weekly';
  enabled: boolean;
  totalArchived: number;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface SpotifyUserPlaylist {
  id: string;
  name: string;
  description: string;
  ownerName: string;
  trackCount: number;
  imageUrl: string;
  externalUrl: string;
}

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

export interface SetMathResponse {
  setALabel: string;
  setBLabel: string;
  countA: number;
  countB: number;
  overlapCount: number;
  overlapPctOfA: number;
  aMinusBCount: number;
  bMinusACount: number;
  unionCount: number;
  aMinusB: LibraryTrack[];
  overlap: LibraryTrack[];
  bMinusA: LibraryTrack[];
  union: LibraryTrack[];
}
export interface ServerSnapshotInfo {
  filename: string;
  sizeBytes: number;
  modifiedAt: string;
}

export interface StagedSuggestion {
  id: string;
  targetPlaylistId: string;
  title: string;
  artist: string;
  album: string;
  canonicalFp: string;
  sources: string[];
  score: number;
  popularity: number;
  bpm: number | null;
  previewUrl: string | null;
  coverUrl: string | null;
  isrc: string | null;
  reason: string | null;
  checked: boolean;
  spotifyUri: string | null;
  spotifyAlbum: string | null;
  createdAt: string;
}

export interface AiPlaylistConcept {
  name: string;
  description: string;
  vibe: string;
  groups: ComboRuleGroup[];
  sampleNewTracks: Array<{ title: string; artist: string }>;
  localMatchCount: number;
}

export interface LibraryAnalytics {
  totalTracks: number;
  enrichedCount: number;
  enrichmentPct: number;
  totalHours: number;
  totalTrackedPlays: number;
  uniqueArtists: number;
  duplicateClusterCount: number;
  extraDuplicateTracks: number;
  decades: Array<{ label: string; count: number }>;
  topGenres: Array<{ label: string; count: number }>;
  topSubgenres?: Array<{ label: string; count: number }>;
  topMoods: Array<{ label: string; count: number }>;
  topVibes?: Array<{ label: string; count: number }>;
  topNationalities: Array<{ label: string; count: number }>;
  topArtists: Array<{ label: string; count: number }>;
  topPlayedTracks: Array<{ label: string; count: number }>;
  monthlyVelocity: Array<{ month: string; count: number }>;
  sonicProfile?: {
    avgBpm: number;
    avgValence: number;
    avgArousal: number;
    aiMeasuredCount: number;
    bpmMeasuredCount?: number;
    topKeys: Array<{ label: string; count: number }>;
    bpmDistribution?: Array<{ label: string; count: number }>;
    durationDistribution?: Array<{ label: string; count: number }>;
    quadrantBreakdown?: Array<{ label: string; count: number }>;
    topUnplayedArtists?: Array<{ label: string; count: number }>;
  };
}

export interface DuplicateCluster {
  fingerprint: string;
  canonicalTitle: string;
  primaryArtist: string;
  recommendedKeepId: string;
  tracks: Array<{
    id: string;
    name: string;
    primaryArtist: string;
    albumName: string;
    albumImageUrl: string;
    releaseYear: number | null;
    popularity: number;
    playCount: number;
    lastPlayedAt: string | null;
    addedAt: string;
    externalUrl: string;
    officialnessScore: number;
    recommended: boolean;
    earliestLiked: boolean;
  }>;
}

export type PresetSection =
  | 'yolo'
  | 'routines'
  | 'places'
  | 'scenarios'
  | 'vibes'
  | 'living'
  | 'mood'
  | 'genre'
  | 'decade'
  | 'nationality'
  | 'liked_at'
  | 'latest'
  | 'randomized'
  | 'misc';

export interface PlaylistPreset {
  key: string;
  name: string;
  description: string;
  section: PresetSection;
  category: PlaylistCategory;
  rule: PlaylistRule;
  filters?: PlaylistCurationFilters;
  cadence: 'live' | 'daily' | 'weekly' | 'dayparting';
  matchCount: number;
}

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
  isLanHttp: boolean;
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
    aiAutoTag: boolean;
    musicbrainzEnabled: boolean;
    itunesEnabled: boolean;
    deezerBpmEnabled?: boolean;
    hasLastfmKey: boolean;
    aiProvider: AiProviderType;
  };
  aiUsage?: {
    calls: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    resetAt: string | null;
  };
  passcodeEnabled: boolean;
  managedPlaylistsCount: number;
  stats: {
    totalTracks: number;
    enrichedTracks: number;
    aiTaggedTracks?: number;
    bpmMeasuredTracks?: number;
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
  playlistNamePrefix: string;
  redirectUri: string;
  isLanHttp: boolean;
  syncIntervalMinutes: number;
  setupCompleted: boolean;
  enrichmentAutoRun: boolean;
  aiAutoTag: boolean;
  musicbrainzEnabled: boolean;
  itunesEnabled: boolean;
  deezerBpmEnabled?: boolean;
  hasLastfmApiKey: boolean;
  passcodeEnabled: boolean;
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
  playCount: number;
  lastPlayedAt: string | null;
  valence?: number;
  arousal?: number;
  bpm?: number;
  camelotKey?: string;
  aiMeasured?: boolean;
}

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

export interface MoodRadarPoint {
  id: string;
  name: string;
  artist: string;
  albumImageUrl: string;
  year: number | null;
  valence: number;
  arousal: number;
  bpm: number;
  camelotKey: string;
  aiMeasured: boolean;
  genres: string[];
  moods: string[];
  vibes: string[];
}

export interface InjectCandidatePreview {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string | null;
  previewUrl: string | null;
  bpm: number | null;
  fitScore: number;
  reason: string;
  source: 'free_dna' | 'ai';
  verifiedBy: 'free_cascade' | 'ai_deep';
}

export interface PlaylistDnaFingerprint {
  avgBpm: number;
  avgValence: number;
  avgArousal: number;
  topGenres: string[];
  topVibes: string[];
}

export interface PlaylistInspectorTrack {
  position: number;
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
  inMasterList: boolean;
  localTrackId: string | null;
  genres: string[];
  subgenres: string[];
  moods: string[];
  vibes: string[];
  playCount: number;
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
    playlistNamePrefix?: string;
    syncIntervalMinutes?: number;
    setupCompleted?: boolean;
    enrichmentAutoRun?: boolean;
    aiAutoTag?: boolean;
    musicbrainzEnabled?: boolean;
    itunesEnabled?: boolean;
    deezerBpmEnabled?: boolean;
    lastfmApiKey?: string;
    clearLastfmApiKey?: boolean;
    aiProvider?: AiProviderType;
    aiApiKey?: string;
    clearAiApiKey?: boolean;
    aiModel?: string;
    aiBaseUrl?: string;
  }) =>
    request<{ ok: boolean; redirectUri: string; isLanHttp: boolean }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  getAuthorizeUrl: () =>
    request<{ url: string; redirectUri: string; isLanHttp: boolean }>('/api/auth/authorize-url'),
  completeManualOAuth: (callbackUrl: string) =>
    request<{ ok: boolean }>('/api/auth/complete-manual', {
      method: 'POST',
      body: JSON.stringify({ callbackUrl }),
    }),
  disconnectSpotify: () => request<{ ok: boolean }>('/api/auth/disconnect', { method: 'POST' }),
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
  repairUntaggedTracks: () =>
    request<{
      ok: boolean;
      inheritedCount: number;
      queuedCount: number;
      enrichmentState: EnrichmentState;
    }>('/api/enrichment/repair-empty', { method: 'POST' }),
  triggerAiDeepTag: (limit = 100, force = false) =>
    request<{ ok: boolean; enrichmentState: EnrichmentState }>('/api/enrichment/ai-tag', {
      method: 'POST',
      body: JSON.stringify({ limit, force }),
    }),
  triggerFreeDeepScan: (limit = 100, force = false) =>
    request<{ ok: boolean; enrichmentState: EnrichmentState }>('/api/enrichment/free-deep-scan', {
      method: 'POST',
      body: JSON.stringify({ limit, force }),
    }),
  resetAiUsage: () =>
    request<{
      ok: boolean;
      aiUsage: {
        calls: number;
        inputTokens: number;
        outputTokens: number;
        totalTokens: number;
        resetAt: string | null;
      };
    }>('/api/enrichment/ai-usage/reset', { method: 'POST' }),
  getTriagePreview: (artist: string, title: string) =>
    request<{ previewUrl: string | null }>(
      `/api/triage/preview?artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(title)}`
    ),
  getVisualWorld: () =>
    request<{ totalWithOrigin: number; regions: WorldRegionStat[] }>('/api/visual/world'),
  getVisualCrate: (limit = 220) =>
    request<{ albums: VinylAlbumEntry[] }>(`/api/visual/crate?limit=${limit}`),
  getVisualMoodRadar: () =>
    request<{ total: number; points: MoodRadarPoint[] }>('/api/visual/mood-radar'),
  getManagedPlaylistTracks: (playlistId: string) =>
    request<{
      playlist: ManagedPlaylist;
      tracks: PlaylistInspectorTrack[];
      totalCount: number;
      newCount: number;
      likedCount: number;
    }>(`/api/playlists/${encodeURIComponent(playlistId)}/tracks`),
  updateMasterListFromPlaylist: (
    playlistId: string,
    action: 'like' | 'unlike',
    trackIds: string[]
  ) =>
    request<{ ok: boolean; action: 'like' | 'unlike'; count: number; message: string }>(
      `/api/playlists/${encodeURIComponent(playlistId)}/tracks/master-list`,
      { method: 'POST', body: JSON.stringify({ action, trackIds }) }
    ),
  removeTracksFromManagedPlaylist: (playlistId: string, uris: string[]) =>
    request<{ ok: boolean; removedCount: number }>(
      `/api/playlists/${encodeURIComponent(playlistId)}/tracks/remove`,
      { method: 'POST', body: JSON.stringify({ uris }) }
    ),
  previewInjectSongs: (
    playlistId: string,
    payload: {
      count: number;
      query?: string;
      stage1Source: 'free' | 'ai' | 'both';
      stage2Verify: 'free' | 'ai_deep';
    }
  ) =>
    request<{
      ok: boolean;
      playlistDna: PlaylistDnaFingerprint;
      candidates: InjectCandidatePreview[];
      stats: { rawScanned: number; filteredOut: number; verifiedCount: number };
    }>(`/api/playlists/${encodeURIComponent(playlistId)}/inject/preview`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  commitInjectSongs: (
    playlistId: string,
    tracks: Array<{ title: string; artist: string }>
  ) =>
    request<{ ok: boolean; injectedCount: number; unresolvedCount: number }>(
      `/api/playlists/${encodeURIComponent(playlistId)}/inject/commit`,
      { method: 'POST', body: JSON.stringify({ tracks }) }
    ),
  runOctagonDiscover: (payload: {
    label: string;
    valence: number;
    arousal: number;
    targetBpm: number;
    count: number;
    maxPerArtist: number;
    minPopularity: number;
    createSpotifyPlaylist: boolean;
    playlistName?: string;
  }) =>
    request<{ ok: boolean; mode: 'playlist' | 'staged'; count: number; spotifyUrl?: string }>(
      '/api/suggestions/octagon-discover',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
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
  getPlaylists: (tuning?: {
    maxTracks?: number;
    maxPerArtist?: number;
    minPopularity?: number;
  }) => {
    const qs = new URLSearchParams();
    if (tuning?.maxTracks !== undefined) qs.set('maxTracks', String(tuning.maxTracks));
    if (tuning?.maxPerArtist !== undefined) qs.set('maxPerArtist', String(tuning.maxPerArtist));
    if (tuning?.minPopularity !== undefined) qs.set('minPopularity', String(tuning.minPopularity));
    const q = qs.toString();
    return request<{ managed: ManagedPlaylist[]; presets: PlaylistPreset[] }>(
      `/api/playlists${q ? `?${q}` : ''}`
    );
  },
  previewPlaylistRule: (payload: {
    rule: PlaylistRule;
    filters?: PlaylistCurationFilters;
    playlistId?: string;
    sampleLimit?: number;
  }) =>
    request<DryRunPreviewResponse>('/api/playlists/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createPlaylist: (payload: {
    name: string;
    description?: string;
    folder?: string;
    rule: PlaylistRule;
    filters?: PlaylistCurationFilters;
    unlikeSync?: boolean;
    publicPlaylist?: boolean;
    refreshCadence?: 'live' | 'daily' | 'weekly' | 'dayparting';
    syncNow?: boolean;
  }) =>
    request<{ ok: boolean; playlist: ManagedPlaylist }>('/api/playlists', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePlaylist: (
    id: string,
    patch: {
      name?: string;
      description?: string;
      folder?: string;
      rule?: PlaylistRule;
      filters?: PlaylistCurationFilters;
      enabled?: boolean;
      unlikeSync?: boolean;
      publicPlaylist?: boolean;
      refreshCadence?: string;
    }
  ) =>
    request<{ ok: boolean; playlist: ManagedPlaylist }>(`/api/playlists/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  getPlaylistOverrides: (id: string) =>
    request<{
      overrides: Array<{
        trackId: string;
        action: 'pin' | 'exclude';
        createdAt: string;
        track: LibraryTrack | null;
      }>;
    }>(`/api/playlists/${encodeURIComponent(id)}/overrides`),
  setPlaylistOverride: (id: string, trackId: string, action: 'pin' | 'exclude') =>
    request<{ ok: boolean }>(`/api/playlists/${encodeURIComponent(id)}/overrides`, {
      method: 'POST',
      body: JSON.stringify({ trackId, action }),
    }),
  deletePlaylistOverride: (id: string, trackId: string) =>
    request<{ ok: boolean }>(
      `/api/playlists/${encodeURIComponent(id)}/overrides/${encodeURIComponent(trackId)}`,
      { method: 'DELETE' }
    ),
  getBackupSnapshots: () => request<{ snapshots: ServerSnapshotInfo[] }>('/api/backup/snapshots'),
  createBackupSnapshot: (label?: string) =>
    request<{
      ok: boolean;
      snapshot: {
        filename: string;
        createdAt: string;
        sizeBytes: number;
        counts: { tracks: number; playlists: number; overrides: number };
      };
    }>('/api/backup/snapshots', {
      method: 'POST',
      body: JSON.stringify({ label }),
    }),
  restoreBackupSnapshot: (filename: string, mode: 'merge' | 'replace' = 'merge') =>
    request<{
      ok: boolean;
      mode: string;
      restoredTracks: number;
      restoredPlaylists: number;
      restoredOverrides: number;
    }>(`/api/backup/snapshots/${encodeURIComponent(filename)}/restore`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),
  deleteBackupSnapshot: (filename: string) =>
    request<{ ok: boolean }>(`/api/backup/snapshots/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
    }),
  restoreBackupPayload: (payload: unknown, mode: 'merge' | 'replace' = 'merge') =>
    request<{
      ok: boolean;
      mode: string;
      restoredTracks: number;
      restoredPlaylists: number;
      restoredOverrides: number;
    }>('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify({ payload, mode }),
    }),
  getStagedSuggestions: (targetPlaylistId = '__draft__') =>
    request<{ targetPlaylistId: string; items: StagedSuggestion[] }>(
      `/api/suggestions/staged?targetPlaylistId=${encodeURIComponent(targetPlaylistId)}`
    ),
  generateSuggestions: (payload: {
    targetPlaylistId: string;
    seedArtist?: string;
    seedGenre?: string;
    sources: { deezer: boolean; listenbrainz: boolean; lastfm: boolean; ai: boolean };
    count: number;
    similarity: number;
    minPopularity: number;
  }) =>
    request<{ ok: boolean; items: StagedSuggestion[] }>('/api/suggestions/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleStagedSuggestion: (id: string, checked: boolean) =>
    request<{ ok: boolean }>(`/api/suggestions/staged/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ checked }),
    }),
  bulkCheckStaged: (targetPlaylistId: string, ids: string[], checked: boolean) =>
    request<{ ok: boolean }>('/api/suggestions/staged/bulk-check', {
      method: 'POST',
      body: JSON.stringify({ targetPlaylistId, ids, checked }),
    }),
  dismissSuggestion: (payload: {
    kind: 'track' | 'artist';
    id?: string;
    targetPlaylistId: string;
    label: string;
    canonicalFp?: string;
  }) =>
    request<{ ok: boolean }>('/api/suggestions/dismiss', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  pushSuggestionsToSpotify: (payload: {
    targetPlaylistId: string;
    newPlaylistName?: string;
    preferCanonicalAlbum: boolean;
  }) =>
    request<{
      ok: boolean;
      spotifyPlaylistId: string;
      spotifyUrl: string;
      pushedCount: number;
      unresolved: Array<{ title: string; artist: string }>;
    }>('/api/suggestions/push', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  generateAiConcepts: (count = 6) =>
    request<{ ok: boolean; concepts: AiPlaylistConcept[] }>('/api/suggestions/ai-concepts', {
      method: 'POST',
      body: JSON.stringify({ count }),
    }),
  generateAiPromptPlaylist: (prompt: string) =>
    request<{ ok: boolean; concept: AiPlaylistConcept }>('/api/suggestions/ai-prompt-playlist', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    }),
  likeSuggestionsOnSpotify: (payload: {
    targetPlaylistId: string;
    ids?: string[];
    preferCanonicalAlbum: boolean;
  }) =>
    request<{
      ok: boolean;
      likedCount: number;
      unresolved: Array<{ title: string; artist: string }>;
    }>('/api/suggestions/like', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAnalytics: () =>
    request<{ analytics: LibraryAnalytics; recentLogs: SyncLog[] }>('/api/analytics'),
  getDuplicateClusters: (
    prefer: 'officialness' | 'most_played' | 'earliest_liked' = 'officialness'
  ) =>
    request<{ prefer: string; totalClusters: number; clusters: DuplicateCluster[] }>(
      `/api/auditor/duplicates?prefer=${prefer}`
    ),
  pollRecentlyPlayed: () =>
    request<{ ok: boolean; scanned: number; recorded: number }>('/api/play-history/poll', {
      method: 'POST',
    }),
  importStreamingHistory: (entries: unknown[], minMsPlayed = 30_000) =>
    request<{
      ok: boolean;
      totalEntries: number;
      matchedToLibrary: number;
      newPlaysRecorded: number;
    }>('/api/play-history/import', {
      method: 'POST',
      body: JSON.stringify({ entries, minMsPlayed }),
    }),
  consolidateDuplicates: (
    removeTrackIds: string[],
    alsoUnlikeOnSpotify = true,
    keepInfo?: { keepTrackId?: string; keepTrackName?: string }
  ) =>
    request<{ ok: boolean; removedCount: number }>('/api/auditor/consolidate', {
      method: 'POST',
      body: JSON.stringify({
        removeTrackIds,
        alsoUnlikeOnSpotify,
        keepTrackId: keepInfo?.keepTrackId,
        keepTrackName: keepInfo?.keepTrackName,
      }),
    }),
  getDedupHistory: () => request<{ items: DedupHistoryItem[] }>('/api/auditor/history'),
  undoDedupHistory: (id: string) =>
    request<{ ok: boolean; trackName?: string; albumName?: string }>(
      `/api/auditor/history/${encodeURIComponent(id)}/undo`,
      { method: 'POST' }
    ),
  getLockStatus: () => request<{ enabled: boolean; unlocked: boolean }>('/api/lock/status'),
  unlockApp: (passcode: string) =>
    request<{ ok: boolean; unlocked: boolean }>('/api/lock/unlock', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),
  logoutLock: () => request<{ ok: boolean }>('/api/lock/logout', { method: 'POST' }),
  setPasscode: (passcode: string) =>
    request<{ ok: boolean; enabled: boolean }>('/api/lock/passcode', {
      method: 'PUT',
      body: JSON.stringify({ passcode }),
    }),
  getArchives: () => request<{ archives: PlaylistArchive[] }>('/api/archives'),
  getUserSpotifyPlaylists: () =>
    request<{ playlists: SpotifyUserPlaylist[] }>('/api/archives/spotify-playlists'),
  createArchive: (payload: {
    sourcePlaylistId: string;
    sourceName: string;
    archiveName: string;
    cadence: 'daily' | 'weekly';
  }) =>
    request<{ ok: boolean }>('/api/archives', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  snapshotArchive: (id: string) =>
    request<{ ok: boolean; addedCount: number; sourceCount: number }>(
      `/api/archives/${encodeURIComponent(id)}/snapshot`,
      { method: 'POST' }
    ),
  deleteArchive: (id: string) =>
    request<{ ok: boolean }>(`/api/archives/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getAlbumRadar: (minLiked = 3) =>
    request<{ total: number; albums: AlbumRadarEntry[] }>(
      `/api/radar/albums?minLiked=${minLiked}`
    ),
  scanAlbumMissingTracks: (artist: string, albumName: string) =>
    request<{
      ok: boolean;
      albumTitle: string;
      totalAlbumTracks: number;
      missingTracks: MissingAlbumTrack[];
    }>('/api/radar/albums/scan', {
      method: 'POST',
      body: JSON.stringify({ artist, albumName }),
    }),
  likeRadarTrack: (title: string, artist: string) =>
    request<{ ok: boolean; trackName: string; albumName: string }>('/api/radar/like-track', {
      method: 'POST',
      body: JSON.stringify({ title, artist }),
    }),
  compareSetMath: (setA: string, setB: string) =>
    request<SetMathResponse>('/api/set-math/compare', {
      method: 'POST',
      body: JSON.stringify({ setA, setB }),
    }),
  pushSetMath: (payload: {
    setA: string;
    setB: string;
    operation: 'a_minus_b' | 'overlap' | 'b_minus_a' | 'union';
    playlistName: string;
  }) =>
    request<{ ok: boolean; pushedCount: number; spotifyUrl: string }>('/api/set-math/push', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deletePlaylist: (id: string, alsoDeleteOnSpotify = false) =>
    request<{ ok: boolean; spotifyDeletedCount?: number; spotifyErrors?: string[] }>(
      `/api/playlists/${encodeURIComponent(id)}${
        alsoDeleteOnSpotify ? '?alsoDeleteOnSpotify=true' : ''
      }`,
      {
        method: 'DELETE',
      }
    ),
  syncPlaylist: (id: string) =>
    request<{ ok: boolean; playlist: ManagedPlaylist }>(
      `/api/playlists/${encodeURIComponent(id)}/sync`,
      { method: 'POST' }
    ),
  infusePlaylist: (
    id: string,
    count = 10,
    query?: string,
    source?: 'both' | 'ai' | 'dna'
  ) =>
    request<{
      ok: boolean;
      infusedCount: number;
      infusedTracks: Array<{ title: string; artist: string }>;
      sourceUsed?: string;
      playlist: ManagedPlaylist;
    }>(`/api/playlists/${encodeURIComponent(id)}/infuse`, {
      method: 'POST',
      body: JSON.stringify({ count, query, source }),
    }),
  syncAllPlaylists: () =>
    request<{ ok: boolean; synced: number; failed: number }>('/api/playlists/sync-all', {
      method: 'POST',
    }),
  getLibrary: (params: {
    q?: string;
    decade?: string;
    genre?: string;
    mood?: string;
    nationality?: string;
    enriched?: string;
    orphans?: boolean;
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
    if (params.orphans) qs.set('orphans', '1');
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
  applyPlaylistPrefix: (prefix: string) =>
    request<{ ok: boolean; prefix: string; updatedCount: number; errors: string[] }>(
      '/api/playlists/apply-prefix',
      {
        method: 'POST',
        body: JSON.stringify({ prefix }),
      }
    ),
  getPlaylistCoverData: (id: string) =>
    request<{ ok: boolean; cover: PlaylistCoverData }>(
      `/api/playlists/${encodeURIComponent(id)}/cover-data`
    ),
  uploadPlaylistCover: (id: string, imageBase64: string) =>
    request<{ ok: boolean; uploadedCount: number; spotifyPlaylistIds: string[] }>(
      `/api/playlists/${encodeURIComponent(id)}/cover`,
      {
        method: 'POST',
        body: JSON.stringify({ imageBase64 }),
      }
    ),
  scanLibraryHealth: (maxTracks = 500) =>
    request<{ ok: boolean; scan: LibraryHealthScanResult }>('/api/healer/scan', {
      method: 'POST',
      body: JSON.stringify({ maxTracks }),
    }),
  healTracks: (pairs: Array<{ oldTrackId: string; newTrackId: string }>) =>
    request<{ ok: boolean; healedCount: number }>('/api/healer/heal', {
      method: 'POST',
      body: JSON.stringify({ pairs }),
    }),
  getBrainGraph: (params?: { maxArtists?: number; focus?: BrainFocus }) => {
    const qs = new URLSearchParams();
    if (params?.maxArtists) qs.set('maxArtists', String(params.maxArtists));
    if (params?.focus) qs.set('focus', params.focus);
    return request<{ ok: boolean; graph: SonicBrainGraph }>(`/api/brain/graph?${qs.toString()}`);
  },
  spawnBrainPlaylist: (kind: BrainNodeKind, label: string) =>
    request<{ ok: boolean; playlist: ManagedPlaylist }>('/api/brain/spawn-playlist', {
      method: 'POST',
      body: JSON.stringify({ kind, label }),
    }),
  scanPlaylistDna: (payload: {
    query: string;
    sources?: { deezer: boolean; listenbrainz: boolean; spotify: boolean };
    depth?: 'quick' | 'deep';
    rotationOffset?: number;
    hideUnofficialCovers?: boolean;
  }) =>
    request<{ ok: boolean; report: PlaylistDnaReport }>('/api/dna/scan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createPlaylistFromDna: (payload: {
    name: string;
    query: string;
    mode: 'likes_only' | 'hybrid' | 'all_new';
    limit: number;
    libraryUris: string[];
    newTracks: Array<{ title: string; artist: string; spotifyUri?: string }>;
  }) =>
    request<{
      ok: boolean;
      mode: string;
      trackCount: number;
      spotifyPlaylistId: string;
      spotifyUrl: string;
    }>('/api/dna/create-playlist', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  stageDnaToDiscover: (items: DnaNewDiscovery[], targetPlaylistId = '__draft__') =>
    request<{ ok: boolean; stagedCount: number; targetPlaylistId: string }>(
      '/api/dna/stage-to-discover',
      {
        method: 'POST',
        body: JSON.stringify({ items, targetPlaylistId }),
      }
    ),
  exploreSimilarity: (payload: {
    kind: ExploreKind;
    query: string;
    artist?: string;
    useAi?: boolean;
  }) =>
    request<{ ok: boolean; result: ExploreResult }>('/api/discover/explore', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getDiscoverHome: (refresh = false) =>
    request<{ ok: boolean; feed: DiscoverHomeFeed }>(
      `/api/discover/home${refresh ? '?refresh=1' : ''}`
    ),
  createPlaylistFromExplore: (payload: {
    name: string;
    description?: string;
    mode: 'artist_playlist' | 'album_playlist' | 'web_blend';
    tracks: Array<{ title: string; artist: string }>;
    albums?: Array<{ title: string; artist: string }>;
    artists?: string[];
    limit?: number;
  }) =>
    request<{ ok: boolean; trackCount: number; spotifyUrl: string }>(
      '/api/discover/explore/create-playlist',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
};

export interface CoverPalette {
  id: string;
  label: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  text: string;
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

export interface ReplacementCandidate {
  id: string;
  uri: string;
  name: string;
  artist: string;
  albumName: string;
  albumImageUrl: string;
  releaseDate: string;
  popularity: number;
  officialnessScore: number;
  externalUrl: string;
  source: 'spotify_relink' | 'spotify_search';
}

export interface BrokenTrackIssue {
  trackId: string;
  name: string;
  primaryArtist: string;
  albumName: string;
  albumImageUrl: string;
  addedAt: string;
  playCount: number;
  issueType: 'unavailable' | 'relinked';
  reason: string;
  replacement: ReplacementCandidate | null;
}

export interface DedupHistoryItem {
  id: string;
  trackId: string;
  name: string;
  primaryArtist: string;
  albumName: string;
  albumImageUrl: string;
  releaseYear: number | null;
  addedAt: string;
  playCount: number;
  externalUrl: string;
  keptTrackId: string | null;
  keptTrackName: string;
  removedAt: string;
  undoneAt: string | null;
}

export interface LibraryHealthScanResult {
  scannedCount: number;
  unavailableCount: number;
  relinkedCount: number;
  healableCount: number;
  issues: BrokenTrackIssue[];
  scannedAt: string;
}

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

export type DnaSource = 'deezer' | 'listenbrainz' | 'spotify';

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

export type ExploreKind = 'artist' | 'album' | 'track' | 'mood';

export interface ExploreSimilarArtist {
  id: string;
  name: string;
  imageUrl: string | null;
  similarity: number;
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
  similarity: number;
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

export function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}
