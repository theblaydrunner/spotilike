import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

export interface SpotifyAuthRecord {
  user_id: string;
  display_name: string;
  email: string;
  avatar_url: string;
  access_token: string;
  refresh_token: string;
  expires_at: number;
  scope: string;
  updated_at: string;
}

export interface TrackRecord {
  id: string;
  uri: string;
  name: string;
  artists_json: string;
  primary_artist: string;
  primary_artist_id: string;
  album_name: string;
  album_image_url: string;
  release_date: string;
  release_year: number | null;
  decade: string | null;
  duration_ms: number;
  popularity: number;
  added_at: string;
  external_url: string;
  enriched_at: string | null;
  genres_json: string;
  subgenres_json: string;
  moods_json: string;
  vibes_json: string;
  nationality: string | null;
  enrichment_sources_json: string;
  enrichment_error: string | null;
  manual_override: number;
  play_count: number;
  last_played_at: string | null;
  valence?: number | null;
  arousal?: number | null;
  bpm?: number | null;
  musical_key?: string | null;
}

export interface ArtistCacheRecord {
  artist_name_norm: string;
  artist_name: string;
  mbid: string;
  country_code: string | null;
  nationality: string | null;
  tags_json: string;
  fetched_at: string;
}

export interface SyncLogRecord {
  id: number;
  started_at: string;
  finished_at: string | null;
  mode: string;
  status: string;
  tracks_fetched: number;
  tracks_added: number;
  message: string | null;
}

export interface ManagedPlaylistRecord {
  id: string;
  name: string;
  description: string;
  category: string;
  folder: string;
  rule_json: string;
  filters_json: string;
  spotify_playlist_ids_json: string;
  enabled: number;
  unlike_sync: number;
  public_playlist: number;
  refresh_cadence: string;
  last_synced_at: string | null;
  last_track_count: number;
  last_error: string | null;
  created_at: string;
}

export interface PlaylistOverrideRecord {
  playlist_id: string;
  track_id: string;
  action: 'pin' | 'exclude';
  created_at: string;
}

export interface StagedSuggestionRecord {
  id: string;
  target_playlist_id: string;
  title: string;
  artist: string;
  album: string;
  canonical_fp: string;
  sources_json: string;
  score: number;
  popularity: number;
  bpm: number | null;
  preview_url: string | null;
  cover_url: string | null;
  isrc: string | null;
  reason: string | null;
  checked: number;
  spotify_uri: string | null;
  spotify_album: string | null;
  created_at: string;
}

export interface SuggestionDismissalRecord {
  key: string;
  kind: 'track' | 'artist';
  label: string;
  created_at: string;
}

export interface PlaylistArchiveRecord {
  id: string;
  source_playlist_id: string;
  source_name: string;
  archive_playlist_id: string | null;
  archive_name: string;
  cadence: 'daily' | 'weekly';
  enabled: number;
  total_archived: number;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
}

export interface DedupHistoryRecord {
  id: string;
  track_id: string;
  kept_track_id: string | null;
  kept_track_name: string;
  track_json: string;
  removed_at: string;
  undone_at: string | null;
}

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) return dbInstance;
  const dbPath = customPath || path.join(config.dataDir, 'spotilike.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchema(db);
  if (!customPath) dbInstance = db;
  return db;
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS spotify_auth (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      user_id TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      access_token TEXT NOT NULL,
      refresh_token TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      scope TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tracks (
      id TEXT PRIMARY KEY,
      uri TEXT NOT NULL,
      name TEXT NOT NULL,
      artists_json TEXT NOT NULL,
      primary_artist TEXT NOT NULL,
      primary_artist_id TEXT NOT NULL DEFAULT '',
      album_name TEXT NOT NULL DEFAULT '',
      album_image_url TEXT NOT NULL DEFAULT '',
      release_date TEXT NOT NULL DEFAULT '',
      release_year INTEGER,
      decade TEXT,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      popularity INTEGER NOT NULL DEFAULT 0,
      added_at TEXT NOT NULL,
      external_url TEXT NOT NULL DEFAULT '',
      enriched_at TEXT,
      genres_json TEXT NOT NULL DEFAULT '[]',
      subgenres_json TEXT NOT NULL DEFAULT '[]',
      moods_json TEXT NOT NULL DEFAULT '[]',
      vibes_json TEXT NOT NULL DEFAULT '[]',
      nationality TEXT,
      enrichment_sources_json TEXT NOT NULL DEFAULT '[]',
      enrichment_error TEXT,
      manual_override INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS artists_cache (
      artist_name_norm TEXT PRIMARY KEY,
      artist_name TEXT NOT NULL,
      mbid TEXT NOT NULL DEFAULT '',
      country_code TEXT,
      nationality TEXT,
      tags_json TEXT NOT NULL DEFAULT '[]',
      fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_tracks_added_at ON tracks(added_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tracks_decade ON tracks(decade);
    CREATE INDEX IF NOT EXISTS idx_tracks_primary_artist ON tracks(primary_artist);
    CREATE INDEX IF NOT EXISTS idx_tracks_nationality ON tracks(nationality);

    CREATE TABLE IF NOT EXISTS sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      finished_at TEXT,
      mode TEXT NOT NULL,
      status TEXT NOT NULL,
      tracks_fetched INTEGER NOT NULL DEFAULT 0,
      tracks_added INTEGER NOT NULL DEFAULT 0,
      message TEXT
    );

    CREATE TABLE IF NOT EXISTS managed_playlists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      rule_json TEXT NOT NULL,
      filters_json TEXT NOT NULL DEFAULT '{}',
      spotify_playlist_ids_json TEXT NOT NULL DEFAULT '[]',
      enabled INTEGER NOT NULL DEFAULT 1,
      unlike_sync INTEGER NOT NULL DEFAULT 0,
      public_playlist INTEGER NOT NULL DEFAULT 0,
      refresh_cadence TEXT NOT NULL DEFAULT 'live',
      last_synced_at TEXT,
      last_track_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS playlist_track_history (
      playlist_id TEXT NOT NULL,
      track_id TEXT NOT NULL,
      status TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (playlist_id, track_id),
      FOREIGN KEY (playlist_id) REFERENCES managed_playlists(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS playlist_track_overrides (
      playlist_id TEXT NOT NULL,
      track_id TEXT NOT NULL,
      action TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (playlist_id, track_id),
      FOREIGN KEY (playlist_id) REFERENCES managed_playlists(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS suggestion_dismissals (
      key TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      label TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS staged_suggestions (
      id TEXT PRIMARY KEY,
      target_playlist_id TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      album TEXT NOT NULL DEFAULT '',
      canonical_fp TEXT NOT NULL,
      sources_json TEXT NOT NULL DEFAULT '[]',
      score REAL NOT NULL DEFAULT 0,
      popularity INTEGER NOT NULL DEFAULT 0,
      bpm INTEGER,
      preview_url TEXT,
      cover_url TEXT,
      isrc TEXT,
      reason TEXT,
      checked INTEGER NOT NULL DEFAULT 0,
      spotify_uri TEXT,
      spotify_album TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_staged_target ON staged_suggestions(target_playlist_id);

    CREATE TABLE IF NOT EXISTS play_history (
      track_id TEXT NOT NULL,
      played_at TEXT NOT NULL,
      ms_played INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'spotify_recent',
      PRIMARY KEY (track_id, played_at)
    );

    CREATE INDEX IF NOT EXISTS idx_play_history_track ON play_history(track_id);

    CREATE TABLE IF NOT EXISTS playlist_archives (
      id TEXT PRIMARY KEY,
      source_playlist_id TEXT NOT NULL,
      source_name TEXT NOT NULL,
      archive_playlist_id TEXT,
      archive_name TEXT NOT NULL,
      cadence TEXT NOT NULL DEFAULT 'weekly',
      enabled INTEGER NOT NULL DEFAULT 1,
      total_archived INTEGER NOT NULL DEFAULT 0,
      last_synced_at TEXT,
      last_error TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS dedup_history (
      id TEXT PRIMARY KEY,
      track_id TEXT NOT NULL,
      kept_track_id TEXT,
      kept_track_name TEXT NOT NULL DEFAULT '',
      track_json TEXT NOT NULL,
      removed_at TEXT NOT NULL DEFAULT (datetime('now')),
      undone_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_dedup_history_removed ON dedup_history(removed_at DESC);
  `);

  // Safe v0.1.0 -> v1.1.0 migrations for existing databases
  ensureColumn(db, 'tracks', 'subgenres_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'tracks', 'vibes_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'tracks', 'enrichment_sources_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'tracks', 'enrichment_error', 'TEXT');
  ensureColumn(db, 'tracks', 'manual_override', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'tracks', 'play_count', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'tracks', 'last_played_at', 'TEXT');
  ensureColumn(db, 'tracks', 'valence', 'REAL');
  ensureColumn(db, 'tracks', 'arousal', 'REAL');
  ensureColumn(db, 'tracks', 'bpm', 'REAL');
  ensureColumn(db, 'tracks', 'musical_key', 'TEXT');
  ensureColumn(db, 'managed_playlists', 'filters_json', "TEXT NOT NULL DEFAULT '{}'");
  ensureColumn(db, 'managed_playlists', 'folder', "TEXT NOT NULL DEFAULT ''");
}

export function getSetting(key: string, db = getDb()): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string, db = getDb()): void {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(key, value);
}

export function getAllSettings(db = getDb()): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  return map;
}

export function getSpotifyAuth(db = getDb()): SpotifyAuthRecord | null {
  const row = db.prepare('SELECT * FROM spotify_auth WHERE id = 1').get() as
    | SpotifyAuthRecord
    | undefined;
  return row || null;
}

export function saveSpotifyAuth(auth: Omit<SpotifyAuthRecord, 'updated_at'>, db = getDb()): void {
  db.prepare(
    `INSERT INTO spotify_auth (id, user_id, display_name, email, avatar_url, access_token, refresh_token, expires_at, scope, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET
       user_id = excluded.user_id,
       display_name = excluded.display_name,
       email = excluded.email,
       avatar_url = excluded.avatar_url,
       access_token = excluded.access_token,
       refresh_token = excluded.refresh_token,
       expires_at = excluded.expires_at,
       scope = excluded.scope,
       updated_at = datetime('now')`
  ).run(
    auth.user_id,
    auth.display_name,
    auth.email,
    auth.avatar_url,
    auth.access_token,
    auth.refresh_token,
    auth.expires_at,
    auth.scope
  );
}

export function clearSpotifyAuth(db = getDb()): void {
  db.prepare('DELETE FROM spotify_auth WHERE id = 1').run();
}

export function parseReleaseYearAndDecade(releaseDate: string): {
  year: number | null;
  decade: string | null;
} {
  const match = /^(\d{4})/.exec(releaseDate || '');
  if (!match) return { year: null, decade: null };
  const year = Number(match[1]);
  if (!Number.isFinite(year) || year < 1900 || year > 2100) {
    return { year: null, decade: null };
  }
  const decadeStart = Math.floor(year / 10) * 10;
  return { year, decade: `${decadeStart}s` };
}

export function upsertTrack(
  track: Omit<
    TrackRecord,
    | 'enriched_at'
    | 'genres_json'
    | 'subgenres_json'
    | 'moods_json'
    | 'vibes_json'
    | 'nationality'
    | 'enrichment_sources_json'
    | 'enrichment_error'
    | 'manual_override'
    | 'play_count'
    | 'last_played_at'
  >,
  db = getDb()
): boolean {
  const exists = db.prepare('SELECT 1 FROM tracks WHERE id = ?').get(track.id);
  db.prepare(
    `INSERT INTO tracks (
      id, uri, name, artists_json, primary_artist, primary_artist_id,
      album_name, album_image_url, release_date, release_year, decade,
      duration_ms, popularity, added_at, external_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      uri = excluded.uri,
      name = excluded.name,
      artists_json = excluded.artists_json,
      primary_artist = excluded.primary_artist,
      primary_artist_id = excluded.primary_artist_id,
      album_name = excluded.album_name,
      album_image_url = excluded.album_image_url,
      release_date = excluded.release_date,
      release_year = excluded.release_year,
      decade = excluded.decade,
      duration_ms = excluded.duration_ms,
      popularity = excluded.popularity,
      added_at = excluded.added_at,
      external_url = excluded.external_url`
  ).run(
    track.id,
    track.uri,
    track.name,
    track.artists_json,
    track.primary_artist,
    track.primary_artist_id,
    track.album_name,
    track.album_image_url,
    track.release_date,
    track.release_year,
    track.decade,
    track.duration_ms,
    track.popularity,
    track.added_at,
    track.external_url
  );
  return !exists;
}

export function getTrackById(id: string, db = getDb()): TrackRecord | null {
  const row = db.prepare('SELECT * FROM tracks WHERE id = ?').get(id) as TrackRecord | undefined;
  return row || null;
}

export function getUnenrichedTracks(limit = 50, force = false, db = getDb()): TrackRecord[] {
  if (force) {
    return db
      .prepare('SELECT * FROM tracks WHERE manual_override = 0 ORDER BY added_at DESC LIMIT ?')
      .all(limit) as unknown as TrackRecord[];
  }
  return db
    .prepare(
      'SELECT * FROM tracks WHERE enriched_at IS NULL AND manual_override = 0 ORDER BY added_at DESC LIMIT ?'
    )
    .all(limit) as unknown as TrackRecord[];
}

export function updateTrackEnrichment(
  id: string,
  payload: {
    genres: string[];
    subgenres: string[];
    moods: string[];
    vibes: string[];
    nationality: string | null;
    sources: string[];
    error?: string | null;
    manualOverride?: boolean;
    valence?: number | null;
    arousal?: number | null;
    bpm?: number | null;
    musicalKey?: string | null;
  },
  db = getDb()
): void {
  db.prepare(
    `UPDATE tracks
     SET genres_json = ?,
         subgenres_json = ?,
         moods_json = ?,
         vibes_json = ?,
         nationality = ?,
         enrichment_sources_json = ?,
         enrichment_error = ?,
         enriched_at = datetime('now'),
         manual_override = CASE WHEN ? = 1 THEN 1 ELSE manual_override END,
         valence = COALESCE(?, valence),
         arousal = COALESCE(?, arousal),
         bpm = COALESCE(?, bpm),
         musical_key = COALESCE(?, musical_key)
     WHERE id = ?`
  ).run(
    JSON.stringify(payload.genres),
    JSON.stringify(payload.subgenres),
    JSON.stringify(payload.moods),
    JSON.stringify(payload.vibes),
    payload.nationality,
    JSON.stringify(payload.sources),
    payload.error ?? null,
    payload.manualOverride ? 1 : 0,
    payload.valence ?? null,
    payload.arousal ?? null,
    payload.bpm ?? null,
    payload.musicalKey ?? null,
    id
  );
}

export function getArtistCache(artistNameNorm: string, db = getDb()): ArtistCacheRecord | null {
  const row = db
    .prepare('SELECT * FROM artists_cache WHERE artist_name_norm = ?')
    .get(artistNameNorm) as ArtistCacheRecord | undefined;
  return row || null;
}

export function upsertArtistCache(
  entry: Omit<ArtistCacheRecord, 'fetched_at'>,
  db = getDb()
): void {
  db.prepare(
    `INSERT INTO artists_cache (artist_name_norm, artist_name, mbid, country_code, nationality, tags_json, fetched_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(artist_name_norm) DO UPDATE SET
       artist_name = excluded.artist_name,
       mbid = excluded.mbid,
       country_code = excluded.country_code,
       nationality = excluded.nationality,
       tags_json = excluded.tags_json,
       fetched_at = datetime('now')`
  ).run(
    entry.artist_name_norm,
    entry.artist_name,
    entry.mbid,
    entry.country_code,
    entry.nationality,
    entry.tags_json
  );
}

export function createSyncLog(mode: string, db = getDb()): number {
  const result = db
    .prepare(`INSERT INTO sync_logs (mode, status) VALUES (?, 'running')`)
    .run(mode);
  return Number(result.lastInsertRowid);
}

export function finishSyncLog(
  id: number,
  status: 'success' | 'error',
  tracksFetched: number,
  tracksAdded: number,
  message: string | null = null,
  db = getDb()
): void {
  db.prepare(
    `UPDATE sync_logs
     SET finished_at = datetime('now'), status = ?, tracks_fetched = ?, tracks_added = ?, message = ?
     WHERE id = ?`
  ).run(status, tracksFetched, tracksAdded, message, id);
}

export function getRecentSyncLogs(limit = 15, db = getDb()): SyncLogRecord[] {
  return db
    .prepare('SELECT * FROM sync_logs ORDER BY id DESC LIMIT ?')
    .all(limit) as unknown as SyncLogRecord[];
}

export function getLibraryStats(db = getDb()): {
  totalTracks: number;
  enrichedTracks: number;
  aiTaggedTracks: number;
  bpmMeasuredTracks: number;
  pendingEnrichment: number;
  decadesCount: number;
  newestAddedAt: string | null;
  oldestAddedAt: string | null;
} {
  const row = db
    .prepare(
      `SELECT
        COUNT(*) AS totalTracks,
        SUM(CASE WHEN enriched_at IS NOT NULL THEN 1 ELSE 0 END) AS enrichedTracks,
        SUM(CASE WHEN enrichment_sources_json LIKE '%ai_dna%' THEN 1 ELSE 0 END) AS aiTaggedTracks,
        SUM(CASE WHEN enrichment_sources_json LIKE '%deezer_bpm%' THEN 1 ELSE 0 END) AS bpmMeasuredTracks,
        SUM(CASE WHEN enriched_at IS NULL AND manual_override = 0 THEN 1 ELSE 0 END) AS pendingEnrichment,
        COUNT(DISTINCT decade) AS decadesCount,
        MAX(added_at) AS newestAddedAt,
        MIN(added_at) AS oldestAddedAt
      FROM tracks`
    )
    .get() as {
    totalTracks: number;
    enrichedTracks: number | null;
    aiTaggedTracks: number | null;
    bpmMeasuredTracks: number | null;
    pendingEnrichment: number | null;
    decadesCount: number;
    newestAddedAt: string | null;
    oldestAddedAt: string | null;
  };
  return {
    totalTracks: row.totalTracks || 0,
    enrichedTracks: row.enrichedTracks || 0,
    aiTaggedTracks: row.aiTaggedTracks || 0,
    bpmMeasuredTracks: row.bpmMeasuredTracks || 0,
    pendingEnrichment: row.pendingEnrichment || 0,
    decadesCount: row.decadesCount || 0,
    newestAddedAt: row.newestAddedAt || null,
    oldestAddedAt: row.oldestAddedAt || null,
  };
}

export function getAllTracks(db = getDb()): TrackRecord[] {
  return db
    .prepare('SELECT * FROM tracks ORDER BY added_at DESC')
    .all() as unknown as TrackRecord[];
}

export function pruneTracksNotIn(keepIds: Set<string>, db = getDb()): number {
  if (keepIds.size === 0) return 0;
  const rows = db.prepare('SELECT id FROM tracks').all() as Array<{ id: string }>;
  const toDelete = rows.map((r) => r.id).filter((id) => !keepIds.has(id));
  if (toDelete.length === 0) return 0;

  const delTrack = db.prepare('DELETE FROM tracks WHERE id = ?');
  const delOverride = db.prepare('DELETE FROM playlist_track_overrides WHERE track_id = ?');
  for (const id of toDelete) {
    delTrack.run(id);
    delOverride.run(id);
  }
  return toDelete.length;
}

export interface AiUsageStats {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  resetAt: string | null;
}

export function recordAiUsage(
  delta: { calls?: number; inputTokens?: number; outputTokens?: number },
  db = getDb()
): void {
  try {
    const calls = Number(getSetting('ai_usage_calls', db) || '0') + (delta.calls ?? 1);
    const input = Number(getSetting('ai_usage_input_tokens', db) || '0') + Math.max(0, Math.round(delta.inputTokens ?? 0));
    const output = Number(getSetting('ai_usage_output_tokens', db) || '0') + Math.max(0, Math.round(delta.outputTokens ?? 0));
    setSetting('ai_usage_calls', String(calls), db);
    setSetting('ai_usage_input_tokens', String(input), db);
    setSetting('ai_usage_output_tokens', String(output), db);
  } catch {
    // non-fatal during isolated unit tests without initialized DB
  }
}

export function getAiUsageStats(db = getDb()): AiUsageStats {
  const calls = Number(getSetting('ai_usage_calls', db) || '0');
  const inputTokens = Number(getSetting('ai_usage_input_tokens', db) || '0');
  const outputTokens = Number(getSetting('ai_usage_output_tokens', db) || '0');
  const resetAt = getSetting('ai_usage_reset_at', db);
  return {
    calls,
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    resetAt,
  };
}

export function resetAiUsageStats(db = getDb()): AiUsageStats {
  const now = new Date().toISOString();
  setSetting('ai_usage_calls', '0', db);
  setSetting('ai_usage_input_tokens', '0', db);
  setSetting('ai_usage_output_tokens', '0', db);
  setSetting('ai_usage_reset_at', now, db);
  return { calls: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0, resetAt: now };
}

export function listManagedPlaylists(db = getDb()): ManagedPlaylistRecord[] {
  return db
    .prepare('SELECT * FROM managed_playlists ORDER BY created_at DESC')
    .all() as unknown as ManagedPlaylistRecord[];
}

export function getManagedPlaylistById(
  id: string,
  db = getDb()
): ManagedPlaylistRecord | null {
  const row = db
    .prepare('SELECT * FROM managed_playlists WHERE id = ?')
    .get(id) as ManagedPlaylistRecord | undefined;
  return row || null;
}

export function createManagedPlaylist(
  input: {
    id: string;
    name: string;
    description?: string;
    category: string;
    folder?: string;
    ruleJson: string;
    filtersJson?: string;
    unlikeSync?: boolean;
    publicPlaylist?: boolean;
    refreshCadence?: string;
  },
  db = getDb()
): ManagedPlaylistRecord {
  db.prepare(
    `INSERT INTO managed_playlists (
      id, name, description, category, folder, rule_json, filters_json, unlike_sync, public_playlist, refresh_cadence
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    input.id,
    input.name,
    input.description || '',
    input.category,
    (input.folder || '').trim(),
    input.ruleJson,
    input.filtersJson || '{}',
    input.unlikeSync ? 1 : 0,
    input.publicPlaylist ? 1 : 0,
    input.refreshCadence || 'live'
  );
  return getManagedPlaylistById(input.id, db)!;
}

export function updateManagedPlaylist(
  id: string,
  patch: {
    name?: string;
    description?: string;
    folder?: string;
    ruleJson?: string;
    filtersJson?: string;
    enabled?: boolean;
    unlikeSync?: boolean;
    publicPlaylist?: boolean;
    refreshCadence?: string;
  },
  db = getDb()
): ManagedPlaylistRecord | null {
  const existing = getManagedPlaylistById(id, db);
  if (!existing) return null;

  db.prepare(
    `UPDATE managed_playlists
     SET name = ?,
         description = ?,
         folder = ?,
         rule_json = ?,
         filters_json = ?,
         enabled = ?,
         unlike_sync = ?,
         public_playlist = ?,
         refresh_cadence = ?
     WHERE id = ?`
  ).run(
    patch.name !== undefined ? patch.name : existing.name,
    patch.description !== undefined ? patch.description : existing.description,
    patch.folder !== undefined ? patch.folder.trim() : existing.folder || '',
    patch.ruleJson !== undefined ? patch.ruleJson : existing.rule_json,
    patch.filtersJson !== undefined ? patch.filtersJson : existing.filters_json || '{}',
    patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : existing.enabled,
    patch.unlikeSync !== undefined ? (patch.unlikeSync ? 1 : 0) : existing.unlike_sync,
    patch.publicPlaylist !== undefined ? (patch.publicPlaylist ? 1 : 0) : existing.public_playlist,
    patch.refreshCadence !== undefined ? patch.refreshCadence : existing.refresh_cadence,
    id
  );
  return getManagedPlaylistById(id, db);
}

export function updateManagedPlaylistSyncResult(
  id: string,
  result: {
    spotifyPlaylistIds: string[];
    lastTrackCount: number;
    lastError: string | null;
  },
  db = getDb()
): void {
  db.prepare(
    `UPDATE managed_playlists
     SET spotify_playlist_ids_json = ?,
         last_synced_at = datetime('now'),
         last_track_count = ?,
         last_error = ?
     WHERE id = ?`
  ).run(
    JSON.stringify(result.spotifyPlaylistIds),
    result.lastTrackCount,
    result.lastError,
    id
  );
}

export function deleteManagedPlaylist(id: string, db = getDb()): boolean {
  const res = db.prepare('DELETE FROM managed_playlists WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function getPlaylistHistoryMap(
  playlistId: string,
  db = getDb()
): Map<string, 'added' | 'removed_manually'> {
  const rows = db
    .prepare('SELECT track_id, status FROM playlist_track_history WHERE playlist_id = ?')
    .all(playlistId) as Array<{ track_id: string; status: 'added' | 'removed_manually' }>;
  const map = new Map<string, 'added' | 'removed_manually'>();
  for (const r of rows) map.set(r.track_id, r.status);
  return map;
}

export function upsertPlaylistHistory(
  playlistId: string,
  trackId: string,
  status: 'added' | 'removed_manually',
  db = getDb()
): void {
  db.prepare(
    `INSERT INTO playlist_track_history (playlist_id, track_id, status, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(playlist_id, track_id) DO UPDATE SET status = excluded.status, updated_at = datetime('now')`
  ).run(playlistId, trackId, status);
}

export function getPlaylistOverrides(
  playlistId: string,
  db = getDb()
): PlaylistOverrideRecord[] {
  return db
    .prepare(
      'SELECT playlist_id, track_id, action, created_at FROM playlist_track_overrides WHERE playlist_id = ? ORDER BY created_at DESC'
    )
    .all(playlistId) as unknown as PlaylistOverrideRecord[];
}

export function setPlaylistOverride(
  playlistId: string,
  trackId: string,
  action: 'pin' | 'exclude',
  db = getDb()
): void {
  db.prepare(
    `INSERT INTO playlist_track_overrides (playlist_id, track_id, action, created_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(playlist_id, track_id) DO UPDATE SET action = excluded.action, created_at = datetime('now')`
  ).run(playlistId, trackId, action);
}

export function deletePlaylistOverride(
  playlistId: string,
  trackId: string,
  db = getDb()
): boolean {
  const res = db
    .prepare('DELETE FROM playlist_track_overrides WHERE playlist_id = ? AND track_id = ?')
    .run(playlistId, trackId);
  return Number(res.changes) > 0;
}

// --- Suggestions Staging & Dismissals (v0.5.0) ---

export function listDismissals(db = getDb()): SuggestionDismissalRecord[] {
  return db
    .prepare('SELECT key, kind, label, created_at FROM suggestion_dismissals ORDER BY created_at DESC')
    .all() as unknown as SuggestionDismissalRecord[];
}

export function addDismissal(
  key: string,
  kind: 'track' | 'artist',
  label: string,
  db = getDb()
): void {
  db.prepare(
    `INSERT INTO suggestion_dismissals (key, kind, label, created_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(key) DO NOTHING`
  ).run(key, kind, label);
}

export function removeDismissal(key: string, db = getDb()): boolean {
  const res = db.prepare('DELETE FROM suggestion_dismissals WHERE key = ?').run(key);
  return Number(res.changes) > 0;
}

export function listStagedSuggestions(
  targetPlaylistId: string,
  db = getDb()
): StagedSuggestionRecord[] {
  return db
    .prepare('SELECT * FROM staged_suggestions WHERE target_playlist_id = ? ORDER BY score DESC')
    .all(targetPlaylistId) as unknown as StagedSuggestionRecord[];
}

export function replaceStagedSuggestions(
  targetPlaylistId: string,
  items: Array<Omit<StagedSuggestionRecord, 'created_at'>>,
  db = getDb()
): void {
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare('DELETE FROM staged_suggestions WHERE target_playlist_id = ?').run(targetPlaylistId);
    const stmt = db.prepare(
      `INSERT INTO staged_suggestions (
        id, target_playlist_id, title, artist, album, canonical_fp, sources_json,
        score, popularity, bpm, preview_url, cover_url, isrc, reason, checked,
        spotify_uri, spotify_album
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const s of items) {
      stmt.run(
        s.id,
        s.target_playlist_id,
        s.title,
        s.artist,
        s.album,
        s.canonical_fp,
        s.sources_json,
        s.score,
        s.popularity,
        s.bpm,
        s.preview_url,
        s.cover_url,
        s.isrc,
        s.reason,
        s.checked,
        s.spotify_uri,
        s.spotify_album
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function setStagedSuggestionChecked(
  id: string,
  checked: boolean,
  db = getDb()
): void {
  db.prepare('UPDATE staged_suggestions SET checked = ? WHERE id = ?').run(checked ? 1 : 0, id);
}

export function bulkSetStagedChecked(
  targetPlaylistId: string,
  ids: string[],
  checked: boolean,
  db = getDb()
): void {
  const stmt = db.prepare(
    'UPDATE staged_suggestions SET checked = ? WHERE target_playlist_id = ? AND id = ?'
  );
  for (const id of ids) {
    stmt.run(checked ? 1 : 0, targetPlaylistId, id);
  }
}

export function deleteStagedSuggestion(id: string, db = getDb()): void {
  db.prepare('DELETE FROM staged_suggestions WHERE id = ?').run(id);
}

export function deleteStagedSuggestionsByArtist(
  targetPlaylistId: string,
  artistName: string,
  db = getDb()
): void {
  db.prepare(
    'DELETE FROM staged_suggestions WHERE target_playlist_id = ? AND LOWER(artist) = LOWER(?)'
  ).run(targetPlaylistId, artistName);
}

// --- Play-History & Play-Count Helpers (v1.1.0) ---

export function recordPlayEvent(
  trackId: string,
  playedAt: string,
  msPlayed = 0,
  source = 'spotify_recent',
  db = getDb()
): boolean {
  const res = db
    .prepare(
      `INSERT INTO play_history (track_id, played_at, ms_played, source)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(track_id, played_at) DO NOTHING`
    )
    .run(trackId, playedAt, msPlayed, source);

  if (Number(res.changes) > 0) {
    db.prepare(
      `UPDATE tracks
       SET play_count = play_count + 1,
           last_played_at = CASE
             WHEN last_played_at IS NULL OR ? > last_played_at THEN ?
             ELSE last_played_at
           END
       WHERE id = ?`
    ).run(playedAt, playedAt, trackId);
    return true;
  }
  return false;
}

export function recomputeTrackPlayCounts(db = getDb()): void {
  db.exec(`
    UPDATE tracks
    SET play_count = COALESCE((SELECT COUNT(*) FROM play_history WHERE play_history.track_id = tracks.id), 0),
        last_played_at = (SELECT MAX(played_at) FROM play_history WHERE play_history.track_id = tracks.id);
  `);
}

// --- Playlist Archiver Helpers (v1.3.0) ---

export function listPlaylistArchives(db = getDb()): PlaylistArchiveRecord[] {
  return db
    .prepare('SELECT * FROM playlist_archives ORDER BY created_at DESC')
    .all() as unknown as PlaylistArchiveRecord[];
}

export function getArchiveById(id: string, db = getDb()): PlaylistArchiveRecord | null {
  const row = db
    .prepare('SELECT * FROM playlist_archives WHERE id = ?')
    .get(id) as PlaylistArchiveRecord | undefined;
  return row || null;
}

export function createPlaylistArchive(
  input: {
    id: string;
    sourcePlaylistId: string;
    sourceName: string;
    archiveName: string;
    cadence: 'daily' | 'weekly';
  },
  db = getDb()
): PlaylistArchiveRecord {
  db.prepare(
    `INSERT INTO playlist_archives (id, source_playlist_id, source_name, archive_name, cadence)
     VALUES (?, ?, ?, ?, ?)`
  ).run(input.id, input.sourcePlaylistId, input.sourceName, input.archiveName, input.cadence);
  return getArchiveById(input.id, db)!;
}

export function updateArchiveSyncResult(
  id: string,
  result: { archivePlaylistId: string | null; totalArchived: number; lastError: string | null },
  db = getDb()
): void {
  db.prepare(
    `UPDATE playlist_archives
     SET archive_playlist_id = ?, total_archived = ?, last_synced_at = datetime('now'), last_error = ?
     WHERE id = ?`
  ).run(result.archivePlaylistId, result.totalArchived, result.lastError, id);
}

export function deletePlaylistArchive(id: string, db = getDb()): boolean {
  const res = db.prepare('DELETE FROM playlist_archives WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function recordDedupHistory(
  entry: {
    id: string;
    track: TrackRecord;
    keptTrackId?: string | null;
    keptTrackName?: string;
  },
  db = getDb()
): void {
  db.prepare(
    `INSERT INTO dedup_history (id, track_id, kept_track_id, kept_track_name, track_json)
     VALUES (?, ?, ?, ?, ?)`
  ).run(
    entry.id,
    entry.track.id,
    entry.keptTrackId || null,
    entry.keptTrackName || '',
    JSON.stringify(entry.track)
  );
}

export function listDedupHistory(limit = 200, db = getDb()): DedupHistoryRecord[] {
  return db
    .prepare('SELECT * FROM dedup_history ORDER BY removed_at DESC LIMIT ?')
    .all(limit) as unknown as DedupHistoryRecord[];
}

export function getDedupHistoryById(id: string, db = getDb()): DedupHistoryRecord | null {
  const row = db
    .prepare('SELECT * FROM dedup_history WHERE id = ?')
    .get(id) as DedupHistoryRecord | undefined;
  return row || null;
}

export function markDedupHistoryUndone(id: string, db = getDb()): void {
  db.prepare("UPDATE dedup_history SET undone_at = datetime('now') WHERE id = ?").run(id);
}

export function restoreFullTrackRecord(track: TrackRecord, db = getDb()): void {
  db.prepare(
    `INSERT OR REPLACE INTO tracks (
      id, uri, name, artists_json, primary_artist, primary_artist_id,
      album_name, album_image_url, release_date, release_year, decade,
      duration_ms, popularity, added_at, external_url, enriched_at,
      genres_json, subgenres_json, moods_json, vibes_json, nationality,
      enrichment_sources_json, enrichment_error, manual_override,
      play_count, last_played_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    track.id,
    track.uri,
    track.name,
    track.artists_json || '[]',
    track.primary_artist,
    track.primary_artist_id || '',
    track.album_name || '',
    track.album_image_url || '',
    track.release_date || '',
    track.release_year ?? null,
    track.decade ?? null,
    track.duration_ms || 0,
    track.popularity || 0,
    track.added_at,
    track.external_url || '',
    track.enriched_at ?? null,
    track.genres_json || '[]',
    track.subgenres_json || '[]',
    track.moods_json || '[]',
    track.vibes_json || '[]',
    track.nationality ?? null,
    track.enrichment_sources_json || '[]',
    track.enrichment_error ?? null,
    track.manual_override || 0,
    track.play_count || 0,
    track.last_played_at ?? null
  );
}
