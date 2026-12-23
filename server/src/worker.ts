import cron, { type ScheduledTask } from 'node-cron';
import { getLibraryStats, getSetting, getSpotifyAuth } from './db.js';
import {
  getEnrichmentProgress,
  getEnrichmentSettings,
  runEnrichmentBatch,
} from './enrichment/pipeline.js';
import { pollRecentlyPlayedTracks } from './playHistory.js';
import { syncAllEnabledPlaylists } from './rules/syncPlaylists.js';
import { getLiveSyncState, runLikedSongsSync } from './sync.js';

let syncTask: ScheduledTask | null = null;
let enrichmentTask: ScheduledTask | null = null;
let playHistoryTask: ScheduledTask | null = null;
let dailyPlaylistTask: ScheduledTask | null = null;
let weeklyPlaylistTask: ScheduledTask | null = null;

export function getSyncIntervalMinutes(): number {
  const raw = Number(getSetting('sync_interval_minutes') || '10');
  if (!Number.isFinite(raw) || raw < 5) return 10;
  if (raw > 60) return 60;
  return Math.round(raw);
}

export function startSyncWorker(): void {
  for (const t of [syncTask, enrichmentTask, playHistoryTask, dailyPlaylistTask, weeklyPlaylistTask]) {
    if (t) t.stop();
  }
  syncTask = null;
  enrichmentTask = null;
  playHistoryTask = null;
  dailyPlaylistTask = null;
  weeklyPlaylistTask = null;

  const minutes = getSyncIntervalMinutes();
  const expr = minutes >= 60 ? '0 * * * *' : `*/${minutes} * * * *`;

  syncTask = cron.schedule(expr, async () => {
    if (!getSpotifyAuth()) return;
    if (getLiveSyncState().running) return;
    try {
      await runLikedSongsSync('incremental');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[worker] incremental sync failed: ${msg}`);
    }
  });

  enrichmentTask = cron.schedule('*/15 * * * *', async () => {
    if (!getEnrichmentSettings().autoRun) return;
    if (getEnrichmentProgress().running) return;
    const stats = getLibraryStats();
    if (stats.pendingEnrichment <= 0) return;
    try {
      await runEnrichmentBatch({ limit: 50 });
      await syncAllEnabledPlaylists('live');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[worker] enrichment sweep failed: ${msg}`);
    }
  });

  // Poll Spotify recently-played every 20 minutes to build personal play counts
  playHistoryTask = cron.schedule('*/20 * * * *', async () => {
    if (!getSpotifyAuth()) return;
    try {
      await pollRecentlyPlayedTracks();
    } catch {
      // Silently ignore if token lacks user-read-recently-played scope until reconnect
    }
  });

  // Daily 04:00 refresh for daily randomized playlists
  dailyPlaylistTask = cron.schedule('0 4 * * *', async () => {
    if (!getSpotifyAuth()) return;
    await syncAllEnabledPlaylists('daily');
  });

  // Weekly Monday 04:15 refresh for weekly randomized playlists
  weeklyPlaylistTask = cron.schedule('15 4 * * 1', async () => {
    if (!getSpotifyAuth()) return;
    await syncAllEnabledPlaylists('weekly');
  });

  console.log(
    `[worker] Live sync (${minutes}m) + enrichment sweep (15m) + daily/weekly playlist schedulers active`
  );
}
