import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLibraryAnalytics, findDuplicateEditionClusters } from './analytics.js';
import type { TrackRecord } from './db.js';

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
    decade: overrides.decade ?? '1980s',
    duration_ms: overrides.duration_ms ?? 515_000,
    popularity: overrides.popularity ?? 80,
    added_at: overrides.added_at || '2026-12-01T00:00:00Z',
    external_url: 'https://open.spotify.com/track/t1',
    enriched_at: overrides.enriched_at ?? '2026-12-01T00:05:00Z',
    genres_json: overrides.genres_json || '["Metal"]',
    subgenres_json: '[]',
    moods_json: overrides.moods_json || '["High Energy"]',
    vibes_json: '[]',
    nationality: overrides.nationality ?? 'American',
    enrichment_sources_json: '["musicbrainz"]',
    enrichment_error: null,
    manual_override: 0,
    play_count: overrides.play_count ?? 0,
    last_played_at: overrides.last_played_at ?? null,
  };
}

test('findDuplicateEditionClusters groups duplicate editions and recommends original studio album', () => {
  const tracks = [
    makeTrack({
      id: 'mop-deluxe',
      name: 'Master of Puppets (Remastered)',
      album_name: 'Master of Puppets (Deluxe Box Set)',
      popularity: 79,
    }),
    makeTrack({
      id: 'mop-studio',
      name: 'Master of Puppets',
      album_name: 'Master of Puppets',
      popularity: 82,
    }),
    makeTrack({
      id: 'one',
      name: 'One',
      album_name: '...And Justice for All',
    }),
  ];

  const clusters = findDuplicateEditionClusters(tracks);
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].recommendedKeepId, 'mop-studio');
  assert.equal(clusters[0].tracks.length, 2);
});

test('computeLibraryAnalytics aggregates decades, genres, artists, velocity, and duplicate counts', () => {
  const tracks = [
    makeTrack({ id: '1', name: 'Master of Puppets', added_at: '2026-11-10T00:00:00Z' }),
    makeTrack({
      id: '2',
      name: 'Master of Puppets - Remastered',
      album_name: 'Master of Puppets (Deluxe)',
      added_at: '2026-12-10T00:00:00Z',
    }),
    makeTrack({
      id: '3',
      name: 'Hail to the King',
      primary_artist: 'Avenged Sevenfold',
      decade: '2010s',
      added_at: '2026-12-12T00:00:00Z',
    }),
  ];

  const a = computeLibraryAnalytics(tracks);
  assert.equal(a.totalTracks, 3);
  assert.equal(a.uniqueArtists, 2);
  assert.equal(a.duplicateClusterCount, 1);
  assert.equal(a.extraDuplicateTracks, 1);
  assert.equal(a.topGenres[0].label, 'Metal');
  assert.equal(a.monthlyVelocity.length, 2);
});
