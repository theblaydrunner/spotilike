import test from 'node:test';
import assert from 'node:assert/strict';
import type { TrackRecord } from '../db.js';
import { evaluatePlaylistRule, getActiveDaypartSlot } from './engine.js';
import {
  estimateTrackEnergy,
  sequenceEnergyCurve,
  smartAntiFatigueShuffle,
} from './filters.js';

function makeTrack(overrides: Partial<TrackRecord>): TrackRecord {
  return {
    id: overrides.id || 't1',
    uri: `spotify:track:${overrides.id || 't1'}`,
    name: overrides.name || 'Track',
    artists_json: '[]',
    primary_artist: overrides.primary_artist || 'Artist',
    primary_artist_id: 'a1',
    album_name: 'Album',
    album_image_url: '',
    release_date: '2015-01-01',
    release_year: 2015,
    decade: '2010s',
    duration_ms: 210_000,
    popularity: overrides.popularity ?? 70,
    added_at: overrides.added_at || '2025-01-01T00:00:00Z',
    external_url: 'https://open.spotify.com/track/t1',
    enriched_at: '2026-01-01T00:00:00Z',
    genres_json: overrides.genres_json || '["Rock"]',
    subgenres_json: '[]',
    moods_json: overrides.moods_json || '["Upbeat"]',
    vibes_json: '[]',
    nationality: 'American',
    enrichment_sources_json: '["musicbrainz"]',
    enrichment_error: null,
    manual_override: 0,
    play_count: overrides.play_count ?? 0,
    last_played_at: overrides.last_played_at ?? null,
  };
}

test('exile_return and unplayed_vault filter by age and recency of plays', () => {
  const now = new Date('2026-12-23T00:00:00Z');
  const tracks = [
    makeTrack({ id: 'old-unplayed', added_at: '2025-01-01T00:00:00Z', play_count: 0, last_played_at: null }),
    makeTrack({ id: 'old-played-yesterday', added_at: '2025-01-01T00:00:00Z', play_count: 5, last_played_at: '2026-12-22T00:00:00Z' }),
    makeTrack({ id: 'old-forgotten', added_at: '2025-01-01T00:00:00Z', play_count: 8, last_played_at: '2026-01-15T00:00:00Z' }),
    makeTrack({ id: 'brand-new', added_at: '2026-12-20T00:00:00Z', play_count: 0, last_played_at: null }),
  ];

  const exileIds = evaluatePlaylistRule(
    { category: 'exile_return', likedMinDaysAgo: 180, unplayedDays: 90, count: 10 },
    tracks,
    now
  ).map((t) => t.id);
  assert.ok(exileIds.includes('old-unplayed'));
  assert.ok(exileIds.includes('old-forgotten'));
  assert.ok(!exileIds.includes('old-played-yesterday'));
  assert.ok(!exileIds.includes('brand-new'));

  const vaultIds = evaluatePlaylistRule(
    { category: 'unplayed_vault', likedMinDaysAgo: 30, count: 10 },
    tracks,
    now
  ).map((t) => t.id);
  assert.deepEqual(vaultIds, ['old-unplayed']);
});

test('dayparting maps hours to slots and selects matching vibe tracks', () => {
  assert.equal(getActiveDaypartSlot(new Date('2026-12-23T08:00:00Z'), 0), 'morning');
  assert.equal(getActiveDaypartSlot(new Date('2026-12-23T14:00:00Z'), 0), 'midday');
  assert.equal(getActiveDaypartSlot(new Date('2026-12-23T18:00:00Z'), 0), 'afternoon');
  assert.equal(getActiveDaypartSlot(new Date('2026-12-23T23:00:00Z'), 0), 'night');
});

test('energy curve sequencing orders ramp ascending and bell peak-in-middle', () => {
  const calm = makeTrack({ id: 'calm', moods_json: '["Chill"]', genres_json: '["Ambient"]' });
  const mid = makeTrack({ id: 'mid', moods_json: '["Beats"]', genres_json: '["Indie"]' });
  const peak = makeTrack({ id: 'peak', moods_json: '["High Energy"]', genres_json: '["Metal"]' });

  assert.ok(estimateTrackEnergy(calm) < estimateTrackEnergy(mid));
  assert.ok(estimateTrackEnergy(mid) < estimateTrackEnergy(peak));

  const ramp = sequenceEnergyCurve([peak, calm, mid], 'ramp');
  assert.deepEqual(
    ramp.map((t) => t.id),
    ['calm', 'mid', 'peak']
  );

  const bell = sequenceEnergyCurve([peak, calm, mid], 'bell');
  assert.equal(bell.length, 3);
  assert.equal(bell[0].id, 'calm');

  const shuffled = smartAntiFatigueShuffle([calm, mid, peak]);
  assert.equal(shuffled.length, 3);
});
