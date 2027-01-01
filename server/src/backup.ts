import fs from 'node:fs';
import path from 'node:path';
import { APP_VERSION, config } from './config.js';
import {
  getAllSettings,
  getAllTracks,
  getDb,
  listManagedPlaylists,
  setSetting,
  type ArtistCacheRecord,
  type ManagedPlaylistRecord,
  type TrackRecord,
} from './db.js';

const SENSITIVE_SETTING_KEYS = new Set([
  'spotify_client_secret',
  'lastfm_api_key',
  'ai_api_key',
  'session_signing_secret',
  'app_passcode_hash',
]);

export interface SpotilikeBackupPayload {
  format: 'spotilike-backup-v1';
  appVersion: string;
  createdAt: string;
  label?: string;
  settings: Record<string, string>;
  tracks: TrackRecord[];
  artistsCache: ArtistCacheRecord[];
  managedPlaylists: ManagedPlaylistRecord[];
  playlistHistory: Array<{
    playlist_id: string;
    track_id: string;
    status: string;
    updated_at: string;
  }>;
  playlistOverrides: Array<{
    playlist_id: string;
    track_id: string;
    action: string;
    created_at: string;
  }>;
}

export function getBackupsDir(): string {
  const dir = path.join(config.dataDir, 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function createBackupPayload(label?: string, db = getDb()): SpotilikeBackupPayload {
  const allSettings = getAllSettings(db);
  const safeSettings: Record<string, string> = {};
  for (const [k, v] of Object.entries(allSettings)) {
    if (!SENSITIVE_SETTING_KEYS.has(k)) {
      safeSettings[k] = v;
    }
  }

  const tracks = getAllTracks(db);
  const artistsCache = db
    .prepare('SELECT * FROM artists_cache')
    .all() as unknown as ArtistCacheRecord[];
  const managedPlaylists = listManagedPlaylists(db);
  const playlistHistory = db
    .prepare('SELECT playlist_id, track_id, status, updated_at FROM playlist_track_history')
    .all() as Array<{
    playlist_id: string;
    track_id: string;
    status: string;
    updated_at: string;
  }>;
  const playlistOverrides = db
    .prepare('SELECT playlist_id, track_id, action, created_at FROM playlist_track_overrides')
    .all() as Array<{
    playlist_id: string;
    track_id: string;
    action: string;
    created_at: string;
  }>;

  return {
    format: 'spotilike-backup-v1',
    appVersion: APP_VERSION,
    createdAt: new Date().toISOString(),
    label: label?.trim() || undefined,
    settings: safeSettings,
    tracks,
    artistsCache,
    managedPlaylists,
    playlistHistory,
    playlistOverrides,
  };
}

export function saveServerSnapshot(label?: string): {
  filename: string;
  createdAt: string;
  sizeBytes: number;
  counts: { tracks: number; playlists: number; overrides: number };
} {
  const payload = createBackupPayload(label);
  const stamp = payload.createdAt.replace(/[:.]/g, '-');
  const safeSlug = label
    ? '-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32)
    : '';
  const filename = `spotilike-backup-${stamp}${safeSlug}.json`;
  const filePath = path.join(getBackupsDir(), filename);
  const json = JSON.stringify(payload, null, 2);
  fs.writeFileSync(filePath, json, 'utf8');

  return {
    filename,
    createdAt: payload.createdAt,
    sizeBytes: Buffer.byteLength(json, 'utf8'),
    counts: {
      tracks: payload.tracks.length,
      playlists: payload.managedPlaylists.length,
      overrides: payload.playlistOverrides.length,
    },
  };
}

export function listServerSnapshots(): Array<{
  filename: string;
  sizeBytes: number;
  modifiedAt: string;
}> {
  const dir = getBackupsDir();
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((filename) => {
      const stat = fs.statSync(path.join(dir, filename));
      return {
        filename,
        sizeBytes: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}

export function readServerSnapshot(filename: string): SpotilikeBackupPayload {
  const safe = path.basename(filename);
  const fullPath = path.join(getBackupsDir(), safe);
  if (!fs.existsSync(fullPath)) {
    throw new Error('Backup snapshot not found.');
  }
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as SpotilikeBackupPayload;
}

export function deleteServerSnapshot(filename: string): boolean {
  const safe = path.basename(filename);
  const fullPath = path.join(getBackupsDir(), safe);
  if (!fs.existsSync(fullPath)) return false;
  fs.unlinkSync(fullPath);
  return true;
}

export function restoreBackupPayload(
  payload: SpotilikeBackupPayload,
  mode: 'merge' | 'replace' = 'merge',
  db = getDb()
): {
  restoredTracks: number;
  restoredPlaylists: number;
  restoredOverrides: number;
} {
  if (!payload || payload.format !== 'spotilike-backup-v1') {
    throw new Error('Invalid backup file format (expected spotilike-backup-v1).');
  }

  db.exec('BEGIN TRANSACTION');
  try {
    if (mode === 'replace') {
      db.exec('DELETE FROM playlist_track_overrides');
      db.exec('DELETE FROM playlist_track_history');
      db.exec('DELETE FROM managed_playlists');
      db.exec('DELETE FROM tracks');
      db.exec('DELETE FROM artists_cache');
    }

    // Restore non-sensitive settings
    for (const [k, v] of Object.entries(payload.settings || {})) {
      if (!SENSITIVE_SETTING_KEYS.has(k) && typeof v === 'string') {
        setSetting(k, v, db);
      }
    }

    // Restore tracks
    const trackStmt = db.prepare(
      `INSERT INTO tracks (
        id, uri, name, artists_json, primary_artist, primary_artist_id,
        album_name, album_image_url, release_date, release_year, decade,
        duration_ms, popularity, added_at, external_url, enriched_at,
        genres_json, subgenres_json, moods_json, vibes_json, nationality,
        enrichment_sources_json, enrichment_error, manual_override
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        artists_json = excluded.artists_json,
        primary_artist = excluded.primary_artist,
        album_name = excluded.album_name,
        album_image_url = excluded.album_image_url,
        release_date = excluded.release_date,
        release_year = excluded.release_year,
        decade = excluded.decade,
        duration_ms = excluded.duration_ms,
        popularity = excluded.popularity,
        added_at = excluded.added_at,
        enriched_at = excluded.enriched_at,
        genres_json = excluded.genres_json,
        subgenres_json = excluded.subgenres_json,
        moods_json = excluded.moods_json,
        vibes_json = excluded.vibes_json,
        nationality = excluded.nationality,
        enrichment_sources_json = excluded.enrichment_sources_json,
        manual_override = excluded.manual_override`
    );

    for (const t of payload.tracks || []) {
      trackStmt.run(
        t.id,
        t.uri,
        t.name,
        t.artists_json || '[]',
        t.primary_artist || 'Unknown',
        t.primary_artist_id || '',
        t.album_name || '',
        t.album_image_url || '',
        t.release_date || '',
        t.release_year ?? null,
        t.decade ?? null,
        t.duration_ms || 0,
        t.popularity || 0,
        t.added_at || new Date().toISOString(),
        t.external_url || '',
        t.enriched_at ?? null,
        t.genres_json || '[]',
        t.subgenres_json || '[]',
        t.moods_json || '[]',
        t.vibes_json || '[]',
        t.nationality ?? null,
        t.enrichment_sources_json || '[]',
        t.enrichment_error ?? null,
        t.manual_override ? 1 : 0
      );
    }

    // Restore artists_cache
    const artistStmt = db.prepare(
      `INSERT INTO artists_cache (artist_name_norm, artist_name, mbid, country_code, nationality, tags_json, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(artist_name_norm) DO UPDATE SET
         nationality = excluded.nationality,
         tags_json = excluded.tags_json`
    );
    for (const a of payload.artistsCache || []) {
      artistStmt.run(
        a.artist_name_norm,
        a.artist_name,
        a.mbid || '',
        a.country_code ?? null,
        a.nationality ?? null,
        a.tags_json || '[]',
        a.fetched_at || new Date().toISOString()
      );
    }

    // Restore managed_playlists
    const plStmt = db.prepare(
      `INSERT INTO managed_playlists (
        id, name, description, category, rule_json, filters_json,
        spotify_playlist_ids_json, enabled, unlike_sync, public_playlist,
        refresh_cadence, last_synced_at, last_track_count, last_error, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        category = excluded.category,
        rule_json = excluded.rule_json,
        filters_json = excluded.filters_json,
        spotify_playlist_ids_json = excluded.spotify_playlist_ids_json,
        enabled = excluded.enabled,
        unlike_sync = excluded.unlike_sync,
        public_playlist = excluded.public_playlist,
        refresh_cadence = excluded.refresh_cadence`
    );
    for (const p of payload.managedPlaylists || []) {
      plStmt.run(
        p.id,
        p.name,
        p.description || '',
        p.category,
        p.rule_json,
        p.filters_json || '{}',
        p.spotify_playlist_ids_json || '[]',
        p.enabled ? 1 : 0,
        p.unlike_sync ? 1 : 0,
        p.public_playlist ? 1 : 0,
        p.refresh_cadence || 'live',
        p.last_synced_at ?? null,
        p.last_track_count || 0,
        p.last_error ?? null,
        p.created_at || new Date().toISOString()
      );
    }

    // Restore history
    const histStmt = db.prepare(
      `INSERT INTO playlist_track_history (playlist_id, track_id, status, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(playlist_id, track_id) DO UPDATE SET status = excluded.status`
    );
    for (const h of payload.playlistHistory || []) {
      histStmt.run(h.playlist_id, h.track_id, h.status, h.updated_at || new Date().toISOString());
    }

    // Restore overrides
    const ovStmt = db.prepare(
      `INSERT INTO playlist_track_overrides (playlist_id, track_id, action, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(playlist_id, track_id) DO UPDATE SET action = excluded.action`
    );
    for (const o of payload.playlistOverrides || []) {
      ovStmt.run(o.playlist_id, o.track_id, o.action, o.created_at || new Date().toISOString());
    }

    db.exec('COMMIT');
    return {
      restoredTracks: (payload.tracks || []).length,
      restoredPlaylists: (payload.managedPlaylists || []).length,
      restoredOverrides: (payload.playlistOverrides || []).length,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
