import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPlaylistRuleFromBrainNode, buildSonicBrainGraph } from './brain.js';
import type { TrackRecord } from './db.js';

function mkTrack(overrides: Partial<TrackRecord>): TrackRecord {
  return {
    id: overrides.id || 't1',
    uri: `spotify:track:${overrides.id || 't1'}`,
    name: overrides.name || 'Track',
    artists_json: JSON.stringify([overrides.primary_artist || 'Artist']),
    primary_artist: overrides.primary_artist || 'Artist',
    primary_artist_id: 'a1',
    album_name: overrides.album_name || 'Album',
    album_image_url: '',
    release_date: '1991-01-01',
    release_year: 1991,
    decade: overrides.decade ?? '1990s',
    duration_ms: 210000,
    popularity: 75,
    added_at: '2025-01-01T00:00:00Z',
    external_url: '',
    enriched_at: '2025-01-02T00:00:00Z',
    genres_json: overrides.genres_json || JSON.stringify(['Metal']),
    subgenres_json: '[]',
    moods_json: overrides.moods_json || JSON.stringify(['Energetic']),
    vibes_json: '[]',
    nationality: 'American',
    enrichment_sources_json: '[]',
    enrichment_error: null,
    manual_override: 0,
    play_count: overrides.play_count ?? 5,
    last_played_at: null,
  };
}

test('buildSonicBrainGraph constructs hubs, artist nodes, and peer similarity edges', () => {
  const tracks = [
    mkTrack({ id: '1', name: 'Enter Sandman', primary_artist: 'Metallica', play_count: 10 }),
    mkTrack({ id: '2', name: 'Master of Puppets', primary_artist: 'Metallica', play_count: 15 }),
    mkTrack({ id: '3', name: 'Holy Wars', primary_artist: 'Megadeth', play_count: 8 }),
    mkTrack({
      id: '4',
      name: 'Nights',
      primary_artist: 'Frank Ocean',
      genres_json: JSON.stringify(['R&B']),
      moods_json: JSON.stringify(['Chill']),
      decade: '2010s',
    }),
  ];

  const graph = buildSonicBrainGraph(tracks, { maxArtists: 50, focus: 'all' });
  assert.equal(graph.stats.artistNodes, 3);
  assert.ok(graph.nodes.some((n) => n.id === 'genre:Metal'));
  assert.ok(graph.nodes.some((n) => n.id === 'artist:Metallica' && n.playCount === 25));

  // Metallica and Megadeth share Metal + Energetic + 1990s -> similarity edge exists
  const hasSimEdge = graph.edges.some(
    (e) =>
      e.kind === 'similarity' &&
      ((e.source === 'artist:Metallica' && e.target === 'artist:Megadeth') ||
        (e.source === 'artist:Megadeth' && e.target === 'artist:Metallica'))
  );
  assert.equal(hasSimEdge, true);
});

test('buildPlaylistRuleFromBrainNode builds valid rules for every node kind', () => {
  const g = buildPlaylistRuleFromBrainNode('genre', 'Metal');
  assert.equal(g.rule.category, 'genre');

  const m = buildPlaylistRuleFromBrainNode('mood', 'Chill');
  assert.equal(m.rule.category, 'mood');

  const d = buildPlaylistRuleFromBrainNode('decade', '1990s');
  assert.equal(d.rule.category, 'decade');

  const a = buildPlaylistRuleFromBrainNode('artist', 'Metallica');
  assert.equal(a.rule.category, 'combination');
});
