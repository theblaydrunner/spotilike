import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDeezerRank } from './deezer.js';
import {
  pickBestSpotifyCandidate,
  type SpotifySearchTrackCandidate,
} from './resolver.js';

test('normalizeDeezerRank scales Deezer ranks into 0-100 popularity scores', () => {
  assert.equal(normalizeDeezerRank(900_000), 100);
  assert.equal(normalizeDeezerRank(450_000), 50);
  assert.equal(normalizeDeezerRank(0), 30);
});

test('Canonical Album Officialness Resolver picks original studio album over Deluxe/Compilation/Live', () => {
  const candidates: SpotifySearchTrackCandidate[] = [
    {
      id: 'comp',
      uri: 'spotify:track:comp',
      name: 'Hail to the King',
      popularity: 72,
      artists: [{ name: 'Avenged Sevenfold' }],
      album: { name: 'Rock Greatest Hits Compilation', album_type: 'compilation' },
    },
    {
      id: 'deluxe',
      uri: 'spotify:track:deluxe',
      name: 'Hail to the King',
      popularity: 82,
      artists: [{ name: 'Avenged Sevenfold' }],
      album: { name: 'Hail to the King (Deluxe Edition)', album_type: 'album' },
    },
    {
      id: 'live',
      uri: 'spotify:track:live',
      name: 'Hail to the King (Live)',
      popularity: 75,
      artists: [{ name: 'Avenged Sevenfold' }],
      album: { name: 'Live in the LBC', album_type: 'album' },
    },
    {
      id: 'studio',
      uri: 'spotify:track:studio',
      name: 'Hail to the King',
      popularity: 84,
      artists: [{ name: 'Avenged Sevenfold' }],
      album: { name: 'Hail to the King', album_type: 'album' },
    },
  ];

  const picked = pickBestSpotifyCandidate(candidates, 'Hail to the King', 'Avenged Sevenfold', true);
  assert.equal(picked?.id, 'studio');
});
