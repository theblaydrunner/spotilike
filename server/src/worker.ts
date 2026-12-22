import cron, { type ScheduledTask } from 'node-cron';
import { getLibraryStats, getSetting, getSpotifyAuth } from './db.js';
import {
  getEnrichmentProgress,
  getEnrichmentSettings,
  runEnrichmentBatch,
} from './enrichment/pipeline.js';
import { getLiveSyncState, runLikedSongsSync } from './sync.js';

let syncTask: ScheduledTask | null = null;
let enrichmentTask: ScheduledTask | null = null;

export function getSyncIntervalMinutes(): number {
  const raw = Number(getSetting('sync_interval_minutes') || '10');
  if (!Number.isFinite(raw) || raw < 5) return 10;
  if (raw > 60) return 60;
  return Math.round(raw);
}

export function startSyncWorker(): void {
  if (syncTask) {
    syncTask.stop();
    syncTask = null;
  }
  if (enrichmentTask) {
    enrichmentTask.stop();
    enrichmentTask = null;
  }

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

  // Periodic background enrichment sweep every 15 minutes for any remaining unenriched tracks
  enrichmentTask = cron.schedule('*/15 * * * *', async () => {
    if (!getEnrichmentSettings().autoRun) return;
    if (getEnrichmentProgress().running) return;
    const stats = getLibraryStats();
    if (stats.pendingEnrichment <= 0) return;
    try {
      await runEnrichmentBatch({ limit: 50 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[worker] enrichment sweep failed: ${msg}`);
    }
  });

  console.log(`[worker] Live sync scheduler active (every ${minutes} min) + enrichment sweep (15 min)`);
}
