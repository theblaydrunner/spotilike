import {
  getAllTracks,
  getManagedPlaylistById,
  getPlaylistHistoryMap,
  getPlaylistOverrides,
  getSetting,
  getSpotifyAuth,
  listManagedPlaylists,
  setSetting,
  updateManagedPlaylist,
  updateManagedPlaylistSyncResult,
  upsertPlaylistHistory,
  type ManagedPlaylistRecord,
} from '../db.js';
import { getEnrichmentSettings } from '../enrichment/pipeline.js';
import { isLikelyUnofficialOrCover, runPublicPlaylistDnaScan } from '../playlistDna.js';
import { suggestTracksWithAi } from '../suggestions/aiCurator.js';
import { resolveTrackToSpotify } from '../suggestions/resolver.js';
import { canonicalTrackFingerprint } from './filters.js';
import {
  addTracksToSpotifyPlaylist,
  createSpotifyPlaylist,
  fetchPlaylistTrackIds,
  removeTracksFromSpotifyPlaylist,
  replaceSpotifyPlaylistTracks,
  updateSpotifyPlaylistDetails,
} from '../spotify.js';
import {
  chunkTracksForOverflow,
  evaluatePlaylistWithCuration,
  isReplaceModeRule,
  overflowPlaylistName,
  type PlaylistRule,
} from './engine.js';
import type { PlaylistCurationFilters } from './filters.js';

export interface PlaylistSyncSummary {
  playlistId: string;
  name: string;
  matchedCount: number;
  addedCount: number;
  removedCount: number;
  spotifyPlaylistIds: string[];
}

export function formatSpotifyPlaylistTitle(
  baseName: string,
  overflowIndex: number,
  prefix: string
): string {
  const withOverflow = overflowPlaylistName(baseName, overflowIndex);
  const cleanPrefix = prefix || '';
  if (!cleanPrefix) return withOverflow;
  if (withOverflow.startsWith(cleanPrefix)) return withOverflow;
  return `${cleanPrefix}${withOverflow}`;
}

export async function applyPrefixToAllManagedPlaylists(
  newPrefix: string
): Promise<{ updatedCount: number; errors: string[] }> {
  setSetting('playlist_name_prefix', newPrefix);
  if (!getSpotifyAuth()) {
    return { updatedCount: 0, errors: [] };
  }

  const playlists = listManagedPlaylists();
  let updatedCount = 0;
  const errors: string[] = [];

  for (const pl of playlists) {
    const spotifyIds: string[] = JSON.parse(pl.spotify_playlist_ids_json || '[]');
    for (let i = 0; i < spotifyIds.length; i++) {
      const title = formatSpotifyPlaylistTitle(pl.name, i, newPrefix);
      try {
        await updateSpotifyPlaylistDetails(spotifyIds[i], { name: title });
        updatedCount += 1;
      } catch (err) {
        errors.push(`${pl.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  return { updatedCount, errors };
}

export async function syncManagedPlaylist(id: string): Promise<PlaylistSyncSummary> {
  if (!getSpotifyAuth()) {
    throw new Error('Spotify is not connected.');
  }

  const record = getManagedPlaylistById(id);
  if (!record) {
    throw new Error('Managed playlist not found.');
  }

  const rule = JSON.parse(record.rule_json) as PlaylistRule;
  const filters = JSON.parse(record.filters_json || '{}') as PlaylistCurationFilters;
  const overrides = getPlaylistOverrides(record.id).map((o) => ({
    trackId: o.track_id,
    action: o.action,
  }));
  const allTracks = getAllTracks();
  const matchedTracks = evaluatePlaylistWithCuration(rule, allTracks, {
    filters,
    overrides,
  }).tracks;
  const chunks = chunkTracksForOverflow(matchedTracks);
  const spotifyIds: string[] = JSON.parse(record.spotify_playlist_ids_json || '[]');
  const replaceMode = isReplaceModeRule(rule);

  let totalAdded = 0;
  let totalRemoved = 0;

  const prefix = getSetting('playlist_name_prefix') || '';

  try {
    // Ensure a Spotify playlist exists for each overflow chunk
    for (let i = 0; i < chunks.length; i++) {
      if (!spotifyIds[i]) {
        const title = formatSpotifyPlaylistTitle(record.name, i, prefix);
        const desc =
          record.description ||
          `Managed automatically by Spotilike (${record.category}).`;
        const created = await createSpotifyPlaylist(title, desc, Boolean(record.public_playlist));
        spotifyIds[i] = created.id;
      }
    }

    if (replaceMode) {
      // Sliding-window (Latest N) and Randomized playlists replace tracks directly
      for (let i = 0; i < chunks.length; i++) {
        const uris = chunks[i].map((t) => t.uri);
        await replaceSpotifyPlaylistTracks(spotifyIds[i], uris);
        totalAdded += uris.length;
      }
    } else {
      // Additive mode with manual-removal respect + optional True Unlike Sync
      const historyMap = getPlaylistHistoryMap(record.id);
      const matchedIdSet = new Set(matchedTracks.map((t) => t.id));

      for (let i = 0; i < chunks.length; i++) {
        const remoteId = spotifyIds[i];
        const remoteTrackIds = await fetchPlaylistTrackIds(remoteId);

        // Detect manual removals: previously added by Spotilike, still liked, but gone from Spotify playlist
        for (const [trackId, status] of historyMap.entries()) {
          if (status === 'added' && matchedIdSet.has(trackId) && !remoteTrackIds.has(trackId)) {
            upsertPlaylistHistory(record.id, trackId, 'removed_manually');
            historyMap.set(trackId, 'removed_manually');
          }
        }

        // Tracks to add: in this chunk, not already on Spotify, and not manually removed
        const toAdd = chunks[i].filter(
          (t) => !remoteTrackIds.has(t.id) && historyMap.get(t.id) !== 'removed_manually'
        );

        if (toAdd.length > 0) {
          await addTracksToSpotifyPlaylist(
            remoteId,
            toAdd.map((t) => t.uri)
          );
          for (const t of toAdd) {
            upsertPlaylistHistory(record.id, t.id, 'added');
          }
          totalAdded += toAdd.length;
        }

        // Optional True Unlike Sync: remove tracks currently on Spotify that are no longer in matched liked songs
        if (record.unlike_sync === 1) {
          const toRemoveUris: string[] = [];
          for (const remoteTrackId of remoteTrackIds) {
            if (!matchedIdSet.has(remoteTrackId)) {
              toRemoveUris.push(`spotify:track:${remoteTrackId}`);
            }
          }
          if (toRemoveUris.length > 0) {
            await removeTracksFromSpotifyPlaylist(remoteId, toRemoveUris);
            totalRemoved += toRemoveUris.length;
          }
        }
      }
    }

    updateManagedPlaylistSyncResult(record.id, {
      spotifyPlaylistIds: spotifyIds,
      lastTrackCount: matchedTracks.length,
      lastError: null,
    });

    // Optional Auto-Infuse: only triggers once user has added >= autoInfuseMinNewLikes new liked songs
    if (filters.autoInfuseEnabled && spotifyIds[0]) {
      const threshold = Math.max(10, Number(filters.autoInfuseMinNewLikes || 50));
      const lastCount = Number(filters.autoInfuseLastLibraryCount || 0);
      if (allTracks.length - lastCount >= threshold) {
        try {
          const infuseCount = Math.min(30, Math.max(3, Number(filters.autoInfuseCount || 10)));
          await infuseManagedPlaylist(
            record.id,
            infuseCount,
            filters.autoInfuseQuery,
            filters.autoInfuseSource
          );
        } catch (infuseErr) {
          console.error(`[playlists] auto-infuse skipped for "${record.name}":`, infuseErr);
        }
      }
    }

    return {
      playlistId: record.id,
      name: record.name,
      matchedCount: matchedTracks.length,
      addedCount: totalAdded,
      removedCount: totalRemoved,
      spotifyPlaylistIds: spotifyIds,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    updateManagedPlaylistSyncResult(record.id, {
      spotifyPlaylistIds: spotifyIds,
      lastTrackCount: record.last_track_count,
      lastError: msg,
    });
    throw err;
  }
}

export async function infuseManagedPlaylist(
  id: string,
  count = 10,
  customQuery?: string,
  sourceOverride?: 'both' | 'ai' | 'dna'
): Promise<{
  infusedCount: number;
  infusedTracks: Array<{ title: string; artist: string }>;
  libraryCountAtInfuse: number;
  sourceUsed: string;
}> {
  if (!getSpotifyAuth()) {
    throw new Error('Spotify is not connected.');
  }
  const record = getManagedPlaylistById(id);
  if (!record) {
    throw new Error('Managed playlist not found.');
  }

  let spotifyIds: string[] = JSON.parse(record.spotify_playlist_ids_json || '[]');
  if (spotifyIds.length === 0) {
    await syncManagedPlaylist(id);
    const refreshed = getManagedPlaylistById(id)!;
    spotifyIds = JSON.parse(refreshed.spotify_playlist_ids_json || '[]');
  }
  const targetSpotifyId = spotifyIds[0];
  if (!targetSpotifyId) {
    throw new Error('Could not resolve target Spotify playlist.');
  }

  const allTracks = getAllTracks();
  const rule = JSON.parse(record.rule_json) as PlaylistRule;
  const filters = JSON.parse(record.filters_json || '{}') as PlaylistCurationFilters;
  const query = (customQuery || filters.autoInfuseQuery || record.name).trim();
  const enrichSettings = getEnrichmentSettings();
  const hasAi = enrichSettings.ai.provider !== 'none';
  const mode: 'both' | 'ai' | 'dna' =
    sourceOverride || filters.autoInfuseSource || (hasAi ? 'both' : 'dna');

  if (mode === 'ai' && !hasAi) {
    throw new Error('Configure an AI provider in Settings → Enrichment & AI first.');
  }

  const ownedFps = new Set(allTracks.map((t) => canonicalTrackFingerprint(t)));
  const ownedTitles = new Set(
    allTracks
      .map((t) => canonicalTrackFingerprint(t).split('::')[0] || '')
      .filter((t) => t.length >= 5)
  );

  const aiCandidates: Array<{ title: string; artist: string }> = [];
  const dnaCandidates: Array<{ title: string; artist: string }> = [];

  if ((mode === 'ai' || mode === 'both') && hasAi) {
    const matched = evaluatePlaylistWithCuration(rule, allTracks, { filters }).tracks;
    const seeds = (matched.length > 0 ? matched : allTracks).slice(0, 25);
    const aiNeeded = mode === 'ai' ? count + 8 : Math.ceil(count / 2) + 5;
    try {
      const aiHits = await suggestTracksWithAi(enrichSettings.ai, seeds, aiNeeded, 50, {
        name: query || record.name,
        description: record.description,
      });
      for (const h of aiHits) {
        const fp = canonicalTrackFingerprint({ name: h.title, primary_artist: h.artist });
        const titleKey = fp.split('::')[0] || '';
        if (ownedFps.has(fp) || (titleKey.length >= 5 && ownedTitles.has(titleKey))) continue;
        if (isLikelyUnofficialOrCover({ title: h.title, artist: h.artist, album: '' })) continue;
        aiCandidates.push({ title: h.title, artist: h.artist });
      }
    } catch (err) {
      if (mode === 'ai') throw err;
      // In 'both' mode, gracefully fall back to DNA if AI fails
    }
  }

  if (mode === 'dna' || mode === 'both') {
    const report = await runPublicPlaylistDnaScan(query, allTracks, {
      sources: { deezer: true, listenbrainz: true, spotify: false },
      depth: 'quick',
      hideUnofficialCovers: true,
    });
    for (const d of report.newDiscoveries) {
      dnaCandidates.push({ title: d.title, artist: d.artist });
    }
  }

  // Merge candidates (interleave AI + DNA in 'both' mode)
  const mergedCandidates: Array<{ title: string; artist: string }> = [];
  const seenCand = new Set<string>();
  const pushCand = (c?: { title: string; artist: string }) => {
    if (!c) return;
    const fp = canonicalTrackFingerprint({ name: c.title, primary_artist: c.artist });
    if (seenCand.has(fp)) return;
    seenCand.add(fp);
    mergedCandidates.push(c);
  };
  const maxLen = Math.max(aiCandidates.length, dnaCandidates.length);
  for (let i = 0; i < maxLen; i++) {
    pushCand(aiCandidates[i]);
    pushCand(dnaCandidates[i]);
  }

  const existingRemoteIds = await fetchPlaylistTrackIds(targetSpotifyId);
  const toAddUris: string[] = [];
  const infusedTracks: Array<{ title: string; artist: string }> = [];

  for (const cand of mergedCandidates) {
    if (toAddUris.length >= count) break;
    try {
      const hit = await resolveTrackToSpotify(cand.title, cand.artist, {
        preferCanonicalAlbum: true,
      });
      if (!hit?.uri) continue;
      const trackId = hit.uri.split(':').pop() || '';
      if (trackId && existingRemoteIds.has(trackId)) continue;
      if (toAddUris.includes(hit.uri)) continue;
      toAddUris.push(hit.uri);
      infusedTracks.push({ title: hit.trackName, artist: cand.artist });
    } catch {
      // skip unresolved
    }
  }

  if (toAddUris.length > 0) {
    await addTracksToSpotifyPlaylist(targetSpotifyId, toAddUris);
  }

  // Record current library count so Auto-Infuse waits for N new likes before triggering again
  const nextFilters: PlaylistCurationFilters = {
    ...filters,
    autoInfuseLastLibraryCount: allTracks.length,
  };
  updateManagedPlaylist(record.id, { filtersJson: JSON.stringify(nextFilters) });

  return {
    infusedCount: toAddUris.length,
    infusedTracks,
    libraryCountAtInfuse: allTracks.length,
    sourceUsed: mode,
  };
}

export async function syncAllEnabledPlaylists(
  cadenceFilter?: 'live' | 'daily' | 'weekly' | 'dayparting'
): Promise<{ synced: number; failed: number }> {
  if (!getSpotifyAuth()) return { synced: 0, failed: 0 };

  const all: ManagedPlaylistRecord[] = listManagedPlaylists().filter((p) => p.enabled === 1);
  const targets = cadenceFilter
    ? all.filter((p) => p.refresh_cadence === cadenceFilter)
    : all;

  let synced = 0;
  let failed = 0;

  for (const pl of targets) {
    try {
      await syncManagedPlaylist(pl.id);
      synced += 1;
    } catch (err) {
      failed += 1;
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[playlists] failed syncing "${pl.name}": ${msg}`);
    }
  }

  return { synced, failed };
}
