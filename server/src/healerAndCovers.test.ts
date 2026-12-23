import assert from 'node:assert/strict';
import test from 'node:test';
import { pickDefaultPalette } from './coverArt.js';
import { pickBestPlayableReplacement } from './healer.js';
import { formatSpotifyPlaylistTitle } from './rules/syncPlaylists.js';
import type { SpotifyTrackMarketCheck } from './spotify.js';

test('pickDefaultPalette selects mood-appropriate dark palette', () => {
  assert.equal(pickDefaultPalette('genre', 'Heavy Metal').id, 'crimson');
  assert.equal(pickDefaultPalette('mood', 'Late Night Chill').id, 'violet');
  assert.equal(pickDefaultPalette('decade', '1990s').id, 'amber');
  assert.equal(pickDefaultPalette('combination', 'AI Focus').id, 'cyan');
  assert.equal(pickDefaultPalette('living', 'Spotilike Now').id, 'emerald');
});

test('formatSpotifyPlaylistTitle applies prefix cleanly without double-prefixing', () => {
  assert.equal(formatSpotifyPlaylistTitle('90s Rock', 0, ''), '90s Rock');
  assert.equal(formatSpotifyPlaylistTitle('90s Rock', 0, '[SL] '), '[SL] 90s Rock');
  assert.equal(formatSpotifyPlaylistTitle('[SL] 90s Rock', 0, '[SL] '), '[SL] 90s Rock');
  assert.equal(formatSpotifyPlaylistTitle('90s Rock', 1, '[SL] '), '[SL] 90s Rock 2');
});

test('pickBestPlayableReplacement prefers canonical studio album over deluxe/live/unplayable', () => {
  const candidates: SpotifyTrackMarketCheck[] = [
    {
      id: 'dead1',
      uri: 'spotify:track:dead1',
      name: 'Master of Puppets',
      artists: [{ name: 'Metallica' }],
      album: { name: 'Master of Puppets', release_date: '1986-03-03' },
      duration_ms: 515000,
      popularity: 80,
      is_playable: false,
    },
    {
      id: 'live1',
      uri: 'spotify:track:live1',
      name: 'Master of Puppets (Live)',
      artists: [{ name: 'Metallica' }],
      album: { name: 'Live Shit: Binge & Purge', release_date: '1993-11-23' },
      duration_ms: 520000,
      popularity: 65,
      is_playable: true,
    },
    {
      id: 'deluxe1',
      uri: 'spotify:track:deluxe1',
      name: 'Master of Puppets (Remastered)',
      artists: [{ name: 'Metallica' }],
      album: { name: 'Master of Puppets (Deluxe Box Set)', release_date: '2017-11-10' },
      duration_ms: 515000,
      popularity: 76,
      is_playable: true,
    },
    {
      id: 'studio1',
      uri: 'spotify:track:studio1',
      name: 'Master of Puppets',
      artists: [{ name: 'Metallica' }],
      album: { name: 'Master of Puppets', release_date: '1986-03-03' },
      duration_ms: 515000,
      popularity: 82,
      is_playable: true,
    },
  ];

  const picked = pickBestPlayableReplacement(candidates, 'Master of Puppets', 'Metallica', 'old1');
  assert.ok(picked);
  assert.equal(picked.id, 'studio1');
  assert.equal(picked.albumName, 'Master of Puppets');
});

test('pickBestPlayableReplacement returns null when only unrelated tracks exist', () => {
  const candidates: SpotifyTrackMarketCheck[] = [
    {
      id: 'other1',
      uri: 'spotify:track:other1',
      name: 'Completely Different Song',
      artists: [{ name: 'Random Artist' }],
      album: { name: 'Some Album', release_date: '2020-01-01' },
      duration_ms: 200000,
      popularity: 50,
      is_playable: true,
    },
  ];
  const picked = pickBestPlayableReplacement(candidates, 'Master of Puppets', 'Metallica', 'old1');
  assert.equal(picked, null);
});
