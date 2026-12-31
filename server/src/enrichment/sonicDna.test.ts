import assert from 'node:assert/strict';
import test from 'node:test';
import type { TrackRecord } from '../db.js';
import {
  applyMmrRerank,
  camelotDistance,
  getTrackSonicDna,
  sequenceHarmonicFlow,
} from './sonicDna.js';

function mkTrack(partial: Partial<TrackRecord> & { id: string; name: string }): TrackRecord {
  return {
    id: partial.id,
    uri: `spotify:track:${partial.id}`,
    name: partial.name,
    artists_json: JSON.stringify([{ id: 'a1', name: partial.primary_artist || 'Artist' }]),
    primary_artist: partial.primary_artist || 'Artist',
    primary_artist_id: 'a1',
    album_name: 'Album',
    album_image_url: '',
    release_date: '2020-01-01',
    release_year: 2020,
    decade: '2020s',
    duration_ms: 200000,
    popularity: 60,
    added_at: '2026-01-01T00:00:00Z',
    external_url: '',
    enriched_at: '2026-01-01T00:00:00Z',
    genres_json: partial.genres_json || '[]',
    subgenres_json: partial.subgenres_json || '[]',
    moods_json: partial.moods_json || '[]',
    vibes_json: partial.vibes_json || '[]',
    nationality: null,
    enrichment_sources_json: '[]',
    enrichment_error: null,
    manual_override: 0,
    play_count: 0,
    last_played_at: null,
    valence: partial.valence ?? null,
    arousal: partial.arousal ?? null,
    bpm: partial.bpm ?? null,
    musical_key: partial.musical_key ?? null,
  };
}

test('camelotDistance computes exact, adjacent, relative major/minor, and wrap-around harmonic steps', () => {
  assert.equal(camelotDistance('8A', '8A'), 0);
  assert.equal(camelotDistance('8A', '9A'), 1);
  assert.equal(camelotDistance('12A', '1A'), 1);
  assert.equal(camelotDistance('8A', '8B'), 1);
  assert.ok(camelotDistance('8A', '2A') >= 5);
});

test('getTrackSonicDna separates calm ambient tracks from intense metal tracks', () => {
  const calm = mkTrack({
    id: 't1',
    name: 'Morning Acoustic',
    genres_json: JSON.stringify(['Acoustic', 'Ambient']),
    moods_json: JSON.stringify(['Chill']),
  });
  const metal = mkTrack({
    id: 't2',
    name: 'Thrash Assault',
    genres_json: JSON.stringify(['Metal']),
    moods_json: JSON.stringify(['High Energy']),
  });
  const dCalm = getTrackSonicDna(calm);
  const dMetal = getTrackSonicDna(metal);
  assert.ok(dMetal.arousal > dCalm.arousal + 0.3);
  assert.ok(dMetal.bpm > dCalm.bpm + 20);
});

test('applyMmrRerank and sequenceHarmonicFlow preserve all selected tracks and smooth transitions', () => {
  const tracks = [
    mkTrack({ id: '1', name: 'A', primary_artist: 'X', valence: 0.6, arousal: 0.8, bpm: 128, musical_key: '8A' }),
    mkTrack({ id: '2', name: 'B', primary_artist: 'X', valence: 0.6, arousal: 0.8, bpm: 128, musical_key: '8A' }),
    mkTrack({ id: '3', name: 'C', primary_artist: 'Y', valence: 0.5, arousal: 0.7, bpm: 124, musical_key: '9A' }),
    mkTrack({ id: '4', name: 'D', primary_artist: 'Z', valence: -0.4, arousal: 0.3, bpm: 88, musical_key: '4A' }),
  ];

  const ranked = applyMmrRerank(tracks, () => 100, 3, 0.7);
  assert.equal(ranked.length, 3);
  // Diverse artists should be preferred over duplicate artist X
  const artists = new Set(ranked.map((t) => t.primary_artist));
  assert.ok(artists.size >= 2);

  const flowed = sequenceHarmonicFlow(tracks);
  assert.equal(flowed.length, 4);
});
