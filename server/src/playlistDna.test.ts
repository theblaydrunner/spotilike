import assert from 'node:assert/strict';
import test from 'node:test';
import type { TrackRecord } from './db.js';
import {
  expandDnaSearchQueries,
  isLikelyUnofficialOrCover,
  synthesizePlaylistDna,
} from './playlistDna.js';

function mkTrack(overrides: Partial<TrackRecord>): TrackRecord {
  return {
    id: overrides.id || 't1',
    uri: `spotify:track:${overrides.id || 't1'}`,
    name: overrides.name || 'Track',
    artists_json:
      overrides.artists_json || JSON.stringify([overrides.primary_artist || 'Artist']),
    primary_artist: overrides.primary_artist || 'Artist',
    primary_artist_id: 'a1',
    album_name: overrides.album_name || 'Album',
    album_image_url: '',
    release_date: '2018-01-01',
    release_year: 2018,
    decade: overrides.decade ?? '2010s',
    duration_ms: 210000,
    popularity: 75,
    added_at: '2025-01-01T00:00:00Z',
    external_url: '',
    enriched_at: '2025-01-02T00:00:00Z',
    genres_json: overrides.genres_json || JSON.stringify(['Electronic']),
    subgenres_json: '[]',
    moods_json: overrides.moods_json || JSON.stringify(['Chill']),
    vibes_json: '[]',
    nationality: 'French',
    enrichment_sources_json: '[]',
    enrichment_error: null,
    manual_override: 0,
    play_count: 5,
    last_played_at: null,
  };
}

test('synthesizePlaylistDna ranks consensus matches, new crowd favorites, BPM, and overlap %', () => {
  const library = [
    mkTrack({ id: 'lib1', name: 'Nightcall', primary_artist: 'Kavinsky' }),
    mkTrack({ id: 'lib2', name: 'Odd Look', primary_artist: 'Kavinsky' }),
  ];

  const report = synthesizePlaylistDna(
    '2AM Night Drive',
    [
      {
        id: 'dz:1',
        source: 'deezer',
        name: 'Night Drive Classics',
        creator: 'Deezer',
        description: 'Late night synth',
        imageUrl: '',
        externalUrl: 'https://deezer.com/playlist/1',
        tracks: [
          {
            title: 'Nightcall',
            artist: 'Kavinsky',
            album: 'OutRun',
            bpm: 91,
            popularity: 85,
            previewUrl: 'https://preview/1',
            coverUrl: null,
            source: 'deezer',
            playlistName: 'Night Drive Classics',
          },
          {
            title: 'A Real Hero',
            artist: 'College',
            album: 'Drive OST',
            bpm: 99,
            popularity: 80,
            previewUrl: 'https://preview/2',
            coverUrl: null,
            source: 'deezer',
            playlistName: 'Night Drive Classics',
          },
        ],
      },
      {
        id: 'lb:2',
        source: 'listenbrainz',
        name: 'Midnight Highway',
        creator: 'Community',
        description: '',
        imageUrl: '',
        externalUrl: 'https://listenbrainz.org/playlist/2',
        tracks: [
          {
            title: 'Nightcall (Remastered)',
            artist: 'Kavinsky',
            album: 'OutRun',
            bpm: null,
            popularity: 70,
            previewUrl: null,
            coverUrl: null,
            source: 'listenbrainz',
            playlistName: 'Midnight Highway',
          },
          {
            title: 'A Real Hero',
            artist: 'College',
            album: 'Drive OST',
            bpm: null,
            popularity: 70,
            previewUrl: null,
            coverUrl: null,
            source: 'listenbrainz',
            playlistName: 'Midnight Highway',
          },
        ],
      },
    ],
    library
  );

  assert.equal(report.scannedPlaylists.length, 2);
  assert.equal(report.scannedPlaylists[0].overlapPct, 50);
  assert.equal(report.dnaSummary.avgBpm, 95);

  // Nightcall should be #1 exact consensus match (2 playlists), Odd Look added via Artist DNA
  assert.equal(report.libraryMatches[0].name, 'Nightcall');
  assert.equal(report.libraryMatches[0].matchKind, 'exact_track');
  assert.equal(report.libraryMatches[0].playlistHits, 2);
  assert.ok(
    report.libraryMatches.some((m) => m.name === 'Odd Look' && m.matchKind === 'artist_dna')
  );

  // A Real Hero should be #1 unowned crowd favorite with 2 playlist hits across 2 sources
  assert.equal(report.newDiscoveries[0].title, 'A Real Hero');
  assert.equal(report.newDiscoveries[0].playlistHits, 2);
  assert.equal(report.newDiscoveries[0].sources.length, 2);
  assert.ok(report.dnaSummary.suggestedRuleGroups.length > 0);
});

test('expandDnaSearchQueries expands compound themes and cover/owned filters block leaks', () => {
  const expanded = expandDnaSearchQueries('Boss Fight & Gaming');
  assert.deepEqual(expanded, ['Boss Fight Gaming', 'Boss Fight', 'Gaming']);

  assert.equal(
    isLikelyUnofficialOrCover({ title: 'Halo Theme', artist: 'Epikus', album: 'Epic Covers' }),
    true
  );

  const library = [
    mkTrack({
      id: 'ff16',
      name: 'Find the Flame',
      primary_artist: 'Masayoshi Soken',
      artists_json: JSON.stringify(['Masayoshi Soken', 'FINAL FANTASY XVI']),
    }),
  ];

  const report = synthesizePlaylistDna(
    'Boss Fight & Gaming',
    [
      {
        id: 'dz:99',
        source: 'deezer',
        name: 'Boss Fight',
        creator: 'User',
        description: '',
        imageUrl: '',
        externalUrl: '',
        tracks: [
          {
            title: 'Find the Flame',
            artist: 'FINAL FANTASY XVI',
            album: 'FFXVI OST',
            bpm: null,
            popularity: 70,
            previewUrl: null,
            coverUrl: null,
            source: 'deezer',
            playlistName: 'Boss Fight',
          },
          {
            title: 'Halo Theme',
            artist: 'Epikus',
            album: 'Gaming Covers',
            bpm: null,
            popularity: 60,
            previewUrl: null,
            coverUrl: null,
            source: 'deezer',
            playlistName: 'Boss Fight',
          },
        ],
      },
    ],
    library
  );

  // Find the Flame must be matched in Library Matches, NOT New Crowd Favorites
  assert.equal(report.libraryMatches.length, 1);
  assert.equal(report.libraryMatches[0].name, 'Find the Flame');
  // Both Find the Flame and Halo Theme (Epikus cover) must be excluded from New Crowd Favorites
  assert.equal(report.newDiscoveries.length, 0);
});
