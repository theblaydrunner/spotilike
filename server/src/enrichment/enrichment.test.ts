import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  getArtistCache,
  getDb,
  getTrackById,
  updateTrackEnrichment,
  upsertArtistCache,
  upsertTrack,
} from '../db.js';
import { parseAiJsonArray } from './llm.js';
import {
  countryCodeToNationality,
  mapRawTagsToTaxonomy,
  normalizeArtistKey,
} from './taxonomy.js';

test('countryCodeToNationality maps ISO codes to demonyms', () => {
  assert.equal(countryCodeToNationality('AU'), 'Australian');
  assert.equal(countryCodeToNationality('gb'), 'British');
  assert.equal(countryCodeToNationality('US'), 'American');
  assert.equal(countryCodeToNationality('SE'), 'Swedish');
  assert.equal(countryCodeToNationality('ZZ'), null);
});

test('mapRawTagsToTaxonomy maps noisy Last.fm/MusicBrainz tags into canonical genres & moods', () => {
  const result = mapRawTagsToTaxonomy([
    'seen live',
    'thrash metal',
    'heavy metal',
    'aggressive',
    'favorites',
    '80s',
  ]);
  assert.ok(result.genres.includes('Metal'));
  assert.ok(result.moods.includes('High Energy'));
  assert.ok(!result.genres.includes('seen live'));
});

test('parseAiJsonArray parses clean and markdown-fenced JSON arrays', () => {
  const raw = '```json\n[{"id":"t1","genres":["Metal"],"subgenres":["Thrash Metal"],"moods":["High Energy"],"vibes":["Gym PR"],"nationality":"American"}]\n```';
  const parsed = parseAiJsonArray(raw);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 't1');
  assert.deepEqual(parsed[0].genres, ['Metal']);
  assert.equal(parsed[0].nationality, 'American');
});

test('SQLite artist cache and manual track enrichment overrides persist cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spotilike-enrich-'));
  const db = getDb(path.join(tmpDir, 'test.db'));

  const key = normalizeArtistKey('Avenged Sevenfold');
  upsertArtistCache(
    {
      artist_name_norm: key,
      artist_name: 'Avenged Sevenfold',
      mbid: 'mb-1',
      country_code: 'US',
      nationality: 'American',
      tags_json: JSON.stringify(['heavy metal', 'hard rock']),
    },
    db
  );
  const cached = getArtistCache(key, db);
  assert.equal(cached?.nationality, 'American');

  upsertTrack(
    {
      id: 'httk',
      uri: 'spotify:track:httk',
      name: 'Hail to the King',
      artists_json: JSON.stringify([{ id: 'a7x', name: 'Avenged Sevenfold' }]),
      primary_artist: 'Avenged Sevenfold',
      primary_artist_id: 'a7x',
      album_name: 'Hail to the King',
      album_image_url: '',
      release_date: '2013-08-23',
      release_year: 2013,
      decade: '2010s',
      duration_ms: 305000,
      popularity: 85,
      added_at: '2026-12-22T00:00:00Z',
      external_url: 'https://open.spotify.com/track/httk',
    },
    db
  );

  updateTrackEnrichment(
    'httk',
    {
      genres: ['Metal', 'Rock'],
      subgenres: ['Heavy Metal'],
      moods: ['High Energy'],
      vibes: ['Gym PR'],
      nationality: 'American',
      sources: ['musicbrainz', 'manual'],
      manualOverride: true,
    },
    db
  );

  const track = getTrackById('httk', db);
  assert.equal(track?.nationality, 'American');
  assert.equal(track?.manual_override, 1);
  assert.deepEqual(JSON.parse(track?.vibes_json || '[]'), ['Gym PR']);

  db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
