import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';
import type { TrackRecord } from '../db.js';
import { resolveRedirectInfo } from '../spotify.js';
import {
  chunkTracksForOverflow,
  evaluatePlaylistRule,
  getSeasonForMonth,
  overflowPlaylistName,
} from './engine.js';

function makeTrack(overrides: Partial<TrackRecord>): TrackRecord {
  return {
    id: overrides.id || 't1',
    uri: `spotify:track:${overrides.id || 't1'}`,
    name: overrides.name || 'Sample Track',
    artists_json: '[]',
    primary_artist: overrides.primary_artist || 'Artist',
    primary_artist_id: 'a1',
    album_name: 'Album',
    album_image_url: '',
    release_date: '2020-01-01',
    release_year: 2020,
    decade: overrides.decade ?? '2020s',
    duration_ms: 200000,
    popularity: 70,
    added_at: overrides.added_at || '2026-12-10T10:00:00Z',
    external_url: 'https://open.spotify.com/track/t1',
    enriched_at: '2026-12-10T10:05:00Z',
    genres_json: overrides.genres_json || '["Rock"]',
    subgenres_json: overrides.subgenres_json || '[]',
    moods_json: overrides.moods_json || '["High Energy"]',
    vibes_json: overrides.vibes_json || '[]',
    nationality: overrides.nationality ?? 'Australian',
    enrichment_sources_json: '["musicbrainz"]',
    enrichment_error: null,
    manual_override: 0,
    play_count: overrides.play_count ?? 0,
    last_played_at: overrides.last_played_at ?? null,
  };
}

test('evaluatePlaylistRule handles mood, genre, decade, nationality, latest, partition, and liked_at', () => {
  const tracks: TrackRecord[] = [
    makeTrack({
      id: '1',
      added_at: '2026-12-20T00:00:00Z',
      decade: '1980s',
      genres_json: '["Metal"]',
      moods_json: '["High Energy"]',
      nationality: 'American',
    }),
    makeTrack({
      id: '2',
      added_at: '2026-07-15T00:00:00Z',
      decade: '2010s',
      genres_json: '["Indie"]',
      moods_json: '["Chill"]',
      nationality: 'Australian',
    }),
    makeTrack({
      id: '3',
      added_at: '2025-01-10T00:00:00Z',
      decade: '1980s',
      genres_json: '["Pop"]',
      moods_json: '["Upbeat"]',
      nationality: 'Swedish',
    }),
  ];

  assert.deepEqual(
    evaluatePlaylistRule({ category: 'genre', value: 'Metal' }, tracks).map((t) => t.id),
    ['1']
  );
  assert.deepEqual(
    evaluatePlaylistRule({ category: 'mood', value: 'Chill' }, tracks).map((t) => t.id),
    ['2']
  );
  assert.deepEqual(
    evaluatePlaylistRule({ category: 'decade', value: '1980s' }, tracks).map((t) => t.id),
    ['1', '3']
  );
  assert.deepEqual(
    evaluatePlaylistRule({ category: 'nationality', value: 'Australian' }, tracks).map((t) => t.id),
    ['2']
  );
  assert.deepEqual(
    evaluatePlaylistRule({ category: 'latest', count: 2 }, tracks).map((t) => t.id),
    ['1', '2']
  );
  assert.deepEqual(
    evaluatePlaylistRule(
      { category: 'liked_at', granularity: 'year', year: 2026 },
      tracks
    ).map((t) => t.id),
    ['1', '2']
  );
  assert.equal(getSeasonForMonth(12, 'north'), 'Winter');
  assert.equal(getSeasonForMonth(12, 'south'), 'Summer');
  assert.equal(
    evaluatePlaylistRule({ category: 'everything' }, tracks).length,
    3
  );
  assert.deepEqual(
    evaluatePlaylistRule({ category: 'partition', size: 10, partitionIndex: 1 }, tracks).map(
      (t) => t.id
    ),
    ['3', '2', '1']
  );
});

test('chunkTracksForOverflow splits past 10k and names overflow playlists properly', () => {
  const tracks = Array.from({ length: 5 }, (_, i) => makeTrack({ id: String(i) }));
  const chunks = chunkTracksForOverflow(tracks, 2);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 2);
  assert.equal(chunks[2].length, 1);
  assert.equal(overflowPlaylistName('Everything', 0), 'Everything');
  assert.equal(overflowPlaylistName('Everything', 1), 'Everything 2');
});

test('resolveRedirectInfo converts LAN HTTP origins to Spotify-safe 127.0.0.1 loopback', () => {
  const fakeReq = {
    protocol: 'http',
    headers: {},
    get: (h: string) => (h.toLowerCase() === 'host' ? '192.168.1.237:8788' : undefined),
  } as unknown as Request;

  const info = resolveRedirectInfo(fakeReq);
  assert.equal(info.isLanHttp, true);
  assert.equal(info.redirectUri, 'http://127.0.0.1:8788/api/auth/callback');
});
