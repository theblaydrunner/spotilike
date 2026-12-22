import { Router } from 'express';
import { APP_VERSION } from '../config.js';
import {
  clearSpotifyAuth,
  getAllSettings,
  getDb,
  getLibraryStats,
  getRecentSyncLogs,
  getSetting,
  getSpotifyAuth,
  getTrackById,
  setSetting,
  updateTrackEnrichment,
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
  runEnrichmentBatch,
} from '../enrichment/pipeline.js';
import { uniqueStrings } from '../enrichment/taxonomy.js';
import {
  buildAuthorizeUrl,
  consumeOAuthState,
  exchangeCodeForTokens,
  getRedirectUri,
  getSpotifyCredentials,
} from '../spotify.js';
import { getLiveSyncState, runLikedSongsSync } from '../sync.js';
import { getSyncIntervalMinutes, startSyncWorker } from '../worker.js';

export const apiRouter = Router();

function formatTrackRow(r: TrackRecord) {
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

  res.json({
    version: APP_VERSION,
    setupCompleted,
    redirectUri: getRedirectUri(req),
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
      musicbrainzEnabled: enrichSettings.musicbrainzEnabled,
      hasLastfmKey: Boolean(enrichSettings.lastfmApiKey),
      aiProvider: enrichSettings.ai.provider,
    },
    stats,
    recentLogs: getRecentSyncLogs(10),
  });
});

apiRouter.get('/settings', (req, res) => {
  const all = getAllSettings();
  const creds = getSpotifyCredentials();
  const enrich = getEnrichmentSettings();
  res.json({
    spotifyClientId: creds.clientId,
    hasSpotifyClientSecret: Boolean(creds.clientSecret),
    publicUrl: all.public_url || '',
    redirectUri: getRedirectUri(req),
    syncIntervalMinutes: getSyncIntervalMinutes(),
    setupCompleted: all.setup_completed === 'true',
    enrichmentAutoRun: enrich.autoRun,
    musicbrainzEnabled: enrich.musicbrainzEnabled,
    hasLastfmApiKey: Boolean(enrich.lastfmApiKey),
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
  if (typeof body.syncIntervalMinutes === 'number' && Number.isFinite(body.syncIntervalMinutes)) {
    const clamped = Math.min(60, Math.max(5, Math.round(body.syncIntervalMinutes)));
    setSetting('sync_interval_minutes', String(clamped));
    startSyncWorker();
  }
  if (typeof body.setupCompleted === 'boolean') {
    setSetting('setup_completed', body.setupCompleted ? 'true' : 'false');
  }

  // Enrichment settings
  if (typeof body.enrichmentAutoRun === 'boolean') {
    setSetting('enrichment_auto_run', body.enrichmentAutoRun ? 'true' : 'false');
  }
  if (typeof body.musicbrainzEnabled === 'boolean') {
    setSetting('musicbrainz_enabled', body.musicbrainzEnabled ? 'true' : 'false');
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

  res.json({ ok: true, redirectUri: getRedirectUri(req) });
});

apiRouter.get('/auth/login', (req, res) => {
  try {
    const url = buildAuthorizeUrl(req);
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
  if (!code || !consumeOAuthState(state)) {
    res.redirect(
      `/setup?error=${encodeURIComponent('Invalid or expired OAuth state. Please try connecting again.')}`
    );
    return;
  }

  try {
    await exchangeCodeForTokens(code, req);
    const setupDone = getSetting('setup_completed') === 'true';
    res.redirect(setupDone ? '/settings?connected=1' : '/setup?connected=1');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Spotify authentication failed';
    res.redirect(`/setup?error=${encodeURIComponent(msg)}`);
  }
});

apiRouter.post('/auth/disconnect', (_req, res) => {
  clearSpotifyAuth();
  res.json({ ok: true });
});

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

// Enrichment control & provider testing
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

apiRouter.post('/enrichment/stop', (_req, res) => {
  requestStopEnrichment();
  res.json({ ok: true });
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

apiRouter.get('/library', (req, res) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const decade = typeof req.query.decade === 'string' ? req.query.decade.trim() : '';
  const genre = typeof req.query.genre === 'string' ? req.query.genre.trim() : '';
  const mood = typeof req.query.mood === 'string' ? req.query.mood.trim() : '';
  const nationality =
    typeof req.query.nationality === 'string' ? req.query.nationality.trim() : '';
  const enriched = typeof req.query.enriched === 'string' ? req.query.enriched.trim() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'added_desc';
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));
  const offset = (page - 1) * limit;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (q) {
    whereClauses.push(
      '(name LIKE ? OR primary_artist LIKE ? OR album_name LIKE ? OR genres_json LIKE ? OR moods_json LIKE ? OR vibes_json LIKE ?)'
    );
    const like = `%${q}%`;
    params.push(like, like, like, like, like, like);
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

  const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const orderByMap: Record<string, string> = {
    added_desc: 'added_at DESC',
    added_asc: 'added_at ASC',
    year_desc: 'release_year DESC, added_at DESC',
    year_asc: 'release_year ASC, added_at DESC',
    title_asc: 'name COLLATE NOCASE ASC',
  };
  const orderBy = orderByMap[sort] || orderByMap.added_desc;

  const countRow = db
    .prepare(`SELECT COUNT(*) AS count FROM tracks ${whereSql}`)
    .get(...params) as { count: number };

  const rows = db
    .prepare(`SELECT * FROM tracks ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as unknown as TrackRecord[];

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
    total: countRow.count,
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
    genres: Array.isArray(body.genres) ? uniqueStrings(body.genres, 10) : JSON.parse(existing.genres_json || '[]'),
    subgenres: Array.isArray(body.subgenres)
      ? uniqueStrings(body.subgenres, 12)
      : JSON.parse(existing.subgenres_json || '[]'),
    moods: Array.isArray(body.moods) ? uniqueStrings(body.moods, 6) : JSON.parse(existing.moods_json || '[]'),
    vibes: Array.isArray(body.vibes) ? uniqueStrings(body.vibes, 10) : JSON.parse(existing.vibes_json || '[]'),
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
