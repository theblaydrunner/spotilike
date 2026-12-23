import {
  getArchiveById,
  getSpotifyAuth,
  listPlaylistArchives,
  updateArchiveSyncResult,
} from './db.js';
import {
  addTracksToSpotifyPlaylist,
  createSpotifyPlaylist,
  fetchPlaylistTrackIds,
} from './spotify.js';

export async function runPlaylistArchiveSnapshot(id: string): Promise<{
  archiveId: string;
  archiveSpotifyId: string;
  sourceCount: number;
  addedCount: number;
}> {
  if (!getSpotifyAuth()) {
    throw new Error('Spotify is not connected.');
  }
  const arch = getArchiveById(id);
  if (!arch) {
    throw new Error('Archive rule not found.');
  }

  let archiveSpotifyId = arch.archive_playlist_id || '';
  try {
    const sourceTrackIds = await fetchPlaylistTrackIds(arch.source_playlist_id);
    if (!archiveSpotifyId) {
      const created = await createSpotifyPlaylist(
        arch.archive_name,
        `Permanent Spotilike archive of "${arch.source_name}".`,
        false
      );
      archiveSpotifyId = created.id;
    }

    const existingArchiveIds = await fetchPlaylistTrackIds(archiveSpotifyId);
    const toAddUris: string[] = [];
    for (const tid of sourceTrackIds) {
      if (!existingArchiveIds.has(tid)) {
        toAddUris.push(`spotify:track:${tid}`);
      }
    }

    if (toAddUris.length > 0) {
      await addTracksToSpotifyPlaylist(archiveSpotifyId, toAddUris);
    }

    updateArchiveSyncResult(arch.id, {
      archivePlaylistId: archiveSpotifyId,
      totalArchived: existingArchiveIds.size + toAddUris.length,
      lastError: null,
    });

    return {
      archiveId: arch.id,
      archiveSpotifyId,
      sourceCount: sourceTrackIds.size,
      addedCount: toAddUris.length,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    updateArchiveSyncResult(arch.id, {
      archivePlaylistId: archiveSpotifyId || null,
      totalArchived: arch.total_archived,
      lastError: msg,
    });
    throw err;
  }
}

export async function runScheduledArchives(cadence: 'daily' | 'weekly'): Promise<void> {
  if (!getSpotifyAuth()) return;
  const targets = listPlaylistArchives().filter(
    (a) => a.enabled === 1 && a.cadence === cadence
  );
  for (const a of targets) {
    try {
      await runPlaylistArchiveSnapshot(a.id);
    } catch (err) {
      console.error(`[archiver] failed snapshotting "${a.source_name}":`, err);
    }
  }
}
