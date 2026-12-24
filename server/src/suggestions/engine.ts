import crypto from 'node:crypto';
import {
  getAllTracks,
  getManagedPlaylistById,
  getPlaylistOverrides,
  listDismissals,
  listStagedSuggestions,
  replaceStagedSuggestions,
  type StagedSuggestionRecord,
  type TrackRecord,
} from '../db.js';
import { getEnrichmentSettings } from '../enrichment/pipeline.js';
import {
  evaluatePlaylistWithCuration,
  type PlaylistRule,
} from '../rules/engine.js';
import {
  canonicalTrackFingerprint,
  normalizeArtistSimple,
  type PlaylistCurationFilters,
} from '../rules/filters.js';
import { isLikelyUnofficialOrCover } from '../playlistDna.js';
import {
  addTracksToSpotifyPlaylist,
  createSpotifyPlaylist,
} from '../spotify.js';
import { suggestTracksWithAi } from './aiCurator.js';
import {
  getDeezerRelatedTracksForArtist,
  lookupDeezerPreview,
} from './deezer.js';
import { getLastFmSimilarTracks } from './lastfmSimilar.js';
import { getListenBrainzTracksForArtist } from './listenbrainz.js';
import { resolveTrackToSpotify } from './resolver.js';

export interface GenerateSuggestionsRequest {
  targetPlaylistId: string; // managed playlist id or '__draft__'
  seedArtist?: string;
  seedGenre?: string;
  sources: {
    deezer: boolean;
    listenbrainz: boolean;
    lastfm: boolean;
    ai: boolean;
  };
  count: number; // 10 - 100
  similarity: number; // 0 (tight) - 100 (adventurous)
  minPopularity: number; // 0 (deeper cuts) - 100 (known hits)
}

interface AggregatedCandidate {
  title: string;
  artist: string;
  album: string;
  canonicalFp: string;
  sources: Set<string>;
  rawScore: number;
  popularity: number;
  bpm: number | null;
  previewUrl: string | null;
  coverUrl: string | null;
  isrc: string | null;
  reason: string | null;
}

function sampleSeedTracks(tracks: TrackRecord[], maxSeeds = 12): TrackRecord[] {
  if (tracks.length <= maxSeeds) return tracks;
  // Spread across distinct artists so seeds aren't all one band
  const byArtist = new Map<string, TrackRecord>();
  const shuffled = [...tracks].sort(() => Math.random() - 0.5);
  for (const t of shuffled) {
    const key = normalizeArtistSimple(t.primary_artist);
    if (!byArtist.has(key)) {
      byArtist.set(key, t);
      if (byArtist.size >= maxSeeds) break;
    }
  }
  return Array.from(byArtist.values());
}

export async function generateSuggestionsForTarget(
  req: GenerateSuggestionsRequest
): Promise<StagedSuggestionRecord[]> {
  const allTracks = getAllTracks();
  const ownedFingerprints = new Set(allTracks.map((t) => canonicalTrackFingerprint(t)));
  const ownedTitles = new Set(
    allTracks
      .map((t) => canonicalTrackFingerprint(t).split('::')[0] || '')
      .filter((title) => title.length >= 5)
  );

  const dismissals = listDismissals();
  const dismissedTrackFps = new Set(
    dismissals.filter((d) => d.kind === 'track').map((d) => d.key.replace(/^track:/, ''))
  );
  const mutedArtists = new Set(
    dismissals.filter((d) => d.kind === 'artist').map((d) => d.key.replace(/^artist:/, ''))
  );

  // Determine seed tracks
  let seedPool: TrackRecord[] = allTracks;
  if (req.targetPlaylistId && req.targetPlaylistId !== '__draft__') {
    const pl = getManagedPlaylistById(req.targetPlaylistId);
    if (pl) {
      const rule = JSON.parse(pl.rule_json) as PlaylistRule;
      const filters = JSON.parse(pl.filters_json || '{}') as PlaylistCurationFilters;
      const overrides = getPlaylistOverrides(pl.id).map((o) => ({
        trackId: o.track_id,
        action: o.action,
      }));
      const matched = evaluatePlaylistWithCuration(rule, allTracks, { filters, overrides }).tracks;
      if (matched.length > 0) seedPool = matched;
    }
  } else if (req.seedArtist?.trim()) {
    const q = req.seedArtist.trim().toLowerCase();
    const filtered = allTracks.filter((t) => t.primary_artist.toLowerCase().includes(q));
    if (filtered.length > 0) seedPool = filtered;
  } else if (req.seedGenre?.trim()) {
    const g = req.seedGenre.trim().toLowerCase();
    const filtered = allTracks.filter((t) => {
      const genres = (JSON.parse(t.genres_json || '[]') as string[]).map((x) => x.toLowerCase());
      const subgenres = (JSON.parse(t.subgenres_json || '[]') as string[]).map((x) =>
        x.toLowerCase()
      );
      return genres.includes(g) || subgenres.includes(g);
    });
    if (filtered.length > 0) seedPool = filtered;
  }

  const seeds = sampleSeedTracks(seedPool, 8);
  const settings = getEnrichmentSettings();
  const candidates = new Map<string, AggregatedCandidate>();

  const addCandidate = (input: {
    title: string;
    artist: string;
    album?: string;
    source: string;
    scoreDelta: number;
    popularity?: number;
    bpm?: number | null;
    previewUrl?: string | null;
    coverUrl?: string | null;
    isrc?: string | null;
    reason?: string | null;
  }) => {
    const fp = canonicalTrackFingerprint({
      name: input.title,
      primary_artist: input.artist,
    });
    if (!fp || fp.startsWith('::')) return;
    if (ownedFingerprints.has(fp)) return;
    // Block unofficial covers & covers of songs the user already owns (e.g., Motörhead covering Enter Sandman)
    const titleKey = fp.split('::')[0] || '';
    if (titleKey.length >= 5 && ownedTitles.has(titleKey)) return;
    if (isLikelyUnofficialOrCover({ title: input.title, artist: input.artist, album: input.album || '' })) {
      return;
    }
    if (dismissedTrackFps.has(fp)) return;
    if (mutedArtists.has(normalizeArtistSimple(input.artist))) return;

    const existing = candidates.get(fp);
    if (existing) {
      existing.sources.add(input.source);
      // Strong consensus boost when multiple sources agree!
      existing.rawScore += input.scoreDelta + 25;
      if (input.popularity && input.popularity > existing.popularity) {
        existing.popularity = input.popularity;
      }
      if (!existing.previewUrl && input.previewUrl) existing.previewUrl = input.previewUrl;
      if (!existing.coverUrl && input.coverUrl) existing.coverUrl = input.coverUrl;
      if (!existing.bpm && input.bpm) existing.bpm = input.bpm;
      if (!existing.isrc && input.isrc) existing.isrc = input.isrc;
      if (!existing.reason && input.reason) existing.reason = input.reason;
    } else {
      candidates.set(fp, {
        title: input.title,
        artist: input.artist,
        album: input.album || '',
        canonicalFp: fp,
        sources: new Set([input.source]),
        rawScore: input.scoreDelta,
        popularity: input.popularity ?? 50,
        bpm: input.bpm ?? null,
        previewUrl: input.previewUrl ?? null,
        coverUrl: input.coverUrl ?? null,
        isrc: input.isrc ?? null,
        reason: input.reason ?? null,
      });
    }
  };

  // 1. Deezer similarity (free, no key)
  if (req.sources.deezer) {
    const seedArtists = req.seedArtist?.trim()
      ? [req.seedArtist.trim()]
      : Array.from(new Set(seeds.map((s) => s.primary_artist))).slice(0, 6);

    for (const artistName of seedArtists) {
      const deezerTracks = await getDeezerRelatedTracksForArtist(artistName, {
        similarityDepth: req.similarity,
        maxPerArtist: 5,
      });
      for (const dt of deezerTracks) {
        addCandidate({
          title: dt.title,
          artist: dt.artist,
          album: dt.album,
          source: 'deezer',
          scoreDelta: 45 + Math.round(dt.popularity * 0.35),
          popularity: dt.popularity,
          bpm: dt.bpm,
          previewUrl: dt.previewUrl,
          coverUrl: dt.coverUrl,
          isrc: dt.isrc,
        });
      }
    }
  }

  // 1b. ListenBrainz collaborative similarity (free, no key)
  if (req.sources.listenbrainz) {
    const seedArtists = req.seedArtist?.trim()
      ? [req.seedArtist.trim()]
      : Array.from(new Set(seeds.map((s) => s.primary_artist))).slice(0, 4);

    for (const artistName of seedArtists) {
      const lbTracks = await getListenBrainzTracksForArtist(artistName, {
        similarityDepth: req.similarity,
        maxPerArtist: 4,
      });
      for (const lt of lbTracks) {
        addCandidate({
          title: lt.title,
          artist: lt.artist,
          album: lt.album,
          source: 'listenbrainz',
          scoreDelta: 48 + Math.round(lt.popularity * 0.35),
          popularity: lt.popularity,
          bpm: lt.bpm,
          previewUrl: lt.previewUrl,
          coverUrl: lt.coverUrl,
          isrc: lt.isrc,
        });
      }
    }
  }

  // 2. Last.fm track.getSimilar (if API key configured)
  if (req.sources.lastfm && settings.lastfmApiKey) {
    for (const seed of seeds.slice(0, 6)) {
      const lfmTracks = await getLastFmSimilarTracks(
        seed.primary_artist,
        seed.name,
        settings.lastfmApiKey,
        15
      );
      for (const lt of lfmTracks) {
        const popEst = Math.min(100, Math.round(Math.log10(Math.max(10, lt.playcount)) * 16));
        addCandidate({
          title: lt.title,
          artist: lt.artist,
          source: 'lastfm',
          scoreDelta: Math.round(lt.matchScore * 80) + 15,
          popularity: popEst,
        });
      }
    }
  }

  // 3. Optional AI Curator
  if (req.sources.ai && settings.ai.provider !== 'none') {
    try {
      const aiSuggestions = await suggestTracksWithAi(
        settings.ai,
        seeds,
        Math.min(40, Math.max(15, req.count)),
        req.minPopularity
      );
      for (const item of aiSuggestions) {
        addCandidate({
          title: item.title,
          artist: item.artist,
          source: `ai:${settings.ai.provider}`,
          scoreDelta: 70,
          popularity: Math.max(60, req.minPopularity),
          reason: item.reason,
        });
      }
    } catch (err) {
      console.error('[suggestions] AI curator failed:', err);
    }
  }

  // Filter by popularity floor & rank by blended score
  const desiredCount = Math.min(100, Math.max(10, Math.round(req.count || 30)));
  let ranked = Array.from(candidates.values()).filter((c) => c.popularity >= req.minPopularity);

  // If strict popularity floor left too few results, relax slightly so user still gets suggestions
  if (ranked.length < Math.min(10, desiredCount)) {
    ranked = Array.from(candidates.values());
  }

  // Cap per-artist diversity in suggestions (max 3 per artist)
  ranked.sort((a, b) => b.rawScore - a.rawScore);
  const artistSeen = new Map<string, number>();
  const finalList: AggregatedCandidate[] = [];
  for (const c of ranked) {
    const aKey = normalizeArtistSimple(c.artist);
    const seen = artistSeen.get(aKey) || 0;
    if (seen >= 3) continue;
    artistSeen.set(aKey, seen + 1);
    finalList.push(c);
    if (finalList.length >= desiredCount) break;
  }

  // Enrich up to 15 Last.fm/AI-only items with Deezer 30s preview URLs
  let previewLookups = 0;
  for (const item of finalList) {
    if (!item.previewUrl && previewLookups < 15) {
      previewLookups += 1;
      const hit = await lookupDeezerPreview(item.artist, item.title);
      if (hit) {
        item.previewUrl = hit.previewUrl;
        if (!item.coverUrl && hit.coverUrl) item.coverUrl = hit.coverUrl;
        if (hit.popularity > item.popularity) item.popularity = hit.popularity;
      }
    }
  }

  const targetId = req.targetPlaylistId || '__draft__';
  replaceStagedSuggestions(
    targetId,
    finalList.map((c) => ({
      id: crypto.randomUUID(),
      target_playlist_id: targetId,
      title: c.title,
      artist: c.artist,
      album: c.album,
      canonical_fp: c.canonicalFp,
      sources_json: JSON.stringify(Array.from(c.sources)),
      score: Math.round(c.rawScore * 10) / 10,
      popularity: c.popularity,
      bpm: c.bpm,
      preview_url: c.previewUrl,
      cover_url: c.coverUrl,
      isrc: c.isrc,
      reason: c.reason,
      checked: 0,
      spotify_uri: null,
      spotify_album: null,
    }))
  );

  return listStagedSuggestions(targetId);
}

export async function pushCheckedSuggestionsToSpotify(options: {
  targetPlaylistId: string;
  newPlaylistName?: string;
  preferCanonicalAlbum?: boolean;
}): Promise<{
  spotifyPlaylistId: string;
  spotifyUrl: string;
  pushedCount: number;
  unresolved: Array<{ title: string; artist: string }>;
}> {
  const staged = listStagedSuggestions(options.targetPlaylistId).filter((s) => s.checked === 1);
  if (staged.length === 0) {
    throw new Error('Select at least one suggested track before pushing to Spotify.');
  }

  const preferCanonical = options.preferCanonicalAlbum !== false;
  const resolvedUris: string[] = [];
  const unresolved: Array<{ title: string; artist: string }> = [];

  for (const item of staged) {
    const resolved = await resolveTrackToSpotify(item.title, item.artist, {
      isrc: item.isrc,
      preferCanonicalAlbum: preferCanonical,
    });
    if (resolved) {
      resolvedUris.push(resolved.uri);
    } else {
      unresolved.push({ title: item.title, artist: item.artist });
    }
  }

  if (resolvedUris.length === 0) {
    throw new Error('Could not resolve any selected suggestions to Spotify tracks.');
  }

  let spotifyPlaylistId = '';
  if (options.targetPlaylistId !== '__draft__') {
    const pl = getManagedPlaylistById(options.targetPlaylistId);
    const ids = pl ? (JSON.parse(pl.spotify_playlist_ids_json || '[]') as string[]) : [];
    if (ids[0]) {
      spotifyPlaylistId = ids[0];
    }
  }

  if (!spotifyPlaylistId) {
    const title = options.newPlaylistName?.trim() || 'Spotilike Discoveries';
    const created = await createSpotifyPlaylist(
      title,
      'Curated with Spotilike Multi-Source Suggestions Engine.',
      false
    );
    spotifyPlaylistId = created.id;
  }

  await addTracksToSpotifyPlaylist(spotifyPlaylistId, resolvedUris);

  return {
    spotifyPlaylistId,
    spotifyUrl: `https://open.spotify.com/playlist/${spotifyPlaylistId}`,
    pushedCount: resolvedUris.length,
    unresolved,
  };
}

export async function likeCheckedSuggestionsOnSpotify(options: {
  targetPlaylistId: string;
  ids?: string[];
  preferCanonicalAlbum?: boolean;
}): Promise<{
  likedCount: number;
  unresolved: Array<{ title: string; artist: string }>;
}> {
  const allStaged = listStagedSuggestions(options.targetPlaylistId);
  const targets =
    options.ids && options.ids.length > 0
      ? allStaged.filter((s) => options.ids!.includes(s.id))
      : allStaged.filter((s) => s.checked === 1);

  if (targets.length === 0) {
    throw new Error('Select at least one suggested track to add to Liked Songs.');
  }

  const preferCanonical = options.preferCanonicalAlbum !== false;
  const trackIds: string[] = [];
  const unresolved: Array<{ title: string; artist: string }> = [];

  for (const item of targets) {
    const resolved = await resolveTrackToSpotify(item.title, item.artist, {
      isrc: item.isrc,
      preferCanonicalAlbum: preferCanonical,
    });
    if (resolved) {
      const id = resolved.uri.replace(/^spotify:track:/, '');
      if (id) trackIds.push(id);
    } else {
      unresolved.push({ title: item.title, artist: item.artist });
    }
  }

  if (trackIds.length === 0) {
    throw new Error('Could not resolve any selected tracks on Spotify.');
  }

  const { saveTracksToLikedSongs } = await import('../spotify.js');
  await saveTracksToLikedSongs(trackIds);
  return { likedCount: trackIds.length, unresolved };
}
