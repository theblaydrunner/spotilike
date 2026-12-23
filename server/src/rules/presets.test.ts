import assert from 'node:assert/strict';
import test from 'node:test';
import type { TrackRecord } from '../db.js';
import { buildPresetCatalog } from './presets.js';

function mkTrack(overrides: Partial<TrackRecord>): TrackRecord {
  return {
    id: overrides.id || 't1',
    uri: `spotify:track:${overrides.id || 't1'}`,
    name: overrides.name || 'Track',
    artists_json: JSON.stringify([overrides.primary_artist || 'Artist']),
    primary_artist: overrides.primary_artist || 'Artist',
    primary_artist_id: 'a1',
    album_name: 'Album',
    album_image_url: '',
    release_date: '2018-01-01',
    release_year: 2018,
    decade: '2010s',
    duration_ms: overrides.duration_ms ?? 200000,
    popularity: overrides.popularity ?? 70,
    added_at: '2025-01-01T00:00:00Z',
    external_url: '',
    enriched_at: '2025-01-02T00:00:00Z',
    genres_json: JSON.stringify(['Hip Hop']),
    subgenres_json: '[]',
    moods_json: JSON.stringify(['Upbeat']),
    vibes_json: '[]',
    nationality: 'American',
    enrichment_sources_json: '[]',
    enrichment_error: null,
    manual_override: 0,
    play_count: 2,
    last_played_at: null,
  };
}

test('buildPresetCatalog includes all curated & YOLO sections with zero redundant "Likes" suffix', () => {
  const sampleTracks = [
    mkTrack({ id: '1', name: 'Money Trees', primary_artist: 'Kendrick Lamar', popularity: 82 }),
    mkTrack({ id: '2', name: '$ave Dat Money', primary_artist: 'Lil Dicky', popularity: 68 }),
    mkTrack({ id: '3', name: 'HUMBLE.', primary_artist: 'Kendrick Lamar', popularity: 85 }),
    mkTrack({ id: '4', name: 'Master of Puppets', primary_artist: 'Metallica', duration_ms: 515000, popularity: 80 }),
  ];

  const catalog = buildPresetCatalog(sampleTracks, new Date(), {
    maxTracks: 60,
    maxTracksPerArtist: 3,
    minPopularity: 20,
  });
  assert.ok(catalog.length >= 150, `Expected 150+ presets, got ${catalog.length}`);

  const yolo = catalog.filter((p) => p.section === 'yolo');
  const routines = catalog.filter((p) => p.section === 'routines');
  const places = catalog.filter((p) => p.section === 'places');
  const scenarios = catalog.filter((p) => p.section === 'scenarios');
  const vibes = catalog.filter((p) => p.section === 'vibes');

  assert.equal(yolo.length, 14);
  assert.equal(routines.length, 10);
  assert.equal(places.length, 10);
  assert.equal(scenarios.length, 10);
  assert.equal(vibes.length, 12);

  // Verify $$$ matches Money Trees and $ave Dat Money
  const moneyPreset = yolo.find((p) => p.key === 'yolo:money');
  assert.ok(moneyPreset);
  assert.equal(moneyPreset.matchCount, 2);

  // Verify 6-Minute Epics matches Master of Puppets (515s)
  const epics = yolo.find((p) => p.key === 'yolo:six_minute_epics');
  assert.ok(epics);
  assert.equal(epics.matchCount, 1);

  // Verify no redundant "Likes" suffix on preset names
  const withLikesSuffix = catalog.filter((p) => /\bLikes\b$/i.test(p.name));
  assert.deepEqual(
    withLikesSuffix.map((p) => p.name),
    []
  );
});
