import crypto from 'node:crypto';
import { Router } from 'express';
import {
  computeLibraryAnalytics,
  findDuplicateEditionClusters,
} from '../analytics.js';
import { runPlaylistArchiveSnapshot } from '../archiver.js';
import {
  checkUnlockRateLimit,
  clearSessionCookie,
  clearUnlockFailures,
  isPasscodeEnabled,
  isRequestUnlocked,
  recordUnlockFailure,
  requireUnlockedMiddleware,
  setAppPasscode,
  setSessionCookie,
  verifyPasscode,
} from '../authLock.js';
import {
  createBackupPayload,
  deleteServerSnapshot,
  listServerSnapshots,
  readServerSnapshot,
  restoreBackupPayload,
  saveServerSnapshot,
  type SpotilikeBackupPayload,
} from '../backup.js';
import { APP_VERSION } from '../config.js';
import {
  addDismissal,
  bulkSetStagedChecked,
  clearSpotifyAuth,
  createManagedPlaylist,
  createPlaylistArchive,
  deleteManagedPlaylist,
  deletePlaylistArchive,
  deletePlaylistOverride,
  deleteStagedSuggestion,
  deleteStagedSuggestionsByArtist,
  getAiUsageStats,
  getAllSettings,
  getAllTracks,
  getArchiveById,
  getDb,
  getDedupHistoryById,
  getLibraryStats,
  getManagedPlaylistById,
  getPlaylistOverrides,
  getRecentSyncLogs,
  getSetting,
  getSpotifyAuth,
  getTrackById,
  listDedupHistory,
  listDismissals,
  listManagedPlaylists,
  listPlaylistArchives,
  listStagedSuggestions,
  markDedupHistoryUndone,
  recordDedupHistory,
  removeDismissal,
  replaceStagedSuggestions,
  resetAiUsageStats,
  restoreFullTrackRecord,
  setPlaylistOverride,
  setSetting,
  setStagedSuggestionChecked,
  updateManagedPlaylist,
  updateTrackEnrichment,
  type ManagedPlaylistRecord,
  type StagedSuggestionRecord,
  type TrackRecord,
} from '../db.js';
import { testLastFmApiKey } from '../enrichment/lastfm.js';
import {
  getDefaultModelForProvider,
  testAiProvider,
  type AiProviderType,
} from '../enrichment/llm.js';
import {
  enrichSingleTrackById,
  getEnrichmentProgress,
  getEnrichmentSettings,
  requestStopEnrichment,
  runAiDeepTagBatch,
  runEnrichmentBatch,
  runFreeDeepSonicScan,
  runRepairUntaggedTracks,
} from '../enrichment/pipeline.js';
import { uniqueStrings } from '../enrichment/taxonomy.js';
import {
  importSpotifyStreamingHistory,
  pollRecentlyPlayedTracks,
  type RawSpotifyHistoryEntry,
} from '../playHistory.js';
import {
  evaluatePlaylistWithCuration,
  type PlaylistRule,
} from '../rules/engine.js';
import {
  canonicalTrackFingerprint,
  normalizeArtistSimple,
  type PlaylistCurationFilters,
} from '../rules/filters.js';
import { buildPresetCatalog } from '../rules/presets.js';
import {
  applyPrefixToAllManagedPlaylists,
  formatSpotifyPlaylistTitle,
  infuseManagedPlaylist,
  syncAllEnabledPlaylists,
  syncManagedPlaylist,
} from '../rules/syncPlaylists.js';
import {
  commitInjectedCandidates,
  previewCascadeInject,
} from '../rules/injectCascade.js';
import { runPublicPlaylistDnaScan } from '../playlistDna.js';
import { getPlaylistCoverData, pushPlaylistCoverToSpotify } from '../coverArt.js';
import { healTracks, scanLibraryHealth } from '../healer.js';
import {
  buildPlaylistRuleFromBrainNode,
  buildSonicBrainGraph,
  type BrainFocus,
  type BrainNodeKind,
} from '../brain.js';
import { buildVinylCrateData, buildWorldMapData } from '../visual.js';
import { getTrackSonicDna } from '../enrichment/sonicDna.js';
import {
  generateAiPlaylistConcepts,
  generatePlaylistFromPrompt,
} from '../suggestions/aiCurator.js';
import {
  generateSuggestionsForTarget,
  likeCheckedSuggestionsOnSpotify,
  pushCheckedSuggestionsToSpotify,
} from '../suggestions/engine.js';
import {
  findAlbumCompletionCandidates,
  scanMissingTracksForAlbum,
} from '../radar.js';
import {
  computeSetMath,
  findOrphanTrackIds,
  resolveVirtualOrManagedSet,
} from '../setMath.js';
import {
  addTracksToSpotifyPlaylist,
  buildAuthorizeDetails,
  consumeOAuthState,
  createSpotifyPlaylist,
  exchangeCodeForTokens,
  fetchPlaylistTracksDetailed,
  fetchUserSpotifyPlaylists,
  getSpotifyCredentials,
  removeTracksFromLikedSongs,
  removeTracksFromSpotifyPlaylist,
  resolveRedirectInfo,
  saveTracksToLikedSongs,
  unfollowSpotifyPlaylist,
} from '../spotify.js';
import { resolveTrackToSpotify } from '../suggestions/resolver.js';
import {
  buildDiscoverHome,
  createPlaylistFromExplore,
  runSimilarityExplore,
  type ExploreKind,
} from '../suggestions/explorer.js';
import { getLiveSyncState, runLikedSongsSync } from '../sync.js';
import { getSyncIntervalMinutes, startSyncWorker } from '../worker.js';

export const apiRouter = Router();

apiRouter.use(requireUnlockedMiddleware);

// --- Optional App Passcode Lock (v1.0.0) ---

apiRouter.get('/lock/status', (req, res) => {
  res.json({
    enabled: isPasscodeEnabled(),
    unlocked: isRequestUnlocked(req),
  });
});

apiRouter.post('/lock/unlock', (req, res) => {
  if (!isPasscodeEnabled()) {
    res.json({ ok: true, unlocked: true });
    return;
  }
  const ip = req.ip || 'unknown';
  const rl = checkUnlockRateLimit(ip);
  if (!rl.allowed) {
    res.status(429).json({
      error: `Too many failed attempts. Try again in ${rl.retryAfterSec || 60}s.`,
    });
    return;
  }
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  const stored = getSetting('app_passcode_hash') || '';
  if (!verifyPasscode(passcode, stored)) {
    recordUnlockFailure(ip);
    res.status(401).json({ error: 'Incorrect passcode.' });
    return;
  }
  clearUnlockFailures(ip);
  setSessionCookie(res);
  res.json({ ok: true, unlocked: true });
});

apiRouter.post('/lock/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

apiRouter.put('/lock/passcode', (req, res) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  setAppPasscode(passcode);
  if (passcode.trim()) {
    setSessionCookie(res);
  } else {
    clearSessionCookie(res);
  }
  res.json({ ok: true, enabled: isPasscodeEnabled() });
});

function formatTrackRow(r: TrackRecord) {
  const dna = getTrackSonicDna(r);
  return {
    id: r.id,
    uri: r.uri,
    name: r.name,
    artists: JSON.parse(r.artists_json || '[]'),
    primaryArtist: r.primary_artist,
    albumName: r.album_name,
    albumImageUrl: r.album_image_url,
    releaseDate: r.release_date,
    releaseYear: r.release_year,
    decade: r.decade,
    durationMs: r.duration_ms,
    popularity: r.popularity,
    addedAt: r.added_at,
    externalUrl: r.external_url,
    enrichedAt: r.enriched_at,
    genres: JSON.parse(r.genres_json || '[]') as string[],
    subgenres: JSON.parse(r.subgenres_json || '[]') as string[],
    moods: JSON.parse(r.moods_json || '[]') as string[],
    vibes: JSON.parse(r.vibes_json || '[]') as string[],
    nationality: r.nationality,
    enrichmentSources: JSON.parse(r.enrichment_sources_json || '[]') as string[],
    enrichmentError: r.enrichment_error,
    manualOverride: Boolean(r.manual_override),
    valence: dna.valence,
    arousal: dna.arousal,
    bpm: dna.bpm,
    camelotKey: dna.camelotKey,
    aiMeasured: (r.enrichment_sources_json || '').includes('ai_dna'),
    playCount: r.play_count || 0,
    lastPlayedAt: r.last_played_at || null,
  };
}

function formatManagedPlaylist(p: ManagedPlaylistRecord, allTracks?: TrackRecord[]) {
  const rule = JSON.parse(p.rule_json) as PlaylistRule;
  const filters = JSON.parse(p.filters_json || '{}') as PlaylistCurationFilters;
  const spotifyPlaylistIds = JSON.parse(p.spotify_playlist_ids_json || '[]') as string[];
  const overrides = getPlaylistOverrides(p.id).map((o) => ({
    trackId: o.track_id,
    action: o.action,
  }));
  const liveMatchCount = allTracks
    ? evaluatePlaylistWithCuration(rule, allTracks, { filters, overrides }).tracks.length
    : p.last_track_count;
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    category: p.category,
    folder: p.folder || '',
    rule,
    filters,
    overridesCount: overrides.length,
    spotifyPlaylistIds,
    spotifyUrl: spotifyPlaylistIds[0]
      ? `https://open.spotify.com/playlist/${spotifyPlaylistIds[0]}`
      : null,
    enabled: Boolean(p.enabled),
    unlikeSync: Boolean(p.unlike_sync),
    publicPlaylist: Boolean(p.public_playlist),
    refreshCadence: p.refresh_cadence,
    lastSyncedAt: p.last_synced_at,
    lastTrackCount: p.last_track_count,
    liveMatchCount,
    lastError: p.last_error,
    createdAt: p.created_at,
  };
}

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, name: 'spotilike', version: APP_VERSION });
});

apiRouter.get('/status', (req, res) => {
  const auth = getSpotifyAuth();
  const creds = getSpotifyCredentials();
  const stats = getLibraryStats();
  const setupCompleted = getSetting('setup_completed') === 'true';
  const enrichSettings = getEnrichmentSettings();
  const redirectInfo = resolveRedirectInfo(req);
  const managedPlaylistsCount = listManagedPlaylists().length;

  res.json({
    version: APP_VERSION,
    setupCompleted,
    redirectUri: redirectInfo.redirectUri,
    isLanHttp: redirectInfo.isLanHttp,
    hasCredentials: Boolean(creds.clientId && creds.clientSecret),
    spotifyConnected: Boolean(auth),
    user: auth
      ? {
          id: auth.user_id,
          displayName: auth.display_name,
          email: auth.email,
          avatarUrl: auth.avatar_url,
          tokenExpiresAt: auth.expires_at,
        }
      : null,
    syncIntervalMinutes: getSyncIntervalMinutes(),
    syncState: getLiveSyncState(),
    enrichmentState: getEnrichmentProgress(),
    enrichmentSummary: {
      autoRun: enrichSettings.autoRun,
      aiAutoTag: enrichSettings.aiAutoTag,
      musicbrainzEnabled: enrichSettings.musicbrainzEnabled,
      itunesEnabled: enrichSettings.itunesEnabled,
      deezerBpmEnabled: enrichSettings.deezerBpmEnabled,
      hasLastfmKey: Boolean(enrichSettings.lastfmApiKey),
      aiProvider: enrichSettings.ai.provider,
    },
    aiUsage: getAiUsageStats(),
    passcodeEnabled: isPasscodeEnabled(),
    managedPlaylistsCount,
    stats,
    recentLogs: getRecentSyncLogs(10),
  });
});

apiRouter.get('/settings', (req, res) => {
  const all = getAllSettings();
  const creds = getSpotifyCredentials();
  const enrich = getEnrichmentSettings();
  const redirectInfo = resolveRedirectInfo(req);
  res.json({
    spotifyClientId: creds.clientId,
    hasSpotifyClientSecret: Boolean(creds.clientSecret),
    publicUrl: all.public_url || '',
    playlistNamePrefix: all.playlist_name_prefix || '',
    redirectUri: redirectInfo.redirectUri,
    isLanHttp: redirectInfo.isLanHttp,
    syncIntervalMinutes: getSyncIntervalMinutes(),
    setupCompleted: all.setup_completed === 'true',
    enrichmentAutoRun: enrich.autoRun,
    aiAutoTag: enrich.aiAutoTag,
    musicbrainzEnabled: enrich.musicbrainzEnabled,
    itunesEnabled: enrich.itunesEnabled,
    deezerBpmEnabled: enrich.deezerBpmEnabled,
    hasLastfmApiKey: Boolean(enrich.lastfmApiKey),
    passcodeEnabled: isPasscodeEnabled(),
    aiProvider: enrich.ai.provider,
    hasAiApiKey: Boolean(enrich.ai.apiKey),
    aiModel: enrich.ai.model,
    aiBaseUrl: enrich.ai.baseUrl,
  });
});

apiRouter.put('/settings', (req, res) => {
  const body = req.body as {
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
  };

  if (typeof body.spotifyClientId === 'string') {
    setSetting('spotify_client_id', body.spotifyClientId.trim());
  }
  if (typeof body.spotifyClientSecret === 'string' && body.spotifyClientSecret.trim().length > 0) {
    setSetting('spotify_client_secret', body.spotifyClientSecret.trim());
  }
  if (typeof body.publicUrl === 'string') {
    setSetting('public_url', body.publicUrl.trim().replace(/\/+$/, ''));
  }
  if (typeof body.playlistNamePrefix === 'string') {
    setSetting('playlist_name_prefix', body.playlistNamePrefix);
  }
  if (typeof body.syncIntervalMinutes === 'number' && Number.isFinite(body.syncIntervalMinutes)) {
    const clamped = Math.min(60, Math.max(5, Math.round(body.syncIntervalMinutes)));
    setSetting('sync_interval_minutes', String(clamped));
    startSyncWorker();
  }
  if (typeof body.setupCompleted === 'boolean') {
    setSetting('setup_completed', body.setupCompleted ? 'true' : 'false');
  }

  if (typeof body.enrichmentAutoRun === 'boolean') {
    setSetting('enrichment_auto_run', body.enrichmentAutoRun ? 'true' : 'false');
  }
  if (typeof body.aiAutoTag === 'boolean') {
    setSetting('ai_auto_tag', body.aiAutoTag ? 'true' : 'false');
  }
  if (typeof body.musicbrainzEnabled === 'boolean') {
    setSetting('musicbrainz_enabled', body.musicbrainzEnabled ? 'true' : 'false');
  }
  if (typeof body.itunesEnabled === 'boolean') {
    setSetting('itunes_enabled', body.itunesEnabled ? 'true' : 'false');
  }
  if (typeof body.deezerBpmEnabled === 'boolean') {
    setSetting('deezer_bpm_enabled', body.deezerBpmEnabled ? 'true' : 'false');
  }
  if (body.clearLastfmApiKey) {
    setSetting('lastfm_api_key', '');
  } else if (typeof body.lastfmApiKey === 'string' && body.lastfmApiKey.trim().length > 0) {
    setSetting('lastfm_api_key', body.lastfmApiKey.trim());
  }
  if (typeof body.aiProvider === 'string') {
    const valid: AiProviderType[] = ['none', 'gemini', 'claude', 'openai', 'openai_compatible'];
    if (valid.includes(body.aiProvider)) {
      setSetting('ai_provider', body.aiProvider);
    }
  }
  if (body.clearAiApiKey) {
    setSetting('ai_api_key', '');
  } else if (typeof body.aiApiKey === 'string' && body.aiApiKey.trim().length > 0) {
    setSetting('ai_api_key', body.aiApiKey.trim());
  }
  if (typeof body.aiModel === 'string') {
    setSetting('ai_model', body.aiModel.trim());
  }
  if (typeof body.aiBaseUrl === 'string') {
    setSetting('ai_base_url', body.aiBaseUrl.trim().replace(/\/+$/, ''));
  }

  const info = resolveRedirectInfo(req);
  res.json({ ok: true, redirectUri: info.redirectUri, isLanHttp: info.isLanHttp });
});

// --- Spotify OAuth (Direct + LAN HTTP Assisted Paste-Back) ---

apiRouter.get('/auth/authorize-url', (req, res) => {
  try {
    const details = buildAuthorizeDetails(req);
    res.json(details);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to build auth URL' });
  }
});

apiRouter.get('/auth/login', (req, res) => {
  try {
    const { url } = buildAuthorizeDetails(req);
    res.redirect(url);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to start Spotify OAuth';
    res.redirect(`/setup?error=${encodeURIComponent(msg)}`);
  }
});

apiRouter.get('/auth/callback', async (req, res) => {
  const error = typeof req.query.error === 'string' ? req.query.error : '';
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';

  if (error) {
    res.redirect(`/setup?error=${encodeURIComponent(error)}`);
    return;
  }
  const pending = consumeOAuthState(state);
  if (!code || !pending) {
    res.redirect(
      `/setup?error=${encodeURIComponent('Invalid or expired OAuth state. Please try connecting again.')}`
    );
    return;
  }

  try {
    await exchangeCodeForTokens(code, pending.redirectUri);
    const setupDone = getSetting('setup_completed') === 'true';
    res.redirect(setupDone ? '/settings?connected=1' : '/setup?connected=1');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Spotify authentication failed';
    res.redirect(`/setup?error=${encodeURIComponent(msg)}`);
  }
});

apiRouter.post('/auth/complete-manual', async (req, res) => {
  const raw = typeof req.body?.callbackUrl === 'string' ? req.body.callbackUrl.trim() : '';
  if (!raw) {
    res.status(400).json({ error: 'Please paste the full redirect URL from your browser address bar.' });
    return;
  }

  let code = '';
  let state = '';
  let oauthError = '';
  try {
    const parsed = new URL(raw);
    code = parsed.searchParams.get('code') || '';
    state = parsed.searchParams.get('state') || '';
    oauthError = parsed.searchParams.get('error') || '';
  } catch {
    res.status(400).json({ error: 'That does not look like a valid URL. Copy the entire URL from the address bar.' });
    return;
  }

  if (oauthError) {
    res.status(400).json({ error: `Spotify returned an error: ${oauthError}` });
    return;
  }

  if (raw.includes('accounts.spotify.com')) {
    res.status(400).json({
      error:
        'That is the Spotify login page URL (accounts.spotify.com), not the callback URL. Click "Agree" on Spotify first — wait until the address bar changes to http://127.0.0.1:8788/api/auth/callback?code=... (even if the page says Unable to connect), then paste THAT URL here.',
    });
    return;
  }

  if (!code) {
    res.status(400).json({
      error:
        'No "code=" parameter found in that URL. Make sure you clicked "Agree" on Spotify and copied the full http://127.0.0.1:.../api/auth/callback?code=... URL.',
    });
    return;
  }

  const pending = consumeOAuthState(state);
  if (!pending) {
    res.status(400).json({
      error: 'Invalid or expired OAuth state. Click "Save & Open Spotify Login" again and paste the fresh callback URL.',
    });
    return;
  }

  try {
    await exchangeCodeForTokens(code, pending.redirectUri);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Spotify token exchange failed.' });
  }
});

apiRouter.post('/auth/disconnect', (_req, res) => {
  clearSpotifyAuth();
  res.json({ ok: true });
});

// --- Sync & Enrichment ---

apiRouter.post('/sync/trigger', (req, res) => {
  const mode = req.body?.mode === 'full' ? 'full' : 'incremental';
  if (!getSpotifyAuth()) {
    res.status(400).json({ error: 'Spotify is not connected.' });
    return;
  }
  if (getLiveSyncState().running) {
    res.status(409).json({ error: 'Sync is already running.', syncState: getLiveSyncState() });
    return;
  }

  runLikedSongsSync(mode).catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[sync] ${mode} sync failed: ${msg}`);
  });

  res.status(202).json({ ok: true, mode, syncState: getLiveSyncState() });
});

apiRouter.post('/enrichment/trigger', (req, res) => {
  if (getEnrichmentProgress().running) {
    res.status(409).json({
      error: 'Enrichment is already running.',
      enrichmentState: getEnrichmentProgress(),
    });
    return;
  }
  const limit = Number(req.body?.limit || 100);
  const force = Boolean(req.body?.force);

  runEnrichmentBatch({ limit, force }).catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[enrichment] batch failed: ${msg}`);
  });

  res.status(202).json({ ok: true, enrichmentState: getEnrichmentProgress() });
});

apiRouter.post('/enrichment/ai-usage/reset', (_req, res) => {
  const aiUsage = resetAiUsageStats();
  res.json({ ok: true, aiUsage });
});

apiRouter.post('/enrichment/stop', (_req, res) => {
  requestStopEnrichment();
  res.json({ ok: true });
});

apiRouter.post('/enrichment/repair-empty', async (_req, res) => {
  try {
    const result = await runRepairUntaggedTracks();
    res.json({ ok: true, ...result, enrichmentState: getEnrichmentProgress() });
  } catch (err) {
    res.status(409).json({
      error: err instanceof Error ? err.message : 'Repair untagged tracks failed.',
    });
  }
});

apiRouter.post('/enrichment/ai-tag', (req, res) => {
  if (getEnrichmentProgress().running) {
    res.status(409).json({
      error: 'Enrichment is already running.',
      enrichmentState: getEnrichmentProgress(),
    });
    return;
  }
  const settings = getEnrichmentSettings();
  if (settings.ai.provider === 'none') {
    res.status(400).json({
      error: 'Configure an AI provider (e.g. Google Gemini) in Settings first.',
    });
    return;
  }
  const limit = Number(req.body?.limit || 100);
  const force = Boolean(req.body?.force);

  runAiDeepTagBatch({ limit, force }).catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[enrichment] AI deep-tag batch failed: ${msg}`);
  });

  res.status(202).json({ ok: true, enrichmentState: getEnrichmentProgress() });
});

apiRouter.post('/enrichment/free-deep-scan', (req, res) => {
  if (getEnrichmentProgress().running) {
    res.status(409).json({
      error: 'Enrichment is already running.',
      enrichmentState: getEnrichmentProgress(),
    });
    return;
  }
  const limit = Number(req.body?.limit || 100);
  const force = Boolean(req.body?.force);
  runFreeDeepSonicScan({ limit, force }).catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[enrichment] Free BPM deep scan failed: ${msg}`);
  });
  res.status(202).json({ ok: true, enrichmentState: getEnrichmentProgress() });
});

apiRouter.post('/enrichment/ai-usage/reset', (_req, res) => {
  const aiUsage = resetAiUsageStats();
  res.json({ ok: true, aiUsage });
});

apiRouter.post('/enrichment/test-lastfm', async (req, res) => {
  const providedKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
  const apiKey = providedKey || getEnrichmentSettings().lastfmApiKey;
  const result = await testLastFmApiKey(apiKey);
  res.status(result.ok ? 200 : 400).json(result);
});

apiRouter.post('/enrichment/test-ai', async (req, res) => {
  const saved = getEnrichmentSettings().ai;
  const provider = (req.body?.provider || saved.provider) as AiProviderType;
  const apiKey =
    typeof req.body?.apiKey === 'string' && req.body.apiKey.trim()
      ? req.body.apiKey.trim()
      : saved.apiKey;
  const model =
    typeof req.body?.model === 'string' && req.body.model.trim()
      ? req.body.model.trim()
      : saved.model || getDefaultModelForProvider(provider);
  const baseUrl =
    typeof req.body?.baseUrl === 'string' && req.body.baseUrl.trim()
      ? req.body.baseUrl.trim()
      : saved.baseUrl;

  const result = await testAiProvider({ provider, apiKey, model, baseUrl });
  res.status(result.ok ? 200 : 400).json(result);
});

// --- Managed Playlists Hub & Rule Builder (v0.3.0 - v0.4.0) ---

apiRouter.get('/playlists', (req, res) => {
  const allTracks = getAllTracks();
  const managed = listManagedPlaylists().map((p) => formatManagedPlaylist(p, allTracks));
  const parseOptInt = (v: unknown): number | null | undefined => {
    if (v === undefined || v === '') return undefined;
    const n = Number(v);
    if (!Number.isFinite(n)) return undefined;
    return n <= 0 ? null : Math.floor(n);
  };
  const presets = buildPresetCatalog(allTracks, new Date(), {
    maxTracks: parseOptInt(req.query.maxTracks),
    maxTracksPerArtist: parseOptInt(req.query.maxPerArtist),
    minPopularity: parseOptInt(req.query.minPopularity),
  });
  res.json({ managed, presets });
});

apiRouter.post('/playlists/preview', (req, res) => {
  const body = req.body as {
    rule?: PlaylistRule;
    filters?: PlaylistCurationFilters;
    playlistId?: string;
    sampleLimit?: number;
  };

  if (!body.rule?.category) {
    res.status(400).json({ error: 'Rule is required for dry-run preview.' });
    return;
  }

  const allTracks = getAllTracks();
  const overrides = body.playlistId
    ? getPlaylistOverrides(body.playlistId).map((o) => ({
        trackId: o.track_id,
        action: o.action,
      }))
    : [];

  const result = evaluatePlaylistWithCuration(body.rule, allTracks, {
    filters: body.filters,
    overrides,
  });

  const sampleLimit = Math.min(100, Math.max(10, Number(body.sampleLimit || 30)));
  res.json({
    totalMatched: result.tracks.length,
    removedByVariants: result.removedByVariants,
    removedByDedup: result.removedByDedup,
    removedByArtistCap: result.removedByArtistCap,
    sampleTracks: result.tracks.slice(0, sampleLimit).map(formatTrackRow),
  });
});

apiRouter.post('/playlists', async (req, res) => {
  const body = req.body as {
    name?: string;
    description?: string;
    folder?: string;
    rule?: PlaylistRule;
    filters?: PlaylistCurationFilters;
    unlikeSync?: boolean;
    publicPlaylist?: boolean;
    refreshCadence?: 'live' | 'daily' | 'weekly' | 'dayparting';
    syncNow?: boolean;
  };

  if (!body.name?.trim() || !body.rule?.category) {
    res.status(400).json({ error: 'Playlist name and rule are required.' });
    return;
  }

  const created = createManagedPlaylist({
    id: crypto.randomUUID(),
    name: body.name.trim(),
    description: body.description?.trim() || '',
    category: body.rule.category,
    folder: body.folder?.trim() || '',
    ruleJson: JSON.stringify(body.rule),
    filtersJson: JSON.stringify(body.filters || {}),
    unlikeSync: Boolean(body.unlikeSync),
    publicPlaylist: Boolean(body.publicPlaylist),
    refreshCadence:
      body.refreshCadence ||
      (body.rule.category === 'randomized' ? body.rule.cadence || 'daily' : 'live'),
  });

  if (body.syncNow && getSpotifyAuth()) {
    try {
      await syncManagedPlaylist(created.id);
    } catch (err) {
      console.error(`[playlists] initial sync error for ${created.name}:`, err);
    }
  }

  const refreshed = getManagedPlaylistById(created.id)!;
  res.status(201).json({ ok: true, playlist: formatManagedPlaylist(refreshed, getAllTracks()) });
});

apiRouter.patch('/playlists/:id', (req, res) => {
  const body = req.body as {
    name?: string;
    description?: string;
    folder?: string;
    rule?: PlaylistRule;
    filters?: PlaylistCurationFilters;
    enabled?: boolean;
    unlikeSync?: boolean;
    publicPlaylist?: boolean;
    refreshCadence?: string;
  };

  const updated = updateManagedPlaylist(req.params.id, {
    name: body.name,
    description: body.description,
    folder: body.folder,
    ruleJson: body.rule ? JSON.stringify(body.rule) : undefined,
    filtersJson: body.filters ? JSON.stringify(body.filters) : undefined,
    enabled: body.enabled,
    unlikeSync: body.unlikeSync,
    publicPlaylist: body.publicPlaylist,
    refreshCadence: body.refreshCadence,
  });
  if (!updated) {
    res.status(404).json({ error: 'Managed playlist not found.' });
    return;
  }
  res.json({ ok: true, playlist: formatManagedPlaylist(updated, getAllTracks()) });
});

apiRouter.post('/playlists/apply-prefix', async (req, res) => {
  const prefix = typeof req.body?.prefix === 'string' ? req.body.prefix : '';
  try {
    const result = await applyPrefixToAllManagedPlaylists(prefix);
    res.json({ ok: true, prefix, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to apply prefix.' });
  }
});

apiRouter.get('/playlists/:id/cover-data', async (req, res) => {
  try {
    const data = await getPlaylistCoverData(req.params.id);
    res.json({ ok: true, cover: data });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to prepare cover data.' });
  }
});

apiRouter.post('/playlists/:id/cover', async (req, res) => {
  const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
  if (!imageBase64) {
    res.status(400).json({ error: 'imageBase64 is required.' });
    return;
  }
  try {
    const result = await pushPlaylistCoverToSpotify(req.params.id, imageBase64);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to upload cover.' });
  }
});

apiRouter.delete('/playlists/:id', async (req, res) => {
  const alsoDeleteOnSpotify =
    req.query.alsoDeleteOnSpotify === 'true' || req.query.alsoDeleteOnSpotify === '1';
  const existing = getManagedPlaylistById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Managed playlist not found.' });
    return;
  }

  let spotifyDeletedCount = 0;
  const spotifyErrors: string[] = [];
  if (alsoDeleteOnSpotify && getSpotifyAuth()) {
    const spotifyIds: string[] = JSON.parse(existing.spotify_playlist_ids_json || '[]');
    for (const spId of spotifyIds) {
      try {
        await unfollowSpotifyPlaylist(spId);
        spotifyDeletedCount += 1;
      } catch (err) {
        spotifyErrors.push(err instanceof Error ? err.message : String(err));
      }
    }
  }

  deleteManagedPlaylist(req.params.id);
  res.json({ ok: true, spotifyDeletedCount, spotifyErrors });
});

apiRouter.get('/playlists/:id/overrides', (req, res) => {
  const playlist = getManagedPlaylistById(req.params.id);
  if (!playlist) {
    res.status(404).json({ error: 'Managed playlist not found.' });
    return;
  }
  const overrides = getPlaylistOverrides(playlist.id).map((o) => {
    const track = getTrackById(o.track_id);
    return {
      trackId: o.track_id,
      action: o.action,
      createdAt: o.created_at,
      track: track ? formatTrackRow(track) : null,
    };
  });
  res.json({ overrides });
});

apiRouter.post('/playlists/:id/overrides', (req, res) => {
  const playlist = getManagedPlaylistById(req.params.id);
  if (!playlist) {
    res.status(404).json({ error: 'Managed playlist not found.' });
    return;
  }
  const trackId = typeof req.body?.trackId === 'string' ? req.body.trackId.trim() : '';
  const action = req.body?.action === 'pin' ? 'pin' : req.body?.action === 'exclude' ? 'exclude' : null;
  if (!trackId || !action) {
    res.status(400).json({ error: 'trackId and action ("pin" | "exclude") are required.' });
    return;
  }
  setPlaylistOverride(playlist.id, trackId, action);
  res.json({ ok: true });
});

apiRouter.delete('/playlists/:id/overrides/:trackId', (req, res) => {
  deletePlaylistOverride(req.params.id, req.params.trackId);
  res.json({ ok: true });
});

apiRouter.post('/playlists/:id/sync', async (req, res) => {
  try {
    const summary = await syncManagedPlaylist(req.params.id);
    const updated = getManagedPlaylistById(req.params.id)!;
    res.json({ ok: true, summary, playlist: formatManagedPlaylist(updated, getAllTracks()) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Playlist sync failed.' });
  }
});

apiRouter.post('/playlists/:id/infuse', async (req, res) => {
  const count = Math.min(30, Math.max(3, Number(req.body?.count || 10)));
  const customQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : undefined;
  const source =
    req.body?.source === 'ai'
      ? 'ai'
      : req.body?.source === 'dna'
      ? 'dna'
      : req.body?.source === 'both'
      ? 'both'
      : undefined;
  try {
    const result = await infuseManagedPlaylist(req.params.id, count, customQuery, source);
    const updated = getManagedPlaylistById(req.params.id)!;
    res.json({ ok: true, ...result, playlist: formatManagedPlaylist(updated, getAllTracks()) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Playlist infusion failed.' });
  }
});

apiRouter.post('/playlists/sync-all', async (_req, res) => {
  try {
    const result = await syncAllEnabledPlaylists();
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Sync all failed.' });
  }
});

// --- Full Backup & Restore (v0.4.0) ---

apiRouter.get('/backup/export', (req, res) => {
  const label = typeof req.query.label === 'string' ? req.query.label : undefined;
  const payload = createBackupPayload(label);
  const dateStr = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="spotilike-backup-${dateStr}.json"`);
  res.send(JSON.stringify(payload, null, 2));
});

apiRouter.post('/backup/restore', (req, res) => {
  const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
  const payload = req.body?.payload as SpotilikeBackupPayload | undefined;
  if (!payload) {
    res.status(400).json({ error: 'Backup payload is required.' });
    return;
  }
  try {
    const result = restoreBackupPayload(payload, mode);
    res.json({ ok: true, mode, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Restore failed.' });
  }
});

apiRouter.get('/backup/snapshots', (_req, res) => {
  res.json({ snapshots: listServerSnapshots() });
});

apiRouter.post('/backup/snapshots', (req, res) => {
  const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
  const created = saveServerSnapshot(label);
  res.status(201).json({ ok: true, snapshot: created });
});

apiRouter.post('/backup/snapshots/:filename/restore', (req, res) => {
  const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
  try {
    const payload = readServerSnapshot(req.params.filename);
    const result = restoreBackupPayload(payload, mode);
    res.json({ ok: true, mode, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Snapshot restore failed.' });
  }
});

apiRouter.delete('/backup/snapshots/:filename', (req, res) => {
  const ok = deleteServerSnapshot(req.params.filename);
  if (!ok) {
    res.status(404).json({ error: 'Snapshot not found.' });
    return;
  }
  res.json({ ok: true });
});

// --- Multi-Source Suggestions Engine & AI Playlist Concepts (v0.5.0) ---

function formatStaged(s: StagedSuggestionRecord) {
  return {
    id: s.id,
    targetPlaylistId: s.target_playlist_id,
    title: s.title,
    artist: s.artist,
    album: s.album,
    canonicalFp: s.canonical_fp,
    sources: JSON.parse(s.sources_json || '[]') as string[],
    score: s.score,
    popularity: s.popularity,
    bpm: s.bpm,
    previewUrl: s.preview_url,
    coverUrl: s.cover_url,
    isrc: s.isrc,
    reason: s.reason,
    checked: Boolean(s.checked),
    spotifyUri: s.spotify_uri,
    spotifyAlbum: s.spotify_album,
    createdAt: s.created_at,
  };
}

apiRouter.get('/suggestions/staged', (req, res) => {
  const targetPlaylistId =
    typeof req.query.targetPlaylistId === 'string' && req.query.targetPlaylistId.trim()
      ? req.query.targetPlaylistId.trim()
      : '__draft__';
  const items = listStagedSuggestions(targetPlaylistId).map(formatStaged);
  res.json({ targetPlaylistId, items, dismissals: listDismissals() });
});

apiRouter.post('/suggestions/generate', async (req, res) => {
  const body = req.body as {
    targetPlaylistId?: string;
    seedArtist?: string;
    seedGenre?: string;
    sources?: { deezer?: boolean; listenbrainz?: boolean; lastfm?: boolean; ai?: boolean };
    count?: number;
    similarity?: number;
    minPopularity?: number;
  };

  try {
    const items = await generateSuggestionsForTarget({
      targetPlaylistId: body.targetPlaylistId || '__draft__',
      seedArtist: body.seedArtist,
      seedGenre: body.seedGenre,
      sources: {
        deezer: body.sources?.deezer !== false,
        listenbrainz: body.sources?.listenbrainz !== false,
        lastfm: Boolean(body.sources?.lastfm),
        ai: Boolean(body.sources?.ai),
      },
      count: Number(body.count || 30),
      similarity: Number(body.similarity ?? 50),
      minPopularity: Number(body.minPopularity ?? 45),
    });
    res.json({ ok: true, items: items.map(formatStaged) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate suggestions.' });
  }
});

apiRouter.patch('/suggestions/staged/:id', (req, res) => {
  setStagedSuggestionChecked(req.params.id, Boolean(req.body?.checked));
  res.json({ ok: true });
});

apiRouter.post('/suggestions/staged/bulk-check', (req, res) => {
  const targetPlaylistId = String(req.body?.targetPlaylistId || '__draft__');
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  bulkSetStagedChecked(targetPlaylistId, ids, Boolean(req.body?.checked));
  res.json({ ok: true });
});

apiRouter.post('/suggestions/dismiss', (req, res) => {
  const kind = req.body?.kind === 'artist' ? 'artist' : 'track';
  const id = typeof req.body?.id === 'string' ? req.body.id : '';
  const targetPlaylistId = String(req.body?.targetPlaylistId || '__draft__');
  const label = String(req.body?.label || '').trim();
  const canonicalFp = String(req.body?.canonicalFp || '').trim();

  if (kind === 'artist' && label) {
    addDismissal(`artist:${normalizeArtistSimple(label)}`, 'artist', label);
    deleteStagedSuggestionsByArtist(targetPlaylistId, label);
  } else if (canonicalFp) {
    addDismissal(`track:${canonicalFp}`, 'track', label || canonicalFp);
    if (id) deleteStagedSuggestion(id);
  }
  res.json({ ok: true });
});

apiRouter.delete('/suggestions/dismiss/:key', (req, res) => {
  removeDismissal(decodeURIComponent(req.params.key));
  res.json({ ok: true });
});

apiRouter.post('/suggestions/push', async (req, res) => {
  try {
    const result = await pushCheckedSuggestionsToSpotify({
      targetPlaylistId: String(req.body?.targetPlaylistId || '__draft__'),
      newPlaylistName: typeof req.body?.newPlaylistName === 'string' ? req.body.newPlaylistName : undefined,
      preferCanonicalAlbum: req.body?.preferCanonicalAlbum !== false,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Push to Spotify failed.' });
  }
});

apiRouter.post('/suggestions/like', async (req, res) => {
  try {
    const result = await likeCheckedSuggestionsOnSpotify({
      targetPlaylistId: String(req.body?.targetPlaylistId || '__draft__'),
      ids: Array.isArray(req.body?.ids) ? req.body.ids.map(String) : undefined,
      preferCanonicalAlbum: req.body?.preferCanonicalAlbum !== false,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to save to Liked Songs.';
    const friendly = /403/.test(msg)
      ? 'Spotify returned 403 Forbidden — please reconnect Spotify once in Settings so Spotilike gets the new user-library-modify permission.'
      : msg;
    res.status(400).json({ error: friendly });
  }
});

// --- Library Analytics & Duplicate Edition Auditor (v0.6.0) ---

apiRouter.get('/analytics', (_req, res) => {
  const allTracks = getAllTracks();
  res.json({
    analytics: computeLibraryAnalytics(allTracks),
    recentLogs: getRecentSyncLogs(25),
  });
});

apiRouter.get('/auditor/duplicates', (req, res) => {
  const prefer =
    req.query.prefer === 'most_played'
      ? 'most_played'
      : req.query.prefer === 'earliest_liked'
      ? 'earliest_liked'
      : 'officialness';
  const allTracks = getAllTracks();
  const clusters = findDuplicateEditionClusters(allTracks, prefer);
  res.json({
    prefer,
    totalClusters: clusters.length,
    clusters,
  });
});

// --- Personal Play-Count Tracking & Streaming History Import (v1.1.0) ---

apiRouter.post('/play-history/poll', async (_req, res) => {
  try {
    const result = await pollRecentlyPlayedTracks();
    res.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to poll recently played.';
    const friendly = /403/.test(msg)
      ? 'Spotify returned 403 Forbidden — reconnect Spotify once in Settings so Spotilike gets the user-read-recently-played permission.'
      : msg;
    res.status(400).json({ error: friendly });
  }
});

apiRouter.post('/play-history/import', (req, res) => {
  const entries = req.body?.entries as RawSpotifyHistoryEntry[] | undefined;
  const minMsPlayed = Number(req.body?.minMsPlayed ?? 30_000);
  if (!Array.isArray(entries)) {
    res.status(400).json({ error: 'Expected JSON array of Spotify streaming history entries.' });
    return;
  }
  const result = importSpotifyStreamingHistory(entries, { minMsPlayed });
  res.json({ ok: true, ...result });
});

// --- Playlist Archiver, Album Completionist Radar & Set Math (v1.3.0) ---

apiRouter.get('/archives', (_req, res) => {
  const archives = listPlaylistArchives().map((a) => ({
    id: a.id,
    sourcePlaylistId: a.source_playlist_id,
    sourceName: a.source_name,
    archivePlaylistId: a.archive_playlist_id,
    archiveUrl: a.archive_playlist_id
      ? `https://open.spotify.com/playlist/${a.archive_playlist_id}`
      : null,
    archiveName: a.archive_name,
    cadence: a.cadence,
    enabled: Boolean(a.enabled),
    totalArchived: a.total_archived,
    lastSyncedAt: a.last_synced_at,
    lastError: a.last_error,
  }));
  res.json({ archives });
});

apiRouter.get('/archives/spotify-playlists', async (_req, res) => {
  try {
    if (!getSpotifyAuth()) {
      res.status(400).json({ error: 'Spotify is not connected.' });
      return;
    }
    const playlists = await fetchUserSpotifyPlaylists(50);
    res.json({ playlists });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to fetch Spotify playlists.',
    });
  }
});

apiRouter.post('/archives', async (req, res) => {
  const sourcePlaylistId = String(req.body?.sourcePlaylistId || '').trim();
  const sourceName = String(req.body?.sourceName || 'Spotify Playlist').trim();
  const archiveName = String(req.body?.archiveName || `${sourceName} (Archive)`).trim();
  const cadence = req.body?.cadence === 'daily' ? 'daily' : 'weekly';

  if (!sourcePlaylistId) {
    res.status(400).json({ error: 'sourcePlaylistId is required.' });
    return;
  }

  const created = createPlaylistArchive({
    id: crypto.randomUUID(),
    sourcePlaylistId,
    sourceName,
    archiveName,
    cadence,
  });

  if (req.body?.snapshotNow !== false && getSpotifyAuth()) {
    try {
      await runPlaylistArchiveSnapshot(created.id);
    } catch (err) {
      console.error(`[archiver] initial snapshot failed:`, err);
    }
  }

  res.status(201).json({ ok: true, archive: getArchiveById(created.id) });
});

apiRouter.post('/archives/:id/snapshot', async (req, res) => {
  try {
    const result = await runPlaylistArchiveSnapshot(req.params.id);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Snapshot failed.' });
  }
});

apiRouter.delete('/archives/:id', (req, res) => {
  deletePlaylistArchive(req.params.id);
  res.json({ ok: true });
});

apiRouter.get('/radar/albums', (req, res) => {
  const minLiked = Math.max(2, Math.min(15, Number(req.query.minLiked || 3)));
  const allTracks = getAllTracks();
  const albums = findAlbumCompletionCandidates(allTracks, minLiked);
  res.json({ total: albums.length, albums: albums.slice(0, 80) });
});

apiRouter.post('/radar/albums/scan', async (req, res) => {
  const artist = String(req.body?.artist || '').trim();
  const albumName = String(req.body?.albumName || '').trim();
  if (!artist || !albumName) {
    res.status(400).json({ error: 'artist and albumName are required.' });
    return;
  }
  try {
    const result = await scanMissingTracksForAlbum(artist, albumName, getAllTracks());
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Album scan failed.' });
  }
});

apiRouter.post('/radar/like-track', async (req, res) => {
  const title = String(req.body?.title || '').trim();
  const artist = String(req.body?.artist || '').trim();
  if (!title || !artist) {
    res.status(400).json({ error: 'title and artist are required.' });
    return;
  }
  try {
    const resolved = await resolveTrackToSpotify(title, artist, { preferCanonicalAlbum: true });
    if (!resolved) {
      res.status(404).json({ error: 'Could not find that track on Spotify.' });
      return;
    }
    const id = resolved.uri.replace(/^spotify:track:/, '');
    await saveTracksToLikedSongs([id]);
    res.json({ ok: true, trackName: resolved.trackName, albumName: resolved.albumName });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to like track.';
    res.status(400).json({
      error: /403/.test(msg)
        ? 'Spotify returned 403 — reconnect Spotify once in Settings for user-library-modify scope.'
        : msg,
    });
  }
});

apiRouter.post('/set-math/compare', (req, res) => {
  const setAKey = String(req.body?.setA || '__all_liked__');
  const setBKey = String(req.body?.setB || '__played_14d__');
  const allTracks = getAllTracks();
  const managed = listManagedPlaylists();

  const setA = resolveVirtualOrManagedSet(setAKey, allTracks, managed);
  const setB = resolveVirtualOrManagedSet(setBKey, allTracks, managed);
  const comparison = computeSetMath(setA.label, setA.tracks, setB.label, setB.tracks);

  res.json({
    ...comparison,
    aMinusB: comparison.aMinusB.slice(0, 60).map(formatTrackRow),
    overlap: comparison.overlap.slice(0, 60).map(formatTrackRow),
    bMinusA: comparison.bMinusA.slice(0, 60).map(formatTrackRow),
    union: comparison.union.slice(0, 60).map(formatTrackRow),
  });
});

apiRouter.post('/set-math/push', async (req, res) => {
  const setAKey = String(req.body?.setA || '__all_liked__');
  const setBKey = String(req.body?.setB || '__played_14d__');
  const op = String(req.body?.operation || 'a_minus_b');
  const name = String(req.body?.playlistName || 'Spotilike Set Math').trim();

  if (!getSpotifyAuth()) {
    res.status(400).json({ error: 'Spotify is not connected.' });
    return;
  }

  const allTracks = getAllTracks();
  const managed = listManagedPlaylists();
  const setA = resolveVirtualOrManagedSet(setAKey, allTracks, managed);
  const setB = resolveVirtualOrManagedSet(setBKey, allTracks, managed);
  const comp = computeSetMath(setA.label, setA.tracks, setB.label, setB.tracks);

  const chosen =
    op === 'overlap'
      ? comp.overlap
      : op === 'b_minus_a'
      ? comp.bMinusA
      : op === 'union'
      ? comp.union
      : comp.aMinusB;

  if (chosen.length === 0) {
    res.status(400).json({ error: 'Resulting set has 0 tracks.' });
    return;
  }

  try {
    const created = await createSpotifyPlaylist(
      name,
      `Created by Spotilike Set Math (${setA.label} vs ${setB.label}).`,
      false
    );
    await addTracksToSpotifyPlaylist(
      created.id,
      chosen.slice(0, 10000).map((t) => t.uri)
    );
    res.json({
      ok: true,
      pushedCount: Math.min(chosen.length, 10000),
      spotifyUrl: `https://open.spotify.com/playlist/${created.id}`,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to push set.' });
  }
});

apiRouter.get('/brain/graph', (req, res) => {
  const maxArtists = Number(req.query.maxArtists || 75);
  const focusRaw = String(req.query.focus || 'all');
  const focus: BrainFocus =
    focusRaw === 'genre' || focusRaw === 'mood' || focusRaw === 'decade' ? focusRaw : 'all';
  const graph = buildSonicBrainGraph(getAllTracks(), { maxArtists, focus });
  res.json({ ok: true, graph });
});

apiRouter.post('/brain/spawn-playlist', async (req, res) => {
  const kind = String(req.body?.kind || '') as BrainNodeKind;
  const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
  if (!['genre', 'mood', 'decade', 'artist'].includes(kind) || !label) {
    res.status(400).json({ error: 'Valid node kind and label are required.' });
    return;
  }

  const blueprint = buildPlaylistRuleFromBrainNode(kind, label);
  const created = createManagedPlaylist({
    id: crypto.randomUUID(),
    name: blueprint.name,
    description: blueprint.description,
    category: blueprint.rule.category,
    folder: 'Sonic Brain',
    ruleJson: JSON.stringify(blueprint.rule),
    filtersJson: JSON.stringify({
      dedupAlternateVersions: true,
      sortMode: 'interleave_artists',
    }),
    refreshCadence: 'live',
  });

  if (getSpotifyAuth()) {
    try {
      await syncManagedPlaylist(created.id);
    } catch (err) {
      console.error('[brain] initial spawn sync error:', err);
    }
  }

  const refreshed = getManagedPlaylistById(created.id)!;
  res.status(201).json({ ok: true, playlist: formatManagedPlaylist(refreshed, getAllTracks()) });
});

apiRouter.post('/healer/scan', async (req, res) => {
  const maxTracks = Math.min(2500, Math.max(50, Number(req.body?.maxTracks || 500)));
  try {
    const result = await scanLibraryHealth(maxTracks);
    res.json({ ok: true, scan: result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Library health scan failed.' });
  }
});

apiRouter.post('/healer/heal', async (req, res) => {
  const pairs = Array.isArray(req.body?.pairs)
    ? req.body.pairs
        .map((p: { oldTrackId?: unknown; newTrackId?: unknown }) => ({
          oldTrackId: String(p?.oldTrackId || ''),
          newTrackId: String(p?.newTrackId || ''),
        }))
        .filter((p: { oldTrackId: string; newTrackId: string }) => p.oldTrackId && p.newTrackId)
    : [];

  if (pairs.length === 0) {
    res.status(400).json({ error: 'pairs array of { oldTrackId, newTrackId } is required.' });
    return;
  }

  try {
    const result = await healTracks(pairs);
    void runLikedSongsSync('incremental').catch(() => {});
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Track healing failed.' });
  }
});

apiRouter.post('/auditor/consolidate', async (req, res) => {
  const removeIds = Array.isArray(req.body?.removeTrackIds)
    ? req.body.removeTrackIds.map(String).filter(Boolean)
    : [];
  const keepTrackId =
    typeof req.body?.keepTrackId === 'string' ? req.body.keepTrackId.trim() : null;
  const keepTrackName =
    typeof req.body?.keepTrackName === 'string' ? req.body.keepTrackName.trim() : '';
  const alsoUnlikeOnSpotify = req.body?.alsoUnlikeOnSpotify !== false;

  if (removeIds.length === 0) {
    res.status(400).json({ error: 'removeTrackIds is required.' });
    return;
  }

  try {
    if (alsoUnlikeOnSpotify && getSpotifyAuth()) {
      await removeTracksFromLikedSongs(removeIds);
    }
    const db = getDb();
    const stmt = db.prepare('DELETE FROM tracks WHERE id = ?');
    for (const id of removeIds) {
      const existing = getTrackById(id, db);
      if (existing) {
        recordDedupHistory(
          {
            id: crypto.randomUUID(),
            track: existing,
            keptTrackId: keepTrackId,
            keptTrackName: keepTrackName,
          },
          db
        );
      }
      stmt.run(id);
    }
    res.json({ ok: true, removedCount: removeIds.length });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Consolidation failed.';
    const friendly = /403/.test(msg)
      ? 'Spotify returned 403 Forbidden — please reconnect Spotify once in Settings so Spotilike gets the user-library-modify permission.'
      : msg;
    res.status(400).json({ error: friendly });
  }
});

apiRouter.get('/auditor/history', (_req, res) => {
  const rows = listDedupHistory(200);
  const items = rows.map((r) => {
    const track = JSON.parse(r.track_json) as TrackRecord;
    return {
      id: r.id,
      trackId: r.track_id,
      name: track.name,
      primaryArtist: track.primary_artist,
      albumName: track.album_name,
      albumImageUrl: track.album_image_url,
      releaseYear: track.release_year,
      addedAt: track.added_at,
      playCount: track.play_count || 0,
      externalUrl: track.external_url || `https://open.spotify.com/track/${track.id}`,
      keptTrackId: r.kept_track_id,
      keptTrackName: r.kept_track_name,
      removedAt: r.removed_at,
      undoneAt: r.undone_at,
    };
  });
  res.json({ items });
});

apiRouter.post('/auditor/history/:id/undo', async (req, res) => {
  const entry = getDedupHistoryById(req.params.id);
  if (!entry) {
    res.status(404).json({ error: 'History entry not found.' });
    return;
  }
  if (entry.undone_at) {
    res.json({ ok: true, alreadyUndone: true });
    return;
  }

  try {
    const track = JSON.parse(entry.track_json) as TrackRecord;
    if (getSpotifyAuth()) {
      await saveTracksToLikedSongs([track.id]);
    }
    restoreFullTrackRecord(track);
    markDedupHistoryUndone(entry.id);
    res.json({ ok: true, trackName: track.name, albumName: track.album_name });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to undo deduplication.',
    });
  }
});

apiRouter.post('/dna/scan', async (req, res) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  const depth = req.body?.depth === 'deep' ? 'deep' : 'quick';
  const rotationOffset = Math.max(0, Number(req.body?.rotationOffset || 0));
  const hideUnofficialCovers = req.body?.hideUnofficialCovers !== false;
  const sources = {
    deezer: req.body?.sources?.deezer !== false,
    listenbrainz: req.body?.sources?.listenbrainz !== false,
    spotify: req.body?.sources?.spotify !== false,
  };

  if (!query) {
    res.status(400).json({ error: 'query is required.' });
    return;
  }

  try {
    const report = await runPublicPlaylistDnaScan(query, getAllTracks(), {
      sources,
      depth,
      rotationOffset,
      hideUnofficialCovers,
    });
    res.json({ ok: true, report });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Playlist DNA scan failed.',
    });
  }
});

apiRouter.post('/dna/stage-to-discover', (req, res) => {
  const targetPlaylistId =
    typeof req.body?.targetPlaylistId === 'string' && req.body.targetPlaylistId.trim()
      ? req.body.targetPlaylistId.trim()
      : '__draft__';
  const items = Array.isArray(req.body?.items)
    ? (req.body.items as Array<{
        fingerprint?: string;
        title?: string;
        artist?: string;
        album?: string;
        sources?: string[];
        playlistHits?: number;
        popularity?: number;
        bpm?: number | null;
        previewUrl?: string | null;
        coverUrl?: string | null;
      }>)
    : [];

  if (items.length === 0) {
    res.status(400).json({ error: 'No discovery tracks provided.' });
    return;
  }

  const records: StagedSuggestionRecord[] = items
    .filter((i) => i.title && i.artist)
    .slice(0, 60)
    .map((i) => ({
      id: crypto.randomUUID(),
      target_playlist_id: targetPlaylistId,
      title: String(i.title),
      artist: String(i.artist),
      album: String(i.album || ''),
      canonical_fp:
        String(i.fingerprint || `${String(i.title).toLowerCase()}::${String(i.artist).toLowerCase()}`),
      sources_json: JSON.stringify(i.sources || ['deezer']),
      score: Math.min(100, 55 + (i.playlistHits || 1) * 12),
      popularity: Number(i.popularity || 50),
      bpm: i.bpm ?? null,
      preview_url: i.previewUrl ?? null,
      cover_url: i.coverUrl ?? null,
      isrc: null,
      reason: `Crowd consensus (${i.playlistHits || 1} public playlists)`,
      checked: 1,
      spotify_uri: null,
      spotify_album: null,
      created_at: new Date().toISOString(),
    }));

  replaceStagedSuggestions(targetPlaylistId, records);
  res.json({ ok: true, stagedCount: records.length, targetPlaylistId });
});

apiRouter.post('/dna/create-playlist', async (req, res) => {
  if (!getSpotifyAuth()) {
    res.status(400).json({ error: 'Connect Spotify first to create playlists.' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : name;
  const mode: 'likes_only' | 'hybrid' | 'all_new' =
    req.body?.mode === 'all_new'
      ? 'all_new'
      : req.body?.mode === 'hybrid'
      ? 'hybrid'
      : 'likes_only';
  const limit = Math.min(100, Math.max(10, Number(req.body?.limit || 40)));
  const libraryUris = Array.isArray(req.body?.libraryUris)
    ? req.body.libraryUris.map(String).filter(Boolean)
    : [];
  const newTracks = Array.isArray(req.body?.newTracks)
    ? (req.body.newTracks as Array<{ title: string; artist: string; spotifyUri?: string }>)
    : [];

  if (!name) {
    res.status(400).json({ error: 'Playlist name is required.' });
    return;
  }

  try {
    const finalUris: string[] = [];
    const seen = new Set<string>();
    const pushUri = (uri?: string | null) => {
      if (!uri || seen.has(uri)) return;
      seen.add(uri);
      finalUris.push(uri);
    };

    const resolveNewBatch = async (
      candidates: Array<{ title: string; artist: string; spotifyUri?: string }>,
      targetCount: number
    ) => {
      const resolved: string[] = [];
      for (const c of candidates) {
        if (resolved.length >= targetCount) break;
        if (c.spotifyUri) {
          resolved.push(c.spotifyUri);
          continue;
        }
        try {
          const hit = await resolveTrackToSpotify(c.title, c.artist, {
            preferCanonicalAlbum: true,
          });
          if (hit?.uri) resolved.push(hit.uri);
        } catch {
          // skip unresolved track
        }
      }
      return resolved;
    };

    if (mode === 'likes_only') {
      for (const u of libraryUris.slice(0, limit)) pushUri(u);
    } else if (mode === 'all_new') {
      const resolved = await resolveNewBatch(newTracks, limit);
      for (const u of resolved) pushUri(u);
    } else {
      // Hybrid: 50/50 interleaved blend of matched Liked Songs + resolved new crowd favorites
      const half = Math.ceil(limit / 2);
      const ownedSlice = libraryUris.slice(0, half);
      const neededNew = Math.max(1, limit - ownedSlice.length);
      const resolvedNew = await resolveNewBatch(newTracks, neededNew);
      const maxLen = Math.max(ownedSlice.length, resolvedNew.length);
      for (let i = 0; i < maxLen; i++) {
        if (ownedSlice[i]) pushUri(ownedSlice[i]);
        if (resolvedNew[i]) pushUri(resolvedNew[i]);
      }
    }

    if (finalUris.length === 0) {
      res.status(400).json({ error: 'No playable Spotify tracks could be matched for this mode.' });
      return;
    }

    const prefix = getSetting('playlist_name_prefix') || '';
    const spotifyTitle = formatSpotifyPlaylistTitle(name, 0, prefix);
    const modeLabel =
      mode === 'all_new'
        ? '100% New Crowd Discoveries'
        : mode === 'hybrid'
        ? 'Hybrid (Your Likes + Crowd Favorites)'
        : 'Your Liked Songs Matched via Public Playlist DNA';

    const created = await createSpotifyPlaylist(
      spotifyTitle,
      `Curated by Spotilike Playlist DNA for "${query}" (${modeLabel}).`,
      false
    );
    await addTracksToSpotifyPlaylist(created.id, finalUris.slice(0, limit));

    res.status(201).json({
      ok: true,
      mode,
      trackCount: Math.min(finalUris.length, limit),
      spotifyPlaylistId: created.id,
      spotifyUrl: `https://open.spotify.com/playlist/${created.id}`,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to create playlist from DNA.',
    });
  }
});

apiRouter.post('/suggestions/ai-concepts', async (req, res) => {
  try {
    const settings = getEnrichmentSettings();
    const allTracks = getAllTracks();
    const count = Math.min(10, Math.max(3, Number(req.body?.count || 6)));
    const concepts = await generateAiPlaylistConcepts(settings.ai, allTracks, count);
    const enrichedConcepts = concepts.map((c) => {
      const matched = evaluatePlaylistWithCuration(
        { category: 'combination', groups: c.groups },
        allTracks
      ).tracks.length;
      return { ...c, localMatchCount: matched };
    });
    res.json({ ok: true, concepts: enrichedConcepts });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to generate AI playlist concepts.',
    });
  }
});

apiRouter.post('/suggestions/ai-prompt-playlist', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'Please describe the vibe, time, place, or scenario.' });
    return;
  }
  try {
    const settings = getEnrichmentSettings();
    const allTracks = getAllTracks();
    const concept = await generatePlaylistFromPrompt(settings.ai, allTracks, prompt);
    const matched = evaluatePlaylistWithCuration(
      { category: 'combination', groups: concept.groups },
      allTracks
    ).tracks.length;
    res.json({ ok: true, concept: { ...concept, localMatchCount: matched } });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to generate playlist from prompt.',
    });
  }
});

// --- Library Explorer ---

apiRouter.get('/library', (req, res) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const decade = typeof req.query.decade === 'string' ? req.query.decade.trim() : '';
  const genre = typeof req.query.genre === 'string' ? req.query.genre.trim() : '';
  const mood = typeof req.query.mood === 'string' ? req.query.mood.trim() : '';
  const nationality =
    typeof req.query.nationality === 'string' ? req.query.nationality.trim() : '';
  const enriched = typeof req.query.enriched === 'string' ? req.query.enriched.trim() : '';
  const orphansOnly = req.query.orphans === '1' || req.query.orphans === 'true';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'added_desc';
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));
  const offset = (page - 1) * limit;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (q) {
    whereClauses.push(
      '(name LIKE ? OR primary_artist LIKE ? OR album_name LIKE ? OR genres_json LIKE ? OR subgenres_json LIKE ? OR moods_json LIKE ? OR vibes_json LIKE ? OR musical_key LIKE ?)'
    );
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like, like, like);
  }
  if (decade) {
    whereClauses.push('decade = ?');
    params.push(decade);
  }
  if (genre) {
    whereClauses.push('genres_json LIKE ?');
    params.push(`%"${genre}"%`);
  }
  if (mood) {
    whereClauses.push('moods_json LIKE ?');
    params.push(`%"${mood}"%`);
  }
  if (nationality) {
    whereClauses.push('nationality = ?');
    params.push(nationality);
  }
  if (enriched === 'enriched') {
    whereClauses.push('enriched_at IS NOT NULL');
  } else if (enriched === 'pending') {
    whereClauses.push('enriched_at IS NULL');
  }

  let orphanIds: Set<string> | null = null;
  if (orphansOnly) {
    orphanIds = findOrphanTrackIds(getAllTracks(db), listManagedPlaylists(db));
  }

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const orderByMap: Record<string, string> = {
    added_desc: 'added_at DESC',
    added_asc: 'added_at ASC',
    year_desc: 'release_year DESC, added_at DESC',
    year_asc: 'release_year ASC, added_at DESC',
    title_asc: 'name COLLATE NOCASE ASC',
    plays_desc: 'play_count DESC, added_at DESC',
    plays_asc: 'play_count ASC, added_at DESC',
    bpm_desc: 'COALESCE(bpm, 0) DESC, added_at DESC',
    bpm_asc: 'COALESCE(bpm, 999) ASC, added_at DESC',
    arousal_desc: 'COALESCE(arousal, -1) DESC, added_at DESC',
    arousal_asc: 'COALESCE(arousal, 2) ASC, added_at DESC',
    valence_desc: 'COALESCE(valence, -2) DESC, added_at DESC',
    valence_asc: 'COALESCE(valence, 2) ASC, added_at DESC',
  };
  const orderBy = orderByMap[sort] || orderByMap.added_desc;

  let total = 0;
  let rows: TrackRecord[] = [];
  if (orphanIds) {
    const allFiltered = db
      .prepare(`SELECT * FROM tracks ${whereSql} ORDER BY ${orderBy}`)
      .all(...params) as unknown as TrackRecord[];
    const matchingOrphans = allFiltered.filter((r) => orphanIds!.has(r.id));
    total = matchingOrphans.length;
    rows = matchingOrphans.slice(offset, offset + limit);
  } else {
    const countRow = db
      .prepare(`SELECT COUNT(*) AS count FROM tracks ${whereSql}`)
      .get(...params) as { count: number };
    total = countRow.count;
    rows = db
      .prepare(`SELECT * FROM tracks ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
      .all(...params, limit, offset) as unknown as TrackRecord[];
  }

  const decades = db
    .prepare(
      `SELECT decade, COUNT(*) AS count FROM tracks WHERE decade IS NOT NULL GROUP BY decade ORDER BY decade DESC`
    )
    .all() as Array<{ decade: string; count: number }>;

  const nationalities = db
    .prepare(
      `SELECT nationality, COUNT(*) AS count FROM tracks WHERE nationality IS NOT NULL GROUP BY nationality ORDER BY count DESC LIMIT 40`
    )
    .all() as Array<{ nationality: string; count: number }>;

  res.json({
    total,
    page,
    limit,
    decades,
    nationalities,
    items: rows.map(formatTrackRow),
  });
});

apiRouter.put('/library/:id/tags', (req, res) => {
  const id = req.params.id;
  const existing = getTrackById(id);
  if (!existing) {
    res.status(404).json({ error: 'Track not found.' });
    return;
  }

  const body = req.body as {
    genres?: string[];
    subgenres?: string[];
    moods?: string[];
    vibes?: string[];
    nationality?: string | null;
  };

  const prevSources = JSON.parse(existing.enrichment_sources_json || '[]') as string[];
  updateTrackEnrichment(id, {
    genres: Array.isArray(body.genres)
      ? uniqueStrings(body.genres, 10)
      : JSON.parse(existing.genres_json || '[]'),
    subgenres: Array.isArray(body.subgenres)
      ? uniqueStrings(body.subgenres, 12)
      : JSON.parse(existing.subgenres_json || '[]'),
    moods: Array.isArray(body.moods)
      ? uniqueStrings(body.moods, 6)
      : JSON.parse(existing.moods_json || '[]'),
    vibes: Array.isArray(body.vibes)
      ? uniqueStrings(body.vibes, 10)
      : JSON.parse(existing.vibes_json || '[]'),
    nationality:
      body.nationality !== undefined
        ? body.nationality && body.nationality.trim()
          ? body.nationality.trim()
          : null
        : existing.nationality,
    sources: uniqueStrings([...prevSources, 'manual'], 6),
    error: null,
    manualOverride: true,
  });

  const updated = getTrackById(id)!;
  res.json({ ok: true, track: formatTrackRow(updated) });
});

apiRouter.post('/library/:id/enrich', async (req, res) => {
  try {
    const updated = await enrichSingleTrackById(req.params.id);
    if (!updated) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    res.json({ ok: true, track: formatTrackRow(updated) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Enrichment failed.' });
  }
});

// --- Rapid-Fire Triage 30s Preview Resolver (Deezer public search with in-memory cache) ---
const triagePreviewCache = new Map<string, string | null>();

apiRouter.get('/triage/preview', async (req, res) => {
  const artist = String(req.query.artist || '').trim();
  const title = String(req.query.title || '').trim();
  if (!artist && !title) {
    res.json({ previewUrl: null });
    return;
  }

  const key = `${artist.toLowerCase()}::${title.toLowerCase()}`;
  if (triagePreviewCache.has(key)) {
    res.json({ previewUrl: triagePreviewCache.get(key) || null });
    return;
  }

  try {
    const cleanTitle = title.replace(/\s*[-–]\s*(remaster|live|deluxe|radio edit).*$/i, '').trim();
    const q = encodeURIComponent(`artist:"${artist}" track:"${cleanTitle}"`);
    const r = await fetch(`https://api.deezer.com/search?q=${q}&limit=3`);
    if (!r.ok) {
      res.json({ previewUrl: null });
      return;
    }
    const data = (await r.json()) as { data?: Array<{ preview?: string }> };
    let previewUrl = data.data?.find((d) => d.preview)?.preview || null;

    if (!previewUrl) {
      const q2 = encodeURIComponent(`${artist} ${cleanTitle}`);
      const r2 = await fetch(`https://api.deezer.com/search?q=${q2}&limit=3`);
      if (r2.ok) {
        const d2 = (await r2.json()) as { data?: Array<{ preview?: string }> };
        previewUrl = d2.data?.find((d) => d.preview)?.preview || null;
      }
    }

    if (triagePreviewCache.size > 500) triagePreviewCache.clear();
    triagePreviewCache.set(key, previewUrl);
    res.json({ previewUrl });
  } catch {
    res.json({ previewUrl: null });
  }
});

// --- Visual Studio APIs (v2.2.0: World Sound Map + Vinyl Crate & Mosaic Wall) ---

apiRouter.get('/visual/world', (_req, res) => {
  const allTracks = getAllTracks();
  res.json(buildWorldMapData(allTracks));
});

apiRouter.get('/visual/crate', (req, res) => {
  const limit = Math.min(400, Math.max(20, Number(req.query.limit || 220)));
  const allTracks = getAllTracks();
  res.json({ albums: buildVinylCrateData(allTracks, limit) });
});

apiRouter.get('/visual/mood-radar', (_req, res) => {
  const allTracks = getAllTracks();
  const points = allTracks.map((t) => {
    const dna = getTrackSonicDna(t);
    return {
      id: t.id,
      name: t.name,
      artist: t.primary_artist,
      albumImageUrl: t.album_image_url,
      year: t.release_year,
      valence: dna.valence,
      arousal: dna.arousal,
      bpm: dna.bpm,
      camelotKey: dna.camelotKey,
      aiMeasured: (t.enrichment_sources_json || '').includes('ai_dna'),
      genres: JSON.parse(t.genres_json || '[]') as string[],
      moods: JSON.parse(t.moods_json || '[]') as string[],
      vibes: JSON.parse(t.vibes_json || '[]') as string[],
    };
  });
  res.json({ total: points.length, points });
});

// --- Spotify-Style Managed Playlist Inspector (v2.3.0) ---

apiRouter.get('/playlists/:id/tracks', async (req, res) => {
  const existing = getManagedPlaylistById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Managed playlist not found.' });
    return;
  }
  const spotifyIds = JSON.parse(existing.spotify_playlist_ids_json || '[]') as string[];
  const targetSpotifyId = spotifyIds[0];
  if (!targetSpotifyId) {
    res.json({
      playlist: formatManagedPlaylist(existing),
      tracks: [],
      totalCount: 0,
      newCount: 0,
      likedCount: 0,
    });
    return;
  }

  try {
    const remoteTracks = await fetchPlaylistTracksDetailed(targetSpotifyId);
    const localTracks = getAllTracks();
    const localById = new Map<string, TrackRecord>();
    const localByFp = new Map<string, TrackRecord>();
    for (const lt of localTracks) {
      localById.set(lt.id, lt);
      localByFp.set(canonicalTrackFingerprint(lt), lt);
    }

    let newCount = 0;
    let likedCount = 0;
    const items = remoteTracks.map((rt, idx) => {
      const fp = canonicalTrackFingerprint({ name: rt.name, primary_artist: rt.primaryArtist });
      const local = localById.get(rt.id) || localByFp.get(fp) || null;
      const inMasterList = Boolean(local);
      if (inMasterList) likedCount += 1;
      else newCount += 1;

      return {
        position: idx + 1,
        id: rt.id,
        uri: rt.uri,
        name: rt.name,
        artists: rt.artists,
        primaryArtist: rt.primaryArtist,
        albumName: rt.albumName,
        albumImageUrl: rt.albumImageUrl,
        releaseYear: rt.releaseYear,
        durationMs: rt.durationMs,
        externalUrl: rt.externalUrl,
        addedAt: rt.addedAt,
        inMasterList,
        localTrackId: local?.id || null,
        genres: local ? (JSON.parse(local.genres_json || '[]') as string[]) : [],
        subgenres: local ? (JSON.parse(local.subgenres_json || '[]') as string[]) : [],
        moods: local ? (JSON.parse(local.moods_json || '[]') as string[]) : [],
        vibes: local ? (JSON.parse(local.vibes_json || '[]') as string[]) : [],
        playCount: local?.play_count || 0,
      };
    });

    res.json({
      playlist: formatManagedPlaylist(existing),
      tracks: items,
      totalCount: items.length,
      newCount,
      likedCount,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to load Spotify playlist tracks.',
    });
  }
});

apiRouter.post('/playlists/:id/tracks/master-list', async (req, res) => {
  const action = req.body?.action === 'unlike' ? 'unlike' : 'like';
  const trackIds = Array.isArray(req.body?.trackIds)
    ? (req.body.trackIds as unknown[]).map(String).filter(Boolean)
    : [];

  if (trackIds.length === 0) {
    res.status(400).json({ error: 'Select at least one track.' });
    return;
  }
  if (!getSpotifyAuth()) {
    res.status(400).json({ error: 'Spotify is not connected.' });
    return;
  }

  try {
    if (action === 'like') {
      await saveTracksToLikedSongs(trackIds);
      // Background incremental sync imports new likes, auto-enriches them (incl. AI tags if enabled), and updates ALL live playlists!
      if (!getLiveSyncState().running) {
        runLikedSongsSync('incremental').catch((err) => {
          console.error('[inspector] post-like sync failed:', err);
        });
      }
      res.json({
        ok: true,
        action: 'like',
        count: trackIds.length,
        message: `Added ${trackIds.length} track${trackIds.length === 1 ? '' : 's'} to your Liked Songs Master List — syncing, enriching & updating all live playlists!`,
      });
    } else {
      await removeTracksFromLikedSongs(trackIds);
      const db = getDb();
      const delTrack = db.prepare('DELETE FROM tracks WHERE id = ?');
      const delOverride = db.prepare('DELETE FROM playlist_track_overrides WHERE track_id = ?');
      for (const tid of trackIds) {
        delTrack.run(tid);
        delOverride.run(tid);
      }
      syncAllEnabledPlaylists('live').catch((err) => {
        console.error('[inspector] post-unlike playlist sync failed:', err);
      });
      res.json({
        ok: true,
        action: 'unlike',
        count: trackIds.length,
        message: `Removed ${trackIds.length} track${trackIds.length === 1 ? '' : 's'} from your Liked Songs Master List and updating live playlists!`,
      });
    }
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Master list update failed.',
    });
  }
});

apiRouter.post('/playlists/:id/tracks/remove', async (req, res) => {
  const existing = getManagedPlaylistById(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Managed playlist not found.' });
    return;
  }
  const uris = Array.isArray(req.body?.uris)
    ? (req.body.uris as unknown[]).map(String).filter(Boolean)
    : [];
  const spotifyIds = JSON.parse(existing.spotify_playlist_ids_json || '[]') as string[];
  const targetSpotifyId = spotifyIds[0];

  if (!targetSpotifyId || uris.length === 0) {
    res.status(400).json({ error: 'Playlist or tracks missing.' });
    return;
  }

  try {
    await removeTracksFromSpotifyPlaylist(targetSpotifyId, uris);
    res.json({ ok: true, removedCount: uris.length });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to remove tracks from playlist.',
    });
  }
});

// --- Progressive Cascade Inject Songs Preview & Commit (v2.8.0) ---

apiRouter.post('/playlists/:id/inject/preview', async (req, res) => {
  try {
    const count = Number(req.body?.count || 10);
    const query = typeof req.body?.query === 'string' ? req.body.query : undefined;
    const stage1Source =
      req.body?.stage1Source === 'ai' || req.body?.stage1Source === 'both'
        ? req.body.stage1Source
        : 'free';
    const stage2Verify = req.body?.stage2Verify === 'ai_deep' ? 'ai_deep' : 'free';
    const result = await previewCascadeInject(req.params.id, {
      count,
      query,
      stage1Source,
      stage2Verify,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to preview injected songs.',
    });
  }
});

apiRouter.post('/playlists/:id/inject/commit', async (req, res) => {
  const tracks = Array.isArray(req.body?.tracks)
    ? (req.body.tracks as Array<{ title?: string; artist?: string }>)
        .filter((t) => t?.title && t?.artist)
        .map((t) => ({ title: String(t.title), artist: String(t.artist) }))
    : [];
  if (tracks.length === 0) {
    res.status(400).json({ error: 'Select at least one track to inject.' });
    return;
  }
  try {
    const result = await commitInjectedCandidates(req.params.id, tracks);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to inject tracks into Spotify playlist.',
    });
  }
});

// --- Sonic Octagon Pure-New Discovery Generator (v2.5.0) ---

apiRouter.post('/suggestions/octagon-discover', async (req, res) => {
  const label = String(req.body?.label || 'Sonic Zone').trim();
  const valence = Number(req.body?.valence ?? 0);
  const arousal = Number(req.body?.arousal ?? 0.5);
  const targetBpm = Number(req.body?.targetBpm ?? 110);
  const count = Math.min(60, Math.max(10, Number(req.body?.count || 30)));
  const maxPerArtist = Math.min(6, Math.max(0, Number(req.body?.maxPerArtist ?? 2)));
  const minPopularity = Math.min(80, Math.max(0, Number(req.body?.minPopularity ?? 35)));
  const createPlaylist = Boolean(req.body?.createSpotifyPlaylist);
  const playlistName = String(req.body?.playlistName || `${label} Discoveries`).trim();

  try {
    const allTracks = getAllTracks();
    const ownedFps = new Set(allTracks.map((t) => canonicalTrackFingerprint(t)));
    const ownedTitles = new Set(
      allTracks.map((t) => canonicalTrackFingerprint(t).split('::')[0] || '').filter((x) => x.length >= 5)
    );

    // Pick the 25 closest library tracks to this exact (Valence, Arousal) zone as taste seeds
    const seeds = [...allTracks]
      .sort((a, b) => {
        const da = getTrackSonicDna(a);
        const db = getTrackSonicDna(b);
        const distA = Math.hypot((da.valence - valence) / 2, da.arousal - arousal);
        const distB = Math.hypot((db.valence - valence) / 2, db.arousal - arousal);
        return distA - distB;
      })
      .slice(0, 25);

    const enrichSettings = getEnrichmentSettings();
    const candidates: Array<{ title: string; artist: string; reason: string; source: string; previewUrl: string | null; coverUrl: string | null; popularity: number; bpm: number | null }> = [];
    const seen = new Set<string>();
    const artistCounts = new Map<string, number>();

    const pushCandidate = (c: {
      title: string;
      artist: string;
      reason: string;
      source: string;
      previewUrl?: string | null;
      coverUrl?: string | null;
      popularity?: number;
      bpm?: number | null;
    }) => {
      const fp = canonicalTrackFingerprint({ name: c.title, primary_artist: c.artist });
      const titleKey = fp.split('::')[0] || '';
      if (seen.has(fp) || ownedFps.has(fp) || (titleKey.length >= 5 && ownedTitles.has(titleKey))) return;
      const artKey = normalizeArtistSimple(c.artist);
      const artSeen = artistCounts.get(artKey) || 0;
      if (maxPerArtist > 0 && artSeen >= maxPerArtist) return;
      seen.add(fp);
      artistCounts.set(artKey, artSeen + 1);
      candidates.push({
        title: c.title,
        artist: c.artist,
        reason: c.reason,
        source: c.source,
        previewUrl: c.previewUrl ?? null,
        coverUrl: c.coverUrl ?? null,
        popularity: c.popularity ?? 50,
        bpm: c.bpm ?? targetBpm,
      });
    };

    // 1. AI Curator (when configured)
    if (enrichSettings.ai.provider !== 'none') {
      try {
        const { suggestTracksWithAi } = await import('../suggestions/aiCurator.js');
        const aiHits = await suggestTracksWithAi(
          enrichSettings.ai,
          seeds,
          Math.min(40, count + 10),
          minPopularity,
          {
            name: label,
            description: `Target Sonic DNA: Valence ${valence} (-1 dark to +1 bright), Arousal ${arousal} (0 calm to 1 intense), ~${targetBpm} BPM.`,
          }
        );
        for (const h of aiHits) {
          pushCandidate({
            title: h.title,
            artist: h.artist,
            reason: h.reason || `${label} (~${targetBpm} BPM)`,
            source: 'ai',
          });
        }
      } catch {
        // non-fatal, fall through to DNA
      }
    }

    // 2. Public Playlist DNA fallback/blend
    if (candidates.length < count) {
      const report = await runPublicPlaylistDnaScan(label, allTracks, {
        sources: { deezer: true, listenbrainz: true, spotify: false },
        depth: 'quick',
        hideUnofficialCovers: true,
      });
      for (const d of report.newDiscoveries) {
        if (candidates.length >= count + 10) break;
        pushCandidate({
          title: d.title,
          artist: d.artist,
          reason: `Crowd DNA: ${label}`,
          source: 'dna',
          previewUrl: d.previewUrl,
          coverUrl: d.coverUrl,
          popularity: 60,
          bpm: d.bpm,
        });
      }
    }

    const finalPicks = candidates.slice(0, count);

    if (createPlaylist) {
      if (!getSpotifyAuth()) {
        res.status(400).json({ error: 'Spotify is not connected.' });
        return;
      }
      const uris: string[] = [];
      for (const pick of finalPicks) {
        try {
          const hit = await resolveTrackToSpotify(pick.title, pick.artist, {
            preferCanonicalAlbum: true,
          });
          if (hit?.uri && !uris.includes(hit.uri)) uris.push(hit.uri);
        } catch {
          // skip unresolved
        }
      }
      const title = formatSpotifyPlaylistTitle(
        playlistName,
        0,
        getSetting('playlist_name_prefix') || ''
      );
      const created = await createSpotifyPlaylist(
        title,
        `All-new Sonic Octagon discoveries (${label}, ~${targetBpm} BPM) generated by Spotilike.`,
        false
      );
      if (uris.length > 0) {
        await addTracksToSpotifyPlaylist(created.id, uris);
      }
      res.json({
        ok: true,
        mode: 'playlist',
        count: uris.length,
        spotifyUrl: created.external_urls?.spotify || `https://open.spotify.com/playlist/${created.id}`,
      });
      return;
    }

    // Stage into Discover queue (__draft__)
    const staged: StagedSuggestionRecord[] = finalPicks.map((p, idx) => ({
      id: crypto.randomUUID(),
      target_playlist_id: '__draft__',
      title: p.title,
      artist: p.artist,
      album: '',
      canonical_fp: canonicalTrackFingerprint({ name: p.title, primary_artist: p.artist }),
      sources_json: JSON.stringify([p.source]),
      score: Math.max(40, 100 - idx),
      popularity: p.popularity,
      bpm: p.bpm,
      preview_url: p.previewUrl,
      cover_url: p.coverUrl,
      isrc: null,
      reason: p.reason,
      checked: 0,
      spotify_uri: null,
      spotify_album: null,
      created_at: new Date().toISOString(),
    }));
    replaceStagedSuggestions('__draft__', staged);
    res.json({ ok: true, mode: 'staged', count: staged.length });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Sonic Octagon discovery failed.',
    });
  }
});

// --- Sonic Similarity Explorer & Electric Web (v2.11.0 / v2.12.0) ---

apiRouter.get('/discover/home', async (req, res) => {
  try {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const feed = await buildDiscoverHome(refresh);
    res.json({ ok: true, feed });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to load Discover Home feed.',
    });
  }
});

apiRouter.post('/discover/explore', async (req, res) => {
  try {
    const rawKind = typeof req.body?.kind === 'string' ? req.body.kind : 'artist';
    const validKinds: ExploreKind[] = ['artist', 'album', 'track', 'mood'];
    const kind: ExploreKind = validKinds.includes(rawKind as ExploreKind)
      ? (rawKind as ExploreKind)
      : 'artist';
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const artist = typeof req.body?.artist === 'string' ? req.body.artist.trim() : undefined;
    const useAi = Boolean(req.body?.useAi);
    if (!query) {
      res.status(400).json({ error: 'Please enter an artist, album, song, or mood to explore.' });
      return;
    }
    const result = await runSimilarityExplore({ kind, query, artist, useAi });
    res.json({ ok: true, result });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Similarity exploration failed.',
    });
  }
});

apiRouter.post('/discover/explore/create-playlist', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : undefined;
    const mode =
      req.body?.mode === 'artist_playlist' ||
      req.body?.mode === 'album_playlist' ||
      req.body?.mode === 'web_blend'
        ? req.body.mode
        : 'web_blend';
    const tracks = Array.isArray(req.body?.tracks) ? req.body.tracks : [];
    const albums = Array.isArray(req.body?.albums) ? req.body.albums : undefined;
    const artists = Array.isArray(req.body?.artists) ? req.body.artists : undefined;
    const limit = Number(req.body?.limit || 30);

    const out = await createPlaylistFromExplore({
      name: name || 'Spotilike Sonic Web Mix',
      description,
      mode,
      tracks,
      albums,
      artists,
      limit,
    });
    res.json(out);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to create playlist from explorer.',
    });
  }
});
