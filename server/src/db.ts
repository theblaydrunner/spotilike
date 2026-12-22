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
  moods_json: string;
  nationality: string | null;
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
      moods_json TEXT NOT NULL DEFAULT '[]',
      nationality TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_tracks_added_at ON tracks(added_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tracks_decade ON tracks(decade);
    CREATE INDEX IF NOT EXISTS idx_tracks_primary_artist ON tracks(primary_artist);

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
  `);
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
  track: Omit<TrackRecord, 'enriched_at' | 'genres_json' | 'moods_json' | 'nationality'>,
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
  decadesCount: number;
  newestAddedAt: string | null;
  oldestAddedAt: string | null;
} {
  const row = db
    .prepare(
      `SELECT
        COUNT(*) AS totalTracks,
        SUM(CASE WHEN enriched_at IS NOT NULL THEN 1 ELSE 0 END) AS enrichedTracks,
        COUNT(DISTINCT decade) AS decadesCount,
        MAX(added_at) AS newestAddedAt,
        MIN(added_at) AS oldestAddedAt
      FROM tracks`
    )
    .get() as {
    totalTracks: number;
    enrichedTracks: number | null;
    decadesCount: number;
    newestAddedAt: string | null;
    oldestAddedAt: string | null;
  };
  return {
    totalTracks: row.totalTracks || 0,
    enrichedTracks: row.enrichedTracks || 0,
    decadesCount: row.decadesCount || 0,
    newestAddedAt: row.newestAddedAt || null,
    oldestAddedAt: row.oldestAddedAt || null,
  };
}
