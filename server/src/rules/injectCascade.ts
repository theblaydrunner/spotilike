import crypto from 'node:crypto';
import { getAllTracks, getManagedPlaylistById } from '../db.js';
import { lookupDeezerBpm } from '../enrichment/deezerBpm.js';
import { callAiPrompt } from '../enrichment/llm.js';
import { getEnrichmentSettings } from '../enrichment/pipeline.js';
import { getTrackSonicDna } from '../enrichment/sonicDna.js';
import { isLikelyUnofficialOrCover, runPublicPlaylistDnaScan } from '../playlistDna.js';
import { addTracksToSpotifyPlaylist, fetchPlaylistTrackIds } from '../spotify.js';
import { suggestTracksWithAi } from '../suggestions/aiCurator.js';
import { resolveTrackToSpotify } from '../suggestions/resolver.js';
import { evaluatePlaylistWithCuration, type PlaylistRule } from './engine.js';
import {
  canonicalTrackFingerprint,
  normalizeArtistSimple,
  type PlaylistCurationFilters,
} from './filters.js';

export type InjectStage1Source = 'free' | 'ai' | 'both';
export type InjectStage2Verify = 'free' | 'ai_deep';

export interface InjectCandidatePreview {
  id: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string | null;
  previewUrl: string | null;
  bpm: number | null;
  fitScore: number; // 0..100
  reason: string;
  source: 'free_dna' | 'ai';
  verifiedBy: 'free_cascade' | 'ai_deep';
}

export interface PlaylistDnaFingerprint {
  avgBpm: number;
  avgValence: number;
  avgArousal: number;
  topGenres: string[];
  topVibes: string[];
}

/**
 * Turns poetic preset titles like "Espresso & Sunrise" + "Warm breakfast & morning coffee soundtrack — Acoustic, Folk, Soul, Jazz"
 * into clean sonic search keywords ("morning coffee acoustic folk soul jazz") so public playlist scanners don't match pop hit song titles.
 */
function deriveSonicDnaQuery(name: string, description: string): string {
  const cleanDesc = description
    .replace(/[—–-]/g, ' ')
    .replace(/\b(warm|gentle|soundtrack|music|songs|tracks|cuts|and|the|for|with|from|your|into|that|this|all|pure|only|zero|plans|boost|draw|clean|line|between|mode|evening)\b/gi, ' ')
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = cleanDesc.split(' ').filter((w) => w.length >= 3);
  if (words.length >= 3) {
    return words.slice(0, 6).join(' ');
  }
  return name;
}

export async function previewCascadeInject(
  playlistId: string,
  options: {
    count: number;
    query?: string;
    stage1Source: InjectStage1Source;
    stage2Verify: InjectStage2Verify;
    maxPerArtist?: number;
  }
): Promise<{
  playlistDna: PlaylistDnaFingerprint;
  candidates: InjectCandidatePreview[];
  stats: { rawScanned: number; filteredOut: number; verifiedCount: number };
}> {
  const record = getManagedPlaylistById(playlistId);
  if (!record) throw new Error('Managed playlist not found.');

  const allTracks = getAllTracks();
  const rule = JSON.parse(record.rule_json) as PlaylistRule;
  const filters = JSON.parse(record.filters_json || '{}') as PlaylistCurationFilters;
  const matched = evaluatePlaylistWithCuration(rule, allTracks, { filters }).tracks;
  const seeds = (matched.length > 0 ? matched : allTracks).slice(0, 30);

  // Build Playlist Sonic DNA Fingerprint from matched supercharged tracks
  let sumBpm = 0;
  let sumV = 0;
  let sumA = 0;
  const genreMap = new Map<string, number>();
  const vibeMap = new Map<string, number>();

  for (const t of seeds) {
    const d = getTrackSonicDna(t);
    sumBpm += d.bpm;
    sumV += d.valence;
    sumA += d.arousal;
    for (const g of JSON.parse(t.genres_json || '[]') as string[]) {
      genreMap.set(g, (genreMap.get(g) || 0) + 1);
    }
    for (const v of JSON.parse(t.vibes_json || '[]') as string[]) {
      vibeMap.set(v, (vibeMap.get(v) || 0) + 1);
    }
  }
  const n = Math.max(1, seeds.length);
  const topOf = (m: Map<string, number>, k: number) =>
    Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, k)
      .map(([x]) => x);

  const playlistDna: PlaylistDnaFingerprint = {
    avgBpm: Math.round(sumBpm / n),
    avgValence: Math.round((sumV / n) * 100) / 100,
    avgArousal: Math.round((sumA / n) * 100) / 100,
    topGenres: topOf(genreMap, 4),
    topVibes: topOf(vibeMap, 5),
  };

  const ownedFps = new Set(allTracks.map((t) => canonicalTrackFingerprint(t)));
  const ownedTitles = new Set(
    allTracks
      .map((t) => canonicalTrackFingerprint(t).split('::')[0] || '')
      .filter((x) => x.length >= 5)
  );

  const count = Math.min(30, Math.max(5, options.count || 10));
  // Build a clean sonic query so poetic titles like "Espresso & Sunrise" don't collide with pop song titles
  const rawQuery = (options.query || filters.autoInfuseQuery || record.name).trim();
  const sonicFallback =
    playlistDna.topGenres.length > 0
      ? `${rawQuery} ${playlistDna.topGenres.slice(0, 2).join(' ')}`
      : rawQuery;
  const query = rawQuery;
  const dnaSearchQuery =
    rawQuery.toLowerCase() === record.name.toLowerCase() && record.description
      ? deriveSonicDnaQuery(record.name, record.description)
      : sonicFallback;
  const enrichSettings = getEnrichmentSettings();
  const hasAi = enrichSettings.ai.provider !== 'none';

  // --- STAGE 1: CANDIDATE SOURCING (Over-fetch ~2.5x so Stage 2 can filter cleanly) ---
  const rawPool: Array<{
    title: string;
    artist: string;
    album: string;
    coverUrl: string | null;
    previewUrl: string | null;
    bpm: number | null;
    baseScore: number;
    reason: string;
    source: 'free_dna' | 'ai';
  }> = [];
  const seenFp = new Set<string>();

  const pushRaw = (item: (typeof rawPool)[number]) => {
    const fp = canonicalTrackFingerprint({ name: item.title, primary_artist: item.artist });
    const titleKey = fp.split('::')[0] || '';
    if (seenFp.has(fp) || ownedFps.has(fp) || (titleKey.length >= 5 && ownedTitles.has(titleKey))) {
      return;
    }
    if (isLikelyUnofficialOrCover({ title: item.title, artist: item.artist, album: item.album })) {
      return;
    }
    seenFp.add(fp);
    rawPool.push(item);
  };

  if (options.stage1Source === 'free' || options.stage1Source === 'both') {
    const report = await runPublicPlaylistDnaScan(dnaSearchQuery, allTracks, {
      sources: { deezer: true, listenbrainz: true, spotify: false },
      depth: count >= 20 ? 'deep' : 'quick',
      hideUnofficialCovers: true,
    });
    for (const d of report.newDiscoveries.slice(0, Math.min(65, count * 3))) {
      pushRaw({
        title: d.title,
        artist: d.artist,
        album: d.album || '',
        coverUrl: d.coverUrl,
        previewUrl: d.previewUrl,
        bpm: d.bpm,
        baseScore: Math.min(92, 62 + d.playlistHits * 10),
        reason: `Crowd DNA (${d.playlistHits} playlist${d.playlistHits === 1 ? '' : 's'})`,
        source: 'free_dna',
      });
    }
  }

  if ((options.stage1Source === 'ai' || options.stage1Source === 'both') && hasAi) {
    // Over-harvest ~2.4x raw candidates so Stage 2 AI Deep Verify still yields the full requested count
    const aiTarget = Math.min(60, Math.max(25, Math.ceil(count * 2.4)));
    const aiHits = await suggestTracksWithAi(
      enrichSettings.ai,
      seeds,
      aiTarget,
      45,
      {
        name: query,
        description: `${record.description || ''} | Target Sonic DNA: ~${playlistDna.avgBpm} BPM, Valence ${playlistDna.avgValence}, Arousal ${playlistDna.avgArousal}, Top Genres: ${playlistDna.topGenres.join(', ')}, Vibes: ${playlistDna.topVibes.join(', ')}. Match the playlist's sonic mood & genre strictly — do NOT match literal title puns.`,
      }
    );
    for (const h of aiHits) {
      pushRaw({
        title: h.title,
        artist: h.artist,
        album: '',
        coverUrl: null,
        previewUrl: null,
        bpm: null,
        baseScore: 78,
        reason: h.reason || 'AI Vibe Match',
        source: 'ai',
      });
    }
  }

  const rawScanned = rawPool.length;
  if (rawScanned === 0) {
    return {
      playlistDna,
      candidates: [],
      stats: { rawScanned: 0, filteredOut: 0, verifiedCount: 0 },
    };
  }

  // --- STAGE 2A: FREE PROGRESSIVE CASCADE (Real Deezer BPM alignment — 0 AI tokens) ---
  const bpmLimit = Math.min(55, Math.max(30, Math.ceil(count * 2.2)), rawPool.length);
  const bpmChecked = await Promise.all(
    rawPool.slice(0, bpmLimit).map(async (c) => {
      let bpm = c.bpm;
      if (!bpm) {
        bpm = await lookupDeezerBpm(c.artist, c.title).catch(() => null);
      }
      let score = c.baseScore;
      let reason = c.reason;
      if (bpm && playlistDna.avgBpm > 0) {
        const diff = Math.abs(bpm - playlistDna.avgBpm);
        if (diff <= 14) {
          score = Math.min(98, score + 10);
          reason = `${reason} · Tempo Lock (${bpm} BPM)`;
        } else if (diff <= 28) {
          score = Math.min(95, score + 3);
        } else if (diff >= 55) {
          score = Math.max(25, score - 22);
        }
      }
      return { ...c, bpm, fitScore: Math.round(score), reason };
    })
  );

  // Drop clearly off-tempo outliers before optional AI verify
  let survivors = bpmChecked.filter((c) => c.fitScore >= 45).sort((a, b) => b.fitScore - a.fitScore);
  let verifiedBy: 'free_cascade' | 'ai_deep' = 'free_cascade';

  // --- STAGE 2B: OPTIONAL AI DEEP VERIFY (1 single batch call for up to ~48 survivors) ---
  if (options.stage2Verify === 'ai_deep' && hasAi && survivors.length > 0) {
    try {
      const verifyBatchSize = Math.min(48, Math.max(24, Math.ceil(count * 1.9)));
      const batch = survivors.slice(0, verifyBatchSize);
      const listText = batch
        .map((c, idx) => `${idx}: "${c.title}" by ${c.artist}${c.bpm ? ` (${c.bpm} BPM)` : ''}`)
        .join('\n');
      const prompt = `You are a music curator verifying candidate songs for a playlist.
Playlist: "${query}"${record.description ? ` — ${record.description}` : ''}
Target Sonic DNA: Avg ${playlistDna.avgBpm} BPM, Valence ${playlistDna.avgValence} (-1 dark to +1 bright), Arousal ${playlistDna.avgArousal} (0 calm to 1 intense), Genres: ${playlistDna.topGenres.join(', ')}, Vibes: ${playlistDna.topVibes.join(', ')}.

Score each candidate 0-100 on how authentically the ACTUAL SONG fits this playlist's vibe & tempo.
Return ONLY a JSON array: [{"i": 0, "score": 88, "reason": "5-word exact vibe reason"}]

Candidates:
${listText}`;

      const raw = await callAiPrompt(enrichSettings.ai, prompt, 0.2);
      const clean = raw
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const s = clean.indexOf('[');
      const e = clean.lastIndexOf(']');
      if (s !== -1 && e > s) {
        const scores = JSON.parse(clean.slice(s, e + 1)) as Array<{
          i?: number;
          score?: number;
          reason?: string;
        }>;
        const scoreMap = new Map<number, { score: number; reason?: string }>();
        for (const item of scores) {
          if (typeof item.i === 'number' && typeof item.score === 'number') {
            scoreMap.set(item.i, {
              score: Math.max(0, Math.min(100, Math.round(item.score))),
              reason: item.reason,
            });
          }
        }
        survivors = batch
          .map((c, idx) => {
            const hit = scoreMap.get(idx);
            if (!hit) return c;
            return {
              ...c,
              fitScore: hit.score,
              reason: hit.reason ? `AI Verified: ${hit.reason}` : c.reason,
            };
          })
          .filter((c) => c.fitScore >= 55)
          .sort((a, b) => b.fitScore - a.fitScore);
        verifiedBy = 'ai_deep';
      }
    } catch {
      // Gracefully keep free cascade scores if AI verify fails
    }
  }

  // --- STAGE 3: ARTIST CAP & FINAL SELECTION (0 tokens) ---
  const maxPerArt = options.maxPerArtist ?? 2;
  const artCounts = new Map<string, number>();
  const finalCandidates: InjectCandidatePreview[] = [];

  for (const s of survivors) {
    if (finalCandidates.length >= count) break;
    const ak = normalizeArtistSimple(s.artist);
    const seen = artCounts.get(ak) || 0;
    if (maxPerArt > 0 && seen >= maxPerArt) continue;
    artCounts.set(ak, seen + 1);
    finalCandidates.push({
      id: crypto.randomUUID(),
      title: s.title,
      artist: s.artist,
      album: s.album,
      coverUrl: s.coverUrl,
      previewUrl: s.previewUrl,
      bpm: s.bpm,
      fitScore: s.fitScore,
      reason: s.reason,
      source: s.source,
      verifiedBy,
    });
  }

  return {
    playlistDna,
    candidates: finalCandidates,
    stats: {
      rawScanned,
      filteredOut: Math.max(0, rawScanned - finalCandidates.length),
      verifiedCount: finalCandidates.length,
    },
  };
}

export async function commitInjectedCandidates(
  playlistId: string,
  tracks: Array<{ title: string; artist: string }>
): Promise<{ injectedCount: number; unresolvedCount: number }> {
  const record = getManagedPlaylistById(playlistId);
  if (!record) throw new Error('Managed playlist not found.');
  const spotifyIds = JSON.parse(record.spotify_playlist_ids_json || '[]') as string[];
  const targetSpotifyId = spotifyIds[0];
  if (!targetSpotifyId) throw new Error('Sync this playlist to Spotify first.');

  const existingIds = await fetchPlaylistTrackIds(targetSpotifyId);
  const uris: string[] = [];
  let unresolvedCount = 0;

  for (const t of tracks) {
    try {
      const hit = await resolveTrackToSpotify(t.title, t.artist, { preferCanonicalAlbum: true });
      const id = hit?.uri?.split(':').pop() || '';
      if (!hit?.uri || (id && existingIds.has(id)) || uris.includes(hit.uri)) {
        if (!hit?.uri) unresolvedCount += 1;
        continue;
      }
      uris.push(hit.uri);
    } catch {
      unresolvedCount += 1;
    }
  }

  if (uris.length > 0) {
    await addTracksToSpotifyPlaylist(targetSpotifyId, uris);
  }

  return { injectedCount: uris.length, unresolvedCount };
}
