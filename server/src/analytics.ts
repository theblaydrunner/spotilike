import type { TrackRecord } from './db.js';
import { getTrackSonicDna } from './enrichment/sonicDna.js';
import {
  canonicalTrackFingerprint,
  scoreTrackOfficialness,
} from './rules/filters.js';

export interface DuplicateCluster {
  fingerprint: string;
  canonicalTitle: string;
  primaryArtist: string;
  recommendedKeepId: string;
  tracks: Array<{
    id: string;
    name: string;
    primaryArtist: string;
    albumName: string;
    albumImageUrl: string;
    releaseYear: number | null;
    popularity: number;
    playCount: number;
    lastPlayedAt: string | null;
    addedAt: string;
    externalUrl: string;
    officialnessScore: number;
    recommended: boolean;
    earliestLiked: boolean;
  }>;
}

export function findDuplicateEditionClusters(
  allTracks: TrackRecord[],
  prefer: 'officialness' | 'most_played' | 'earliest_liked' = 'officialness'
): DuplicateCluster[] {
  const groups = new Map<string, TrackRecord[]>();
  for (const t of allTracks) {
    const fp = canonicalTrackFingerprint(t);
    if (!fp || fp.startsWith('::')) continue;
    const list = groups.get(fp) || [];
    list.push(t);
    groups.set(fp, list);
  }

  const clusters: DuplicateCluster[] = [];
  for (const [fp, tracks] of groups.entries()) {
    if (tracks.length < 2) continue;

    const earliestTrackId = [...tracks].sort((a, b) => a.added_at.localeCompare(b.added_at))[0].id;

    const scored = tracks
      .map((t) => ({
        track: t,
        score: scoreTrackOfficialness(t),
      }))
      .sort((a, b) => {
        if (prefer === 'most_played') {
          const diff = (b.track.play_count || 0) - (a.track.play_count || 0);
          if (diff !== 0) return diff;
        } else if (prefer === 'earliest_liked') {
          const diff = a.track.added_at.localeCompare(b.track.added_at);
          if (diff !== 0) return diff;
        }
        return b.score - a.score;
      });

    const bestId = scored[0].track.id;
    clusters.push({
      fingerprint: fp,
      canonicalTitle: scored[0].track.name,
      primaryArtist: scored[0].track.primary_artist,
      recommendedKeepId: bestId,
      tracks: scored.map(({ track, score }) => ({
        id: track.id,
        name: track.name,
        primaryArtist: track.primary_artist,
        albumName: track.album_name,
        albumImageUrl: track.album_image_url,
        releaseYear: track.release_year,
        popularity: track.popularity,
        playCount: track.play_count || 0,
        lastPlayedAt: track.last_played_at || null,
        addedAt: track.added_at,
        externalUrl: track.external_url,
        officialnessScore: score,
        recommended: track.id === bestId,
        earliestLiked: track.id === earliestTrackId,
      })),
    });
  }

  return clusters.sort((a, b) => b.tracks.length - a.tracks.length);
}

export function computeLibraryAnalytics(allTracks: TrackRecord[]) {
  const decades = new Map<string, number>();
  const genres = new Map<string, number>();
  const subgenres = new Map<string, number>();
  const moods = new Map<string, number>();
  const vibes = new Map<string, number>();
  const camelotKeys = new Map<string, number>();
  const nationalities = new Map<string, number>();
  const artists = new Map<string, number>();
  const monthlyVelocity = new Map<string, number>();

  let totalDurationMs = 0;
  let enrichedCount = 0;
  let totalTrackedPlays = 0;
  let sumBpm = 0;
  let sumValence = 0;
  let sumArousal = 0;
  let aiMeasuredCount = 0;
  let bpmMeasuredCount = 0;

  const bpmBuckets: Record<string, number> = {
    '<80 (Slow)': 0,
    '80–100': 0,
    '100–120': 0,
    '120–140': 0,
    '140+ (Fast)': 0,
  };
  const durationBuckets: Record<string, number> = {
    '<2:30': 0,
    '2:30–4:00': 0,
    '4:00–6:00': 0,
    '6:00+': 0,
  };
  const quadrants: Record<string, number> = {
    'Euphoric & Hype': 0,
    'Warm & Peaceful': 0,
    'Melancholic & Deep': 0,
    'Intense & Brooding': 0,
  };
  const unplayedByArtist = new Map<string, number>();

  for (const t of allTracks) {
    totalDurationMs += t.duration_ms || 0;
    totalTrackedPlays += t.play_count || 0;
    if (t.enriched_at) enrichedCount += 1;

    const dna = getTrackSonicDna(t);
    sumBpm += dna.bpm;
    sumValence += dna.valence;
    sumArousal += dna.arousal;
    if ((t.enrichment_sources_json || '').includes('ai_dna')) aiMeasuredCount += 1;
    if ((t.enrichment_sources_json || '').includes('deezer_bpm')) bpmMeasuredCount += 1;
    camelotKeys.set(dna.camelotKey, (camelotKeys.get(dna.camelotKey) || 0) + 1);

    if (dna.bpm < 80) bpmBuckets['<80 (Slow)'] += 1;
    else if (dna.bpm < 100) bpmBuckets['80–100'] += 1;
    else if (dna.bpm < 120) bpmBuckets['100–120'] += 1;
    else if (dna.bpm < 140) bpmBuckets['120–140'] += 1;
    else bpmBuckets['140+ (Fast)'] += 1;

    const durSec = (t.duration_ms || 0) / 1000;
    if (durSec < 150) durationBuckets['<2:30'] += 1;
    else if (durSec < 240) durationBuckets['2:30–4:00'] += 1;
    else if (durSec < 360) durationBuckets['4:00–6:00'] += 1;
    else durationBuckets['6:00+'] += 1;

    if (dna.valence >= 0 && dna.arousal >= 0.5) quadrants['Euphoric & Hype'] += 1;
    else if (dna.valence >= 0 && dna.arousal < 0.5) quadrants['Warm & Peaceful'] += 1;
    else if (dna.valence < 0 && dna.arousal < 0.5) quadrants['Melancholic & Deep'] += 1;
    else quadrants['Intense & Brooding'] += 1;

    if ((t.play_count || 0) === 0 && t.primary_artist) {
      unplayedByArtist.set(t.primary_artist, (unplayedByArtist.get(t.primary_artist) || 0) + 1);
    }

    if (t.decade) decades.set(t.decade, (decades.get(t.decade) || 0) + 1);
    if (t.nationality) nationalities.set(t.nationality, (nationalities.get(t.nationality) || 0) + 1);
    if (t.primary_artist) artists.set(t.primary_artist, (artists.get(t.primary_artist) || 0) + 1);

    const monthKey = (t.added_at || '').slice(0, 7); // YYYY-MM
    if (/^\d{4}-\d{2}$/.test(monthKey)) {
      monthlyVelocity.set(monthKey, (monthlyVelocity.get(monthKey) || 0) + 1);
    }

    for (const g of JSON.parse(t.genres_json || '[]') as string[]) {
      genres.set(g, (genres.get(g) || 0) + 1);
    }
    for (const sg of JSON.parse(t.subgenres_json || '[]') as string[]) {
      subgenres.set(sg, (subgenres.get(sg) || 0) + 1);
    }
    for (const m of JSON.parse(t.moods_json || '[]') as string[]) {
      moods.set(m, (moods.get(m) || 0) + 1);
    }
    for (const v of JSON.parse(t.vibes_json || '[]') as string[]) {
      vibes.set(v, (vibes.get(v) || 0) + 1);
    }
  }

  const toSorted = (m: Map<string, number>, limit = 15) =>
    Array.from(m.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);

  const decadesSorted = Array.from(decades.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const velocitySorted = Array.from(monthlyVelocity.entries())
    .map(([month, count]) => ({ month, count }))
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-18);

  const duplicateClusters = findDuplicateEditionClusters(allTracks);
  const extraDuplicateTracks = duplicateClusters.reduce(
    (sum, c) => sum + (c.tracks.length - 1),
    0
  );

  const topPlayedTracks = [...allTracks]
    .filter((t) => (t.play_count || 0) > 0)
    .sort((a, b) => (b.play_count || 0) - (a.play_count || 0))
    .slice(0, 15)
    .map((t) => ({ label: `${t.name} — ${t.primary_artist}`, count: t.play_count || 0 }));

  return {
    totalTracks: allTracks.length,
    enrichedCount,
    enrichmentPct: allTracks.length > 0 ? Math.round((enrichedCount / allTracks.length) * 100) : 0,
    totalHours: Math.round((totalDurationMs / 3_600_000) * 10) / 10,
    totalTrackedPlays,
    uniqueArtists: artists.size,
    duplicateClusterCount: duplicateClusters.length,
    extraDuplicateTracks,
    decades: decadesSorted,
    topGenres: toSorted(genres, 15),
    topSubgenres: toSorted(subgenres, 15),
    topMoods: toSorted(moods, 10),
    topVibes: toSorted(vibes, 15),
    topNationalities: toSorted(nationalities, 15),
    topArtists: toSorted(artists, 15),
    topPlayedTracks,
    monthlyVelocity: velocitySorted,
    sonicProfile: {
      avgBpm: allTracks.length > 0 ? Math.round(sumBpm / allTracks.length) : 0,
      avgValence: allTracks.length > 0 ? Math.round((sumValence / allTracks.length) * 100) / 100 : 0,
      avgArousal: allTracks.length > 0 ? Math.round((sumArousal / allTracks.length) * 100) / 100 : 0,
      aiMeasuredCount,
      bpmMeasuredCount,
      topKeys: toSorted(camelotKeys, 8),
      bpmDistribution: Object.entries(bpmBuckets).map(([label, count]) => ({ label, count })),
      durationDistribution: Object.entries(durationBuckets).map(([label, count]) => ({ label, count })),
      quadrantBreakdown: Object.entries(quadrants).map(([label, count]) => ({ label, count })),
      topUnplayedArtists: toSorted(unplayedByArtist, 10),
    },
  };
}
