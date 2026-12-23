import cron, { type ScheduledTask } from 'node-cron';
import { runScheduledArchives } from './archiver.js';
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
let daypartingTask: ScheduledTask | null = null;
let dailyPlaylistTask: ScheduledTask | null = null;
let weeklyPlaylistTask: ScheduledTask | null = null;

export function getSyncIntervalMinutes(): number {
  const raw = Number(getSetting('sync_interval_minutes') || '10');
  if (!Number.isFinite(raw) || raw < 5) return 10;
  if (raw > 60) return 60;
  return Math.round(raw);
}

export function startSyncWorker(): void {
  for (const t of [syncTask, enrichmentTask, playHistoryTask, daypartingTask, dailyPlaylistTask, weeklyPlaylistTask]) {
    if (t) t.stop();
  }
  syncTask = null;
  enrichmentTask = null;
  playHistoryTask = null;
  daypartingTask = null;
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

  // 4x/day Dayparting refresh (07:00, 12:00, 17:00, 22:00)
  daypartingTask = cron.schedule('0 7,12,17,22 * * *', async () => {
    if (!getSpotifyAuth()) return;
    await syncAllEnabledPlaylists('dayparting');
  });

  // Daily 04:00 refresh for daily randomized / exile_return playlists + daily archives
  dailyPlaylistTask = cron.schedule('0 4 * * *', async () => {
    if (!getSpotifyAuth()) return;
    await syncAllEnabledPlaylists('daily');
    await runScheduledArchives('daily');
  });

  // Weekly Monday 04:15 refresh for weekly randomized playlists + weekly archives (Discover Weekly / Release Radar)
  weeklyPlaylistTask = cron.schedule('15 4 * * 1', async () => {
    if (!getSpotifyAuth()) return;
    await syncAllEnabledPlaylists('weekly');
    await runScheduledArchives('weekly');
  });

  console.log(
    `[worker] Live sync (${minutes}m) + enrichment sweep (15m) + daily/weekly playlist schedulers active`
  );
}
