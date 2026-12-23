import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findDuplicateEditionClusters } from './analytics.js';
import { getAllTracks, getDb, recordPlayEvent, upsertTrack } from './db.js';
import { importSpotifyStreamingHistory } from './playHistory.js';
import { evaluatePlaylistWithCuration } from './rules/engine.js';

test('play_history deduplicates events, imports Spotify streaming history, and powers play-count dedup & filters', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spotilike-plays-'));
  const db = getDb(path.join(tmpDir, 'test.db'));

  upsertTrack(
    {
      id: 'mop-studio',
      uri: 'spotify:track:mop-studio',
      name: 'Master of Puppets',
      artists_json: '[]',
      primary_artist: 'Metallica',
      primary_artist_id: 'a1',
      album_name: 'Master of Puppets',
      album_image_url: '',
      release_date: '1986-03-03',
      release_year: 1986,
      decade: '1980s',
      duration_ms: 515_000,
      popularity: 85,
      added_at: '2026-12-01T00:00:00Z',
      external_url: 'https://open.spotify.com/track/mop-studio',
    },
    db
  );
  upsertTrack(
    {
      id: 'mop-deluxe',
      uri: 'spotify:track:mop-deluxe',
      name: 'Master of Puppets (Remastered)',
      artists_json: '[]',
      primary_artist: 'Metallica',
      primary_artist_id: 'a1',
      album_name: 'Master of Puppets (Deluxe Edition)',
      album_image_url: '',
      release_date: '2017-11-10',
      release_year: 2017,
      decade: '2010s',
      duration_ms: 515_000,
      popularity: 80,
      added_at: '2026-12-02T00:00:00Z',
      external_url: 'https://open.spotify.com/track/mop-deluxe',
    },
    db
  );

  // Record 1 play on studio, duplicate timestamp should be ignored
  assert.equal(recordPlayEvent('mop-studio', '2026-12-20T10:00:00Z', 515000, 'spotify_recent', db), true);
  assert.equal(recordPlayEvent('mop-studio', '2026-12-20T10:00:00Z', 515000, 'spotify_recent', db), false);

  // Import 3 plays on deluxe edition via Spotify Extended Streaming History JSON (+ 1 short skip ignored)
  const imported = importSpotifyStreamingHistory(
    [
      { ts: '2025-05-01T10:00:00Z', ms_played: 500000, spotify_track_uri: 'spotify:track:mop-deluxe' },
      { ts: '2025-05-02T10:00:00Z', ms_played: 500000, spotify_track_uri: 'spotify:track:mop-deluxe' },
      { ts: '2025-05-03T10:00:00Z', ms_played: 500000, spotify_track_uri: 'spotify:track:mop-deluxe' },
      { ts: '2025-05-04T10:00:00Z', ms_played: 5000, spotify_track_uri: 'spotify:track:mop-deluxe' }, // skip < 30s
    ],
    { minMsPlayed: 30_000 },
    db
  );

  assert.equal(imported.newPlaysRecorded, 3);

  const tracks = getAllTracks(db);
  // Officialness recommends studio; most_played recommends deluxe (3 plays vs 1 play)
  const clustersOfficial = findDuplicateEditionClusters(tracks, 'officialness');
  const clustersPlays = findDuplicateEditionClusters(tracks, 'most_played');
  assert.equal(clustersOfficial[0].recommendedKeepId, 'mop-studio');
  assert.equal(clustersPlays[0].recommendedKeepId, 'mop-deluxe');

  // Min-plays filter + most_played dedup preference in Rule Engine
  const ruleRes = evaluatePlaylistWithCuration(
    {
      category: 'combination',
      groups: [{ conditions: [{ field: 'min_plays', value: '2' }] }],
    },
    tracks,
    {
      filters: {
        dedupAlternateVersions: true,
        dedupPreference: 'most_played',
        sortMode: 'plays_desc',
      },
    }
  );
  assert.equal(ruleRes.tracks.length, 1);
  assert.equal(ruleRes.tracks[0].id, 'mop-deluxe');

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
