import {
  createSyncLog,
  finishSyncLog,
  getDb,
  getLibraryStats,
  getSpotifyAuth,
  parseReleaseYearAndDecade,
  pruneTracksNotIn,
  upsertTrack,
} from './db.js';
import {
  getEnrichmentProgress,
  getEnrichmentSettings,
  runEnrichmentBatch,
} from './enrichment/pipeline.js';
import { syncAllEnabledPlaylists } from './rules/syncPlaylists.js';
import { fetchLikedTracksPage } from './spotify.js';

export interface LiveSyncState {
  running: boolean;
  mode: 'incremental' | 'full' | null;
  startedAt: string | null;
  fetched: number;
  added: number;
  removed: number;
  totalEstimate: number | null;
  lastError: string | null;
}

const syncState: LiveSyncState = {
  running: false,
  mode: null,
  startedAt: null,
  fetched: 0,
  added: 0,
  removed: 0,
  totalEstimate: null,
  lastError: null,
};

export function getLiveSyncState(): LiveSyncState {
  return { ...syncState };
}

export async function runLikedSongsSync(
  mode: 'incremental' | 'full' = 'incremental'
): Promise<{ fetched: number; added: number; removed: number; totalRemote: number }> {
  if (syncState.running) {
    throw new Error('A sync is already running.');
  }

  const auth = getSpotifyAuth();
  if (!auth) {
    throw new Error('Spotify is not connected.');
  }

  const db = getDb();
  const logId = createSyncLog(mode, db);
  syncState.running = true;
  syncState.mode = mode;
  syncState.startedAt = new Date().toISOString();
  syncState.fetched = 0;
  syncState.added = 0;
  syncState.removed = 0;
  syncState.totalEstimate = null;
  syncState.lastError = null;

  let fetched = 0;
  let added = 0;
  let removed = 0;
  let totalRemote = 0;
  const localBeforeCount = getLibraryStats(db).totalTracks;
  let reconcileUnlikes = mode === 'full';
  const remoteIds = new Set<string>();
  let completedFullScan = false;

  try {
    const limit = 50;
    let offset = 0;
    let hitKnownTrack = false;

    while (true) {
      const page = await fetchLikedTracksPage(limit, offset);
      totalRemote = page.total;
      syncState.totalEstimate = page.total;

      // Auto-detect unliked songs during incremental sync when Spotify's count drops below local DB
      if (!reconcileUnlikes && offset === 0 && localBeforeCount > totalRemote && totalRemote > 0) {
        reconcileUnlikes = true;
      }

      if (!page.items || page.items.length === 0) {
        completedFullScan = reconcileUnlikes;
        break;
      }

      for (const item of page.items) {
        const t = item.track;
        if (!t || !t.id || t.is_local) continue;

        fetched += 1;
        if (reconcileUnlikes) {
          remoteIds.add(t.id);
        }

        const { year, decade } = parseReleaseYearAndDecade(t.album?.release_date || '');
        const artists = (t.artists || []).map((a) => ({ id: a.id || '', name: a.name }));

        const isNew = upsertTrack(
          {
            id: t.id,
            uri: t.uri,
            name: t.name,
            artists_json: JSON.stringify(artists),
            primary_artist: artists[0]?.name || 'Unknown Artist',
            primary_artist_id: artists[0]?.id || '',
            album_name: t.album?.name || '',
            album_image_url: t.album?.images?.[0]?.url || '',
            release_date: t.album?.release_date || '',
            release_year: year,
            decade,
            duration_ms: t.duration_ms || 0,
            popularity: t.popularity ?? 0,
            added_at: item.added_at,
            external_url: t.external_urls?.spotify || `https://open.spotify.com/track/${t.id}`,
          },
          db
        );

        if (isNew) {
          added += 1;
        } else if (!reconcileUnlikes) {
          hitKnownTrack = true;
          break;
        }
      }

      syncState.fetched = fetched;
      syncState.added = added;

      if (hitKnownTrack || !page.next) {
        if (!page.next && reconcileUnlikes) {
          completedFullScan = true;
        }
        break;
      }
      offset += limit;
    }

    // Prune tracks that were unliked on Spotify (only after a complete, verified full scan)
    if (completedFullScan && remoteIds.size > 0) {
      removed = pruneTracksNotIn(remoteIds, db);
      syncState.removed = removed;
    }

    const parts: string[] = [];
    if (added > 0) parts.push(`+${added} liked`);
    if (removed > 0) parts.push(`-${removed} unliked`);
    const summaryMsg =
      parts.length === 0
        ? 'Already up to date'
        : `Synced ${parts.join(', ')} (${totalRemote} total on Spotify)`;

    finishSyncLog(logId, 'success', fetched, added, summaryMsg, db);

    // Kick off background metadata enrichment + live playlist sync for newly imported or removed tracks
    if (added > 0 || removed > 0) {
      if (added > 0 && getEnrichmentSettings().autoRun && !getEnrichmentProgress().running) {
        runEnrichmentBatch({ limit: Math.min(added + 25, 250) })
          .then(() => syncAllEnabledPlaylists('live'))
          .catch((err) => {
            const msg = err instanceof Error ? err.message : String(err);
            console.error(`[enrichment] post-sync batch failed: ${msg}`);
          });
      } else {
        syncAllEnabledPlaylists('live').catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          console.error(`[playlists] post-sync playlist update failed: ${msg}`);
        });
      }
    }

    return { fetched, added, removed, totalRemote };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    syncState.lastError = message;
    finishSyncLog(logId, 'error', fetched, added, message, db);
    throw err;
  } finally {
    syncState.running = false;
  }
}
