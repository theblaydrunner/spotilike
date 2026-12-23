import test from 'node:test';
import assert from 'node:assert/strict';
import type { TrackRecord } from './db.js';
import { findAlbumCompletionCandidates } from './radar.js';
import { computeSetMath } from './setMath.js';

function makeTrack(overrides: Partial<TrackRecord>): TrackRecord {
  return {
    id: overrides.id || 't1',
    uri: `spotify:track:${overrides.id || 't1'}`,
    name: overrides.name || 'Track',
    artists_json: '[]',
    primary_artist: overrides.primary_artist || 'Metallica',
    primary_artist_id: 'a1',
    album_name: overrides.album_name || 'Master of Puppets',
    album_image_url: '',
    release_date: '1986-03-03',
    release_year: 1986,
    decade: '1980s',
    duration_ms: 300_000,
    popularity: 80,
    added_at: '2026-01-01T00:00:00Z',
    external_url: 'https://open.spotify.com/track/t1',
    enriched_at: '2026-01-01T00:00:00Z',
    genres_json: '["Metal"]',
    subgenres_json: '[]',
    moods_json: '["High Energy"]',
    vibes_json: '[]',
    nationality: 'American',
    enrichment_sources_json: '["musicbrainz"]',
    enrichment_error: null,
    manual_override: 0,
    play_count: 0,
    last_played_at: null,
  };
}

test('findAlbumCompletionCandidates surfaces studio albums with 3+ unique liked tracks and skips compilations', () => {
  const tracks = [
    makeTrack({ id: '1', name: 'Battery', album_name: 'Master of Puppets' }),
    makeTrack({ id: '2', name: 'Master of Puppets', album_name: 'Master of Puppets' }),
    makeTrack({ id: '3', name: 'Orion', album_name: 'Master of Puppets' }),
    makeTrack({ id: '4', name: 'Hit 1', album_name: 'Greatest Hits' }),
    makeTrack({ id: '5', name: 'Hit 2', album_name: 'Greatest Hits' }),
    makeTrack({ id: '6', name: 'Hit 3', album_name: 'Greatest Hits' }),
  ];

  const albums = findAlbumCompletionCandidates(tracks, 3);
  assert.equal(albums.length, 1);
  assert.equal(albums[0].albumName, 'Master of Puppets');
  assert.equal(albums[0].likedCount, 3);
});

test('computeSetMath accurately computes subtract, overlap, and union', () => {
  const t1 = makeTrack({ id: '1', name: 'A' });
  const t2 = makeTrack({ id: '2', name: 'B' });
  const t3 = makeTrack({ id: '3', name: 'C' });

  const res = computeSetMath('Set A', [t1, t2], 'Set B', [t2, t3]);
  assert.equal(res.overlapCount, 1);
  assert.equal(res.overlapPctOfA, 50);
  assert.equal(res.aMinusBCount, 1);
  assert.equal(res.bMinusACount, 1);
  assert.equal(res.unionCount, 3);
  assert.equal(res.aMinusB[0].id, '1');
});
