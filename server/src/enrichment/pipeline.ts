import {
  getAllSettings,
  getAllTracks,
  getTrackById,
  getUnenrichedTracks,
  updateTrackEnrichment,
  type TrackRecord,
} from '../db.js';
import {
  getDefaultModelForProvider,
  tagTracksWithAi,
  type AiProviderConfig,
  type AiProviderType,
  type AiTrackTagOutput,
} from './llm.js';
import { lookupDeezerBpm } from './deezerBpm.js';
import { lookupItunesGenre } from './itunes.js';
import { lookupLastFmTags } from './lastfm.js';
import { lookupArtistMusicBrainz } from './musicbrainz.js';
import { getTrackSonicDna } from './sonicDna.js';
import { inferMoodsFromGenresAndSubgenres, uniqueStrings } from './taxonomy.js';

export interface EnrichmentSettings {
  autoRun: boolean;
  aiAutoTag: boolean;
  musicbrainzEnabled: boolean;
  itunesEnabled: boolean;
  deezerBpmEnabled: boolean;
  lastfmApiKey: string;
  ai: AiProviderConfig;
}

export interface EnrichmentProgress {
  running: boolean;
  processed: number;
  totalTarget: number;
  currentTrack: string | null;
  startedAt: string | null;
  lastFinishedAt: string | null;
  lastError: string | null;
}

const progress: EnrichmentProgress = {
  running: false,
  processed: 0,
  totalTarget: 0,
  currentTrack: null,
  startedAt: null,
  lastFinishedAt: null,
  lastError: null,
};

let stopRequested = false;

export function getEnrichmentProgress(): EnrichmentProgress {
  return { ...progress };
}

export function requestStopEnrichment(): void {
  if (progress.running) {
    stopRequested = true;
  }
}

export function getEnrichmentSettings(): EnrichmentSettings {
  const all = getAllSettings();
  const provider = (all.ai_provider || 'none') as AiProviderType;
  let model = (all.ai_model || getDefaultModelForProvider(provider)).trim();
  if (provider === 'gemini' && (model === 'gemini-2.5-flash' || model === 'gemini-2.0-flash')) {
    model = 'gemini-3.5-flash-lite';
  }
  return {
    autoRun: all.enrichment_auto_run !== 'false',
    aiAutoTag: all.ai_auto_tag !== 'false',
    musicbrainzEnabled: all.musicbrainz_enabled !== 'false',
    itunesEnabled: all.itunes_enabled !== 'false',
    deezerBpmEnabled: all.deezer_bpm_enabled !== 'false',
    lastfmApiKey: (all.lastfm_api_key || '').trim(),
    ai: {
      provider,
      apiKey: (all.ai_api_key || '').trim(),
      model,
      baseUrl: (all.ai_base_url || '').trim(),
    },
  };
}

async function enrichTrackCollection(
  tracks: TrackRecord[],
  settings: EnrichmentSettings,
  forceAi = false
): Promise<void> {
  // Process in chunks of 15 so AI batching stays fast & compact
  const chunkSize = 15;
  for (let i = 0; i < tracks.length; i += chunkSize) {
    if (stopRequested) break;
    const chunk = tracks.slice(i, i + chunkSize);

    // Optional AI batch call for the whole chunk (only when AI auto-tag is enabled or explicitly forced)
    let aiMap = new Map<string, AiTrackTagOutput>();
    if (settings.ai.provider !== 'none' && (settings.aiAutoTag || forceAi)) {
      try {
        aiMap = await tagTracksWithAi(
          settings.ai,
          chunk.map((t) => ({
            id: t.id,
            name: t.name,
            artist: t.primary_artist,
            album: t.album_name,
            releaseYear: t.release_year,
          }))
        );
      } catch (err) {
        progress.lastError = err instanceof Error ? err.message : String(err);
      }
    }

    for (const track of chunk) {
      if (stopRequested) break;
      progress.currentTrack = `${track.primary_artist} — ${track.name}`;

      const genres: string[] = [];
      const subgenres: string[] = [];
      const moods: string[] = [];
      const vibes: string[] = [];
      const sources: string[] = [];
      let nationality: string | null = null;
      let trackError: string | null = null;

      // 1. MusicBrainz (cached per artist)
      if (settings.musicbrainzEnabled) {
        try {
          const mb = await lookupArtistMusicBrainz(track.primary_artist);
          if (mb.nationality) nationality = mb.nationality;
          genres.push(...mb.genres);
          subgenres.push(...mb.subgenres);
          moods.push(...mb.moods);
          sources.push('musicbrainz');
        } catch (err) {
          trackError = err instanceof Error ? err.message : String(err);
        }
      }

      // 1b. iTunes Search (free, no key — reliable primary genre)
      if (settings.itunesEnabled) {
        try {
          const it = await lookupItunesGenre(track.primary_artist, track.name);
          genres.push(...it.genres);
          subgenres.push(...it.subgenres);
          moods.push(...it.moods);
          if (it.primaryGenre) sources.push('itunes');
        } catch {
          // non-fatal
        }
      }

      // 1c. Free measured BPM from Deezer (zero-key, works with or without AI)
      let measuredBpm: number | null = track.bpm ?? null;
      if (settings.deezerBpmEnabled && !measuredBpm) {
        try {
          const dzBpm = await lookupDeezerBpm(track.primary_artist, track.name);
          if (dzBpm) {
            measuredBpm = dzBpm;
            sources.push('deezer_bpm');
          }
        } catch {
          // non-fatal
        }
      }

      // 2. Last.fm (optional API key)
      if (settings.lastfmApiKey) {
        try {
          const lfm = await lookupLastFmTags(track.primary_artist, track.name, settings.lastfmApiKey);
          genres.push(...lfm.genres);
          subgenres.push(...lfm.subgenres);
          moods.push(...lfm.moods);
          sources.push('lastfm');
        } catch (err) {
          trackError = err instanceof Error ? err.message : String(err);
        }
      }

      // 3. Optional AI batch output (track-specific AI moods take priority over generic genre fallbacks)
      const aiTag = aiMap.get(track.id);
      if (aiTag) {
        genres.push(...aiTag.genres);
        subgenres.push(...aiTag.subgenres);
        if (aiTag.moods.length > 0) {
          moods.splice(0, moods.length, ...aiTag.moods);
        }
        vibes.push(...aiTag.vibes);
        if (!nationality && aiTag.nationality) {
          nationality = aiTag.nationality;
        }
        sources.push(`ai:${settings.ai.provider}`);
        if (aiTag.valence !== null && aiTag.valence !== undefined) {
          sources.push('ai_dna');
        }
      }

      const finalGenres = uniqueStrings(genres, 6);
      const finalSubgenres = uniqueStrings(subgenres, 8);
      const finalMoods = uniqueStrings(moods, 4);
      const finalVibes = uniqueStrings(vibes, 6);

      // Compute baseline Sonic DNA so even non-AI tracks always have persisted valence/arousal/bpm/key
      const baseline = getTrackSonicDna({
        ...track,
        genres_json: JSON.stringify(finalGenres),
        subgenres_json: JSON.stringify(finalSubgenres),
        moods_json: JSON.stringify(finalMoods),
        vibes_json: JSON.stringify(finalVibes),
        valence: null,
        arousal: null,
        bpm: null,
        musical_key: null,
      });

      updateTrackEnrichment(track.id, {
        genres: finalGenres,
        subgenres: finalSubgenres,
        moods: finalMoods,
        vibes: finalVibes,
        nationality,
        sources: uniqueStrings(sources, 7),
        error: trackError,
        valence: aiTag?.valence ?? baseline.valence,
        arousal: aiTag?.arousal ?? baseline.arousal,
        bpm: measuredBpm ?? aiTag?.bpm ?? baseline.bpm,
        musicalKey: aiTag?.camelotKey ?? baseline.camelotKey,
      });

      progress.processed += 1;
    }
  }
}

export async function runEnrichmentBatch(options?: {
  limit?: number;
  force?: boolean;
}): Promise<{ processed: number }> {
  if (progress.running) {
    throw new Error('Enrichment is already running.');
  }

  const settings = getEnrichmentSettings();
  const limit = Math.min(2000, Math.max(1, options?.limit ?? 100));
  const tracks = getUnenrichedTracks(limit, Boolean(options?.force));

  if (tracks.length === 0) {
    return { processed: 0 };
  }

  stopRequested = false;
  progress.running = true;
  progress.processed = 0;
  progress.totalTarget = tracks.length;
  progress.currentTrack = null;
  progress.startedAt = new Date().toISOString();
  progress.lastError = null;

  try {
    await enrichTrackCollection(tracks, settings);
    return { processed: progress.processed };
  } catch (err) {
    progress.lastError = err instanceof Error ? err.message : String(err);
    throw err;
  } finally {
    progress.running = false;
    progress.currentTrack = null;
    progress.lastFinishedAt = new Date().toISOString();
    stopRequested = false;
  }
}

export async function enrichSingleTrackById(trackId: string): Promise<TrackRecord | null> {
  const track = getTrackById(trackId);
  if (!track) return null;

  const settings = getEnrichmentSettings();
  await enrichTrackCollection([track], settings, true);
  return getTrackById(trackId);
}

/**
 * One-time bespoke AI Deep Tagging: only targets tracks that have NOT yet been AI-tagged
 * (no `ai:` entry in enrichment_sources_json), batched 25 tracks per LLM call to minimize tokens.
 * Replaces generic genre-inferred moods with accurate song-level moods, and adds bespoke subgenres & vibes.
 */
export async function runAiDeepTagBatch(options?: {
  limit?: number;
  force?: boolean;
}): Promise<{ processed: number; totalTarget: number }> {
  if (progress.running) {
    throw new Error('Enrichment is already running.');
  }

  const settings = getEnrichmentSettings();
  if (settings.ai.provider === 'none') {
    throw new Error('Configure an AI provider (e.g. Google Gemini) in Settings first.');
  }

  const limit = Math.min(5000, Math.max(1, options?.limit ?? 100));
  const force = Boolean(options?.force);
  const candidates = getAllTracks()
    .filter((t) => {
      if (t.manual_override === 1) return false;
      if (force) return true;
      const sources = JSON.parse(t.enrichment_sources_json || '[]') as string[];
      // Skip tracks that already have AI Sonic DNA (prevents re-tagging & saves tokens, while allowing pre-v2.4 tracks to upgrade once)
      return !sources.includes('ai_dna');
    })
    .slice(0, limit);

  if (candidates.length === 0) {
    return { processed: 0, totalTarget: 0 };
  }

  stopRequested = false;
  progress.running = true;
  progress.processed = 0;
  progress.totalTarget = candidates.length;
  progress.currentTrack = null;
  progress.startedAt = new Date().toISOString();
  progress.lastError = null;

  try {
    const chunkSize = 25;
    for (let i = 0; i < candidates.length; i += chunkSize) {
      if (stopRequested) break;
      const chunk = candidates.slice(i, i + chunkSize);
      progress.currentTrack = `AI tagging batch ${Math.floor(i / chunkSize) + 1} (${chunk[0].primary_artist} — ${chunk[0].name}...)`;

      const aiMap = await tagTracksWithAi(
        settings.ai,
        chunk.map((t) => ({
          id: t.id,
          name: t.name,
          artist: t.primary_artist,
          album: t.album_name,
          releaseYear: t.release_year,
        }))
      );

      for (const track of chunk) {
        if (stopRequested) break;
        const aiTag = aiMap.get(track.id);
        if (aiTag) {
          const existingGenres = JSON.parse(track.genres_json || '[]') as string[];
          const existingSubgenres = JSON.parse(track.subgenres_json || '[]') as string[];
          const existingMoods = JSON.parse(track.moods_json || '[]') as string[];
          const existingVibes = JSON.parse(track.vibes_json || '[]') as string[];
          const existingSources = JSON.parse(track.enrichment_sources_json || '[]') as string[];

          // AI moods replace generic genre-inferred moods for song-level accuracy
          const nextMoods = aiTag.moods.length > 0 ? aiTag.moods : existingMoods;
          const nextSources = existingSources.filter((s) => s !== 'mood_infer');
          nextSources.push(`ai:${settings.ai.provider}`, 'ai_dna');
          // Preserve real Deezer-measured BPM if already present
          const hasDeezerBpm = existingSources.includes('deezer_bpm') && track.bpm;

          updateTrackEnrichment(track.id, {
            genres: uniqueStrings([...aiTag.genres, ...existingGenres], 6),
            subgenres: uniqueStrings([...aiTag.subgenres, ...existingSubgenres], 8),
            moods: uniqueStrings(nextMoods, 4),
            vibes: uniqueStrings([...aiTag.vibes, ...existingVibes], 6),
            nationality: track.nationality || aiTag.nationality || null,
            sources: uniqueStrings(nextSources, 7),
            error: null,
            valence: aiTag.valence ?? null,
            arousal: aiTag.arousal ?? null,
            bpm: hasDeezerBpm ? track.bpm : (aiTag.bpm ?? null),
            musicalKey: aiTag.camelotKey ?? null,
          });
        }
        progress.processed += 1;
      }
    }
    return { processed: progress.processed, totalTarget: candidates.length };
  } catch (err) {
    progress.lastError = err instanceof Error ? err.message : String(err);
    throw err;
  } finally {
    progress.running = false;
    progress.currentTrack = null;
    progress.lastFinishedAt = new Date().toISOString();
    stopRequested = false;
  }
}

/**
 * Free (No-AI, 0 tokens) Deep Sonic Scan:
 * Fetches real studio-measured BPM from Deezer's free public API and refreshes baseline
 * Russell (Valence, Arousal) + Camelot Key coordinates without spending any AI tokens.
 */
export async function runFreeDeepSonicScan(options?: {
  limit?: number;
  force?: boolean;
}): Promise<{ processed: number; totalTarget: number }> {
  if (progress.running) {
    throw new Error('Enrichment is already running.');
  }

  const limit = Math.min(5000, Math.max(1, options?.limit ?? 100));
  const force = Boolean(options?.force);
  const candidates = getAllTracks()
    .filter((t) => {
      if (force) return true;
      const sources = JSON.parse(t.enrichment_sources_json || '[]') as string[];
      return !sources.includes('deezer_bpm');
    })
    .slice(0, limit);

  if (candidates.length === 0) {
    return { processed: 0, totalTarget: 0 };
  }

  stopRequested = false;
  progress.running = true;
  progress.processed = 0;
  progress.totalTarget = candidates.length;
  progress.currentTrack = null;
  progress.startedAt = new Date().toISOString();
  progress.lastError = null;

  try {
    for (const track of candidates) {
      if (stopRequested) break;
      progress.currentTrack = `Free BPM scan: ${track.primary_artist} — ${track.name}`;

      const dzBpm = await lookupDeezerBpm(track.primary_artist, track.name);
      const existingSources = JSON.parse(track.enrichment_sources_json || '[]') as string[];
      const nextSources = uniqueStrings([...existingSources, 'deezer_bpm'], 8);
      const dna = getTrackSonicDna(track);

      updateTrackEnrichment(track.id, {
        genres: JSON.parse(track.genres_json || '[]') as string[],
        subgenres: JSON.parse(track.subgenres_json || '[]') as string[],
        moods: JSON.parse(track.moods_json || '[]') as string[],
        vibes: JSON.parse(track.vibes_json || '[]') as string[],
        nationality: track.nationality,
        sources: nextSources,
        error: null,
        valence: track.valence ?? dna.valence,
        arousal: track.arousal ?? dna.arousal,
        bpm: dzBpm ?? track.bpm ?? dna.bpm,
        musicalKey: track.musical_key ?? dna.camelotKey,
      });

      progress.processed += 1;
    }
    return { processed: progress.processed, totalTarget: candidates.length };
  } catch (err) {
    progress.lastError = err instanceof Error ? err.message : String(err);
    throw err;
  } finally {
    progress.running = false;
    progress.currentTrack = null;
    progress.lastFinishedAt = new Date().toISOString();
    stopRequested = false;
  }
}

/**
 * Finds all tracks that were marked enriched but still have empty genres (e.g. due to
 * "- Remastered 2012" / "(feat. ...)" titles or transient rate-limits).
 * 1. Instantly inherits genre/mood/nationality from sibling tracks by the same primary artist.
 * 2. Re-runs the upgraded clean-title + artist-fallback enrichment on the rest.
 */
export async function runRepairUntaggedTracks(): Promise<{
  inheritedCount: number;
  queuedCount: number;
}> {
  if (progress.running) {
    throw new Error('Enrichment is already running.');
  }

  const allTracks = getAllTracks();
  const artistTags = new Map<
    string,
    { genres: string[]; subgenres: string[]; moods: string[]; nationality: string | null }
  >();

  for (const t of allTracks) {
    const g = JSON.parse(t.genres_json || '[]') as string[];
    if (g.length === 0) continue;
    const key = t.primary_artist.trim().toLowerCase();
    if (!artistTags.has(key)) {
      artistTags.set(key, {
        genres: g,
        subgenres: JSON.parse(t.subgenres_json || '[]') as string[],
        moods: JSON.parse(t.moods_json || '[]') as string[],
        nationality: t.nationality,
      });
    }
  }

  const untagged = allTracks.filter((t) => {
    if (t.manual_override === 1) return false;
    const g = JSON.parse(t.genres_json || '[]') as string[];
    return g.length === 0;
  });

  let inheritedCount = 0;
  let moodsBackfilledCount = 0;
  const stillNeedsLookup: TrackRecord[] = [];

  // Instant offline pass: infer missing moods from existing genres/subgenres
  for (const t of allTracks) {
    if (t.manual_override === 1) continue;
    const g = JSON.parse(t.genres_json || '[]') as string[];
    const sg = JSON.parse(t.subgenres_json || '[]') as string[];
    const m = JSON.parse(t.moods_json || '[]') as string[];
    if (g.length > 0 && m.length === 0) {
      const inferred = inferMoodsFromGenresAndSubgenres(g, sg);
      if (inferred.length > 0) {
        updateTrackEnrichment(t.id, {
          genres: g,
          subgenres: sg,
          moods: inferred,
          vibes: JSON.parse(t.vibes_json || '[]') as string[],
          nationality: t.nationality,
          sources: uniqueStrings([
            ...(JSON.parse(t.enrichment_sources_json || '[]') as string[]),
            'mood_infer',
          ]),
          error: null,
        });
        moodsBackfilledCount += 1;
      }
    }
  }

  for (const t of untagged) {
    const sibling = artistTags.get(t.primary_artist.trim().toLowerCase());
    if (sibling && sibling.genres.length > 0) {
      updateTrackEnrichment(t.id, {
        genres: sibling.genres,
        subgenres: sibling.subgenres,
        moods: sibling.moods,
        vibes: JSON.parse(t.vibes_json || '[]') as string[],
        nationality: t.nationality || sibling.nationality,
        sources: uniqueStrings([
          ...(JSON.parse(t.enrichment_sources_json || '[]') as string[]),
          'artist_inherit',
        ]),
        error: null,
      });
      inheritedCount += 1;
    } else {
      stillNeedsLookup.push(t);
    }
  }

  if (stillNeedsLookup.length === 0) {
    return { inheritedCount: inheritedCount + moodsBackfilledCount, queuedCount: 0 };
  }

  const settings = getEnrichmentSettings();
  stopRequested = false;
  progress.running = true;
  progress.processed = 0;
  progress.totalTarget = stillNeedsLookup.length;
  progress.currentTrack = null;
  progress.startedAt = new Date().toISOString();
  progress.lastError = null;

  void enrichTrackCollection(stillNeedsLookup, settings)
    .catch((err) => {
      progress.lastError = err instanceof Error ? err.message : String(err);
    })
    .finally(() => {
      progress.running = false;
      progress.currentTrack = null;
      progress.lastFinishedAt = new Date().toISOString();
      stopRequested = false;
    });

  return { inheritedCount: inheritedCount + moodsBackfilledCount, queuedCount: stillNeedsLookup.length };
}
