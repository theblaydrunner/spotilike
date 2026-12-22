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
  setSetting,
  type TrackRecord,
} from '../db.js';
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

apiRouter.get('/health', (_req, res) => {
  res.json({ ok: true, name: 'spotilike', version: APP_VERSION });
});

apiRouter.get('/status', (req, res) => {
  const auth = getSpotifyAuth();
  const creds = getSpotifyCredentials();
  const stats = getLibraryStats();
  const setupCompleted = getSetting('setup_completed') === 'true';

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
    stats,
    recentLogs: getRecentSyncLogs(10),
  });
});

apiRouter.get('/settings', (req, res) => {
  const all = getAllSettings();
  const creds = getSpotifyCredentials();
  res.json({
    spotifyClientId: creds.clientId,
    hasSpotifyClientSecret: Boolean(creds.clientSecret),
    publicUrl: all.public_url || '',
    redirectUri: getRedirectUri(req),
    syncIntervalMinutes: getSyncIntervalMinutes(),
    setupCompleted: all.setup_completed === 'true',
  });
});

apiRouter.put('/settings', (req, res) => {
  const body = req.body as {
    spotifyClientId?: string;
    spotifyClientSecret?: string;
    publicUrl?: string;
    syncIntervalMinutes?: number;
    setupCompleted?: boolean;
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
    res.redirect(`/setup?error=${encodeURIComponent('Invalid or expired OAuth state. Please try connecting again.')}`);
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

  // Run asynchronously so UI can poll live progress without HTTP timeouts
  runLikedSongsSync(mode).catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[sync] ${mode} sync failed: ${msg}`);
  });

  res.status(202).json({ ok: true, mode, syncState: getLiveSyncState() });
});

apiRouter.get('/library', (req, res) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const decade = typeof req.query.decade === 'string' ? req.query.decade.trim() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'added_desc';
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));
  const offset = (page - 1) * limit;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (q) {
    whereClauses.push('(name LIKE ? OR primary_artist LIKE ? OR album_name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (decade) {
    whereClauses.push('decade = ?');
    params.push(decade);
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

  res.json({
    total: countRow.count,
    page,
    limit,
    decades,
    items: rows.map((r) => ({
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
      genres: JSON.parse(r.genres_json || '[]'),
      moods: JSON.parse(r.moods_json || '[]'),
      nationality: r.nationality,
    })),
  });
});
