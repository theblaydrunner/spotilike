import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createBackupPayload, restoreBackupPayload } from '../backup.js';
import {
  createManagedPlaylist,
  getDb,
  getPlaylistOverrides,
  listManagedPlaylists,
  setPlaylistOverride,
  upsertTrack,
  type TrackRecord,
} from '../db.js';
import { evaluatePlaylistWithCuration } from './engine.js';
import {
  applyCurationFilters,
  canonicalTrackFingerprint,
  interleaveByArtist,
  scoreTrackOfficialness,
} from './filters.js';

function makeTrack(overrides: Partial<TrackRecord>): TrackRecord {
  return {
    id: overrides.id || 't1',
    uri: `spotify:track:${overrides.id || 't1'}`,
    name: overrides.name || 'Track',
    artists_json: '[]',
    primary_artist: overrides.primary_artist || 'Artist',
    primary_artist_id: 'a1',
    album_name: overrides.album_name || 'Studio Album',
    album_image_url: '',
    release_date: '2013-08-23',
    release_year: overrides.release_year ?? 2013,
    decade: overrides.decade ?? '2010s',
    duration_ms: overrides.duration_ms ?? 240_000,
    popularity: overrides.popularity ?? 75,
    added_at: overrides.added_at || '2026-12-20T00:00:00Z',
    external_url: 'https://open.spotify.com/track/t1',
    enriched_at: '2026-12-20T00:05:00Z',
    genres_json: overrides.genres_json || '["Metal"]',
    subgenres_json: '[]',
    moods_json: overrides.moods_json || '["High Energy"]',
    vibes_json: overrides.vibes_json || '["Gym PR"]',
    nationality: overrides.nationality ?? 'American',
    enrichment_sources_json: '["musicbrainz"]',
    enrichment_error: null,
    manual_override: 0,
    play_count: overrides.play_count ?? 0,
    last_played_at: overrides.last_played_at ?? null,
  };
}

test('canonicalTrackFingerprint and dedupAlternateVersions pick the canonical studio album', () => {
  const studio = makeTrack({
    id: 'mop-studio',
    name: 'Master of Puppets',
    primary_artist: 'Metallica',
    album_name: 'Master of Puppets',
    popularity: 85,
  });
  const remaster = makeTrack({
    id: 'mop-remaster',
    name: 'Master of Puppets - Remastered',
    primary_artist: 'Metallica',
    album_name: 'Master of Puppets (Deluxe Box Set)',
    popularity: 80,
  });
  const greatestHits = makeTrack({
    id: 'mop-comp',
    name: 'Master of Puppets (2017 Remaster)',
    primary_artist: 'Metallica',
    album_name: 'Greatest Hits Anthology',
    popularity: 70,
  });

  assert.equal(canonicalTrackFingerprint(studio), canonicalTrackFingerprint(remaster));
  assert.equal(canonicalTrackFingerprint(studio), canonicalTrackFingerprint(greatestHits));
  assert.ok(scoreTrackOfficialness(studio) > scoreTrackOfficialness(remaster));
  assert.ok(scoreTrackOfficialness(remaster) > scoreTrackOfficialness(greatestHits));

  const res = applyCurationFilters([greatestHits, remaster, studio], {
    dedupAlternateVersions: true,
  });
  assert.equal(res.tracks.length, 1);
  assert.equal(res.tracks[0].id, 'mop-studio');
  assert.equal(res.removedByDedup, 2);
});

test('variant filters, artist cap, and artist interleaving work together', () => {
  const tracks = [
    makeTrack({ id: 'm1', name: 'One', primary_artist: 'Metallica', popularity: 90 }),
    makeTrack({ id: 'm2', name: 'Fade to Black', primary_artist: 'Metallica', popularity: 85 }),
    makeTrack({ id: 'm3', name: 'Battery', primary_artist: 'Metallica', popularity: 80 }),
    makeTrack({ id: 'm4', name: 'Seek & Destroy (Live)', primary_artist: 'Metallica' }),
    makeTrack({ id: 's1', name: 'Intro Skit', primary_artist: 'Kanye West', duration_ms: 45_000 }),
    makeTrack({ id: 'a1', name: 'Hail to the King', primary_artist: 'Avenged Sevenfold', popularity: 88 }),
  ];

  const res = applyCurationFilters(tracks, {
    excludeLive: true,
    excludeSkits: true,
    maxTracksPerArtist: 2,
    sortMode: 'interleave_artists',
  });

  assert.equal(res.removedByVariants, 2); // Live + Skit
  assert.equal(res.removedByArtistCap, 1); // 3rd Metallica track capped
  assert.equal(res.tracks.length, 3);

  const interleaved = interleaveByArtist([
    makeTrack({ id: 'x1', primary_artist: 'A' }),
    makeTrack({ id: 'x2', primary_artist: 'A' }),
    makeTrack({ id: 'y1', primary_artist: 'B' }),
  ]);
  assert.deepEqual(
    interleaved.map((t) => t.primary_artist),
    ['A', 'B', 'A']
  );
});

test('combination AND/OR rules and pin/exclude overrides evaluate accurately', () => {
  const tracks = [
    makeTrack({ id: '1', genres_json: '["Rock"]', decade: '2000s' }),
    makeTrack({ id: '2', genres_json: '["Rap"]', decade: '2000s' }),
    makeTrack({ id: '3', genres_json: '["Pop"]', decade: '1980s' }),
  ];

  const res = evaluatePlaylistWithCuration(
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            { field: 'genre', value: 'Rock' },
            { field: 'decade', value: '2000s' },
          ],
        },
        {
          conditions: [
            { field: 'genre', value: 'Rap' },
            { field: 'decade', value: '2000s' },
          ],
        },
      ],
    },
    tracks,
    {
      overrides: [
        { trackId: '2', action: 'exclude' },
        { trackId: '3', action: 'pin' },
      ],
    }
  );

  assert.deepEqual(
    res.tracks.map((t) => t.id),
    ['3', '1']
  );
});

test('full backup export and restore preserves tracks, playlists, and overrides', () => {
  const tmp1 = fs.mkdtempSync(path.join(os.tmpdir(), 'spotilike-bak1-'));
  const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'spotilike-bak2-'));
  const db1 = getDb(path.join(tmp1, 'src.db'));
  const db2 = getDb(path.join(tmp2, 'dst.db'));

  upsertTrack(
    {
      id: 'httk',
      uri: 'spotify:track:httk',
      name: 'Hail to the King',
      artists_json: '[{"id":"a1","name":"Avenged Sevenfold"}]',
      primary_artist: 'Avenged Sevenfold',
      primary_artist_id: 'a1',
      album_name: 'Hail to the King',
      album_image_url: '',
      release_date: '2013-08-23',
      release_year: 2013,
      decade: '2010s',
      duration_ms: 305000,
      popularity: 85,
      added_at: '2026-12-20T00:00:00Z',
      external_url: 'https://open.spotify.com/track/httk',
    },
    db1
  );

  createManagedPlaylist(
    {
      id: 'pl-1',
      name: 'Metal Gym',
      category: 'combination',
      ruleJson: JSON.stringify({ category: 'combination', groups: [] }),
      filtersJson: JSON.stringify({ dedupAlternateVersions: true }),
    },
    db1
  );
  setPlaylistOverride('pl-1', 'httk', 'pin', db1);

  const backup = createBackupPayload('pre-cleanup', db1);
  assert.equal(backup.tracks.length, 1);
  assert.equal(backup.managedPlaylists.length, 1);
  assert.equal(backup.playlistOverrides.length, 1);

  const restored = restoreBackupPayload(backup, 'replace', db2);
  assert.equal(restored.restoredTracks, 1);
  assert.equal(restored.restoredPlaylists, 1);
  assert.equal(restored.restoredOverrides, 1);
  assert.equal(listManagedPlaylists(db2).length, 1);
  assert.equal(getPlaylistOverrides('pl-1', db2)[0].action, 'pin');

  db1.close();
  db2.close();
  fs.rmSync(tmp1, { recursive: true, force: true });
  fs.rmSync(tmp2, { recursive: true, force: true });
});
