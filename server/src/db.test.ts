import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  getDb,
  getLibraryStats,
  getSetting,
  parseReleaseYearAndDecade,
  setSetting,
  upsertTrack,
} from './db.js';

test('parseReleaseYearAndDecade handles full dates, years, and invalid strings', () => {
  assert.deepEqual(parseReleaseYearAndDecade('1984-06-25'), { year: 1984, decade: '1980s' });
  assert.deepEqual(parseReleaseYearAndDecade('2023'), { year: 2023, decade: '2020s' });
  assert.deepEqual(parseReleaseYearAndDecade(''), { year: null, decade: null });
});

test('SQLite settings and track upserts work cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spotilike-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const db = getDb(dbPath);

  setSetting('sync_interval_minutes', '15', db);
  assert.equal(getSetting('sync_interval_minutes', db), '15');

  const isNew1 = upsertTrack(
    {
      id: 'track_1',
      uri: 'spotify:track:track_1',
      name: 'Super Trouper',
      artists_json: JSON.stringify([{ id: 'a1', name: 'ABBA' }]),
      primary_artist: 'ABBA',
      primary_artist_id: 'a1',
      album_name: 'Super Trouper',
      album_image_url: '',
      release_date: '1980-11-03',
      release_year: 1980,
      decade: '1980s',
      duration_ms: 253000,
      popularity: 80,
      added_at: '2026-12-20T10:00:00Z',
      external_url: 'https://open.spotify.com/track/track_1',
    },
    db
  );
  assert.equal(isNew1, true);

  const isNew2 = upsertTrack(
    {
      id: 'track_1',
      uri: 'spotify:track:track_1',
      name: 'Super Trouper',
      artists_json: JSON.stringify([{ id: 'a1', name: 'ABBA' }]),
      primary_artist: 'ABBA',
      primary_artist_id: 'a1',
      album_name: 'Super Trouper',
      album_image_url: '',
      release_date: '1980-11-03',
      release_year: 1980,
      decade: '1980s',
      duration_ms: 253000,
      popularity: 82,
      added_at: '2026-12-20T10:00:00Z',
      external_url: 'https://open.spotify.com/track/track_1',
    },
    db
  );
  assert.equal(isNew2, false);

  const stats = getLibraryStats(db);
  assert.equal(stats.totalTracks, 1);
  assert.equal(stats.decadesCount, 1);

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
