import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Heart,
  Layers,
  Music,
  RefreshCw,
  Shuffle,
  Sparkles,
  Wand2,
  XCircle,
} from 'lucide-react';
import { api, type AppStatus, type LibraryTrack } from '../lib/api';
import { TagLegend } from '../components/TagLegend';
import { useTheme } from '../lib/theme';

interface DashboardProps {
  status: AppStatus | null;
  onSyncNow: () => void;
}

const DEMO_TRACKS = [
  { name: "Don't Start Now", artist: 'Dua Lipa', tags: ['Upbeat', '2010s', 'Pop'] },
  { name: 'Super Trouper', artist: 'ABBA', tags: ['1980s', 'Swedish', 'Pop'] },
  { name: 'Tieduprightnow', artist: 'Parcels', tags: ['Chill', 'Australian', 'Indie'] },
  { name: 'Love Will Tear Us Apart', artist: 'Joy Division', tags: ['1980s', 'British', 'Rock'] },
];

const UPCOMING_CATEGORIES = [
  { name: 'Mood', desc: 'Beats, Chill, High Energy, Moody, Party, Upbeat', icon: Sparkles, version: 'Live' },
  { name: 'Genre & Subgenre', desc: '37+ genres enriched via MusicBrainz, Last.fm & AI', icon: Music, version: 'Live' },
  { name: 'Decade', desc: '1940s through 2020s auto-sorted from release date', icon: Calendar, version: 'Live' },
  { name: 'Nationality', desc: '35+ artist nationalities via MusicBrainz', icon: Globe, version: 'Live' },
  { name: 'Liked At & Latest N', desc: 'Monthly, Seasonal, Yearly & rolling 50–500 windows', icon: Clock, version: 'Live' },
  { name: 'Randomized & Everything', desc: 'Daily/Weekly shuffles, Partitions & 10k auto-overflow', icon: Shuffle, version: 'Live' },
];

export function Dashboard({ status, onSyncNow }: DashboardProps) {
  const { uiMode } = useTheme();
  const isSimple = uiMode === 'simple';
  const [recentTracks, setRecentTracks] = useState<LibraryTrack[]>([]);

  useEffect(() => {
    if (status?.stats.totalTracks) {
      api
        .getLibrary({ limit: 5, sort: 'added_desc' })
        .then((res) => setRecentTracks(res.items))
        .catch(() => {});
    }
  }, [status?.stats.totalTracks]);

  const lastLog = status?.recentLogs?.[0];
  const totalTracks = status?.stats.totalTracks || 0;
  const enrichedTracks = status?.stats.enrichedTracks || 0;
  const enrichmentPct = totalTracks > 0 ? Math.round((enrichedTracks / totalTracks) * 100) : 0;

  return (
    <div className="space-y-8">
      {/* Setup Banner if not connected */}
      {!status?.spotifyConnected && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-[#131822] to-[#131822] p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-white">Finish setting up Spotilike</h2>
            <p className="mt-1 text-sm text-slate-400">
              Connect your Spotify Premium account via the 4-step Setup Wizard to start live syncing
              your Liked Songs.
            </p>
          </div>
          <Link
            to="/setup"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            <Wand2 className="h-4 w-4" />
            Launch Setup Wizard
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800/90 bg-[#131822] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            Liked Songs Synced
            <Heart className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-3xl font-bold tracking-tight text-white">
            {status?.stats.totalTracks.toLocaleString() || '0'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Zero track caps • Stored in SQLite</div>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#131822] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            Enrichment Coverage
            <Sparkles className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-3xl font-bold tracking-tight text-white">{enrichmentPct}%</div>
          <div className="mt-1 text-xs text-slate-500">
            {status?.enrichmentState.running
              ? `Enriching ${status.enrichmentState.processed}/${status.enrichmentState.totalTarget}...`
              : `${enrichedTracks.toLocaleString()} / ${totalTracks.toLocaleString()} tracks tagged`}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#131822] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            Live Sync Cadence
            <RefreshCw className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-3xl font-bold tracking-tight text-white">
            {status?.syncIntervalMinutes || 10}m
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {status?.spotifyConnected ? 'Background worker active' : 'Waiting for Spotify OAuth'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800/90 bg-[#131822] p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            Last Sync Status
            <Activity className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-lg font-semibold text-white truncate">
            {status?.syncState.running
              ? 'Syncing now...'
              : lastLog
              ? lastLog.status === 'success'
                ? 'Healthy'
                : 'Error'
              : 'Not run yet'}
          </div>
          <div className="mt-1 truncate text-xs text-slate-500">
            {lastLog?.message || 'Trigger a sync to import your library'}
          </div>
        </div>
      </div>

      {/* Main 2-column section: Latest Liked Songs + Sync Activity */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-800/90 bg-[#131822] p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">
                {recentTracks.length > 0 ? 'Latest Liked Songs' : 'How Spotilike Organizes Your Likes'}
              </h2>
              <p className="text-xs text-slate-400">
                {recentTracks.length > 0
                  ? 'Most recently added tracks in your synced library'
                  : 'Preview of how tracks map to automatic playlists once connected'}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              {!isSimple && <TagLegend />}
              <Link
                to="/library"
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                {isSimple ? 'Open Liked Songs →' : 'Open Library →'}
              </Link>
            </div>
          </div>

          <div className="space-y-2.5">
            {recentTracks.length > 0
              ? recentTracks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-[#0B0E14]/80 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {t.albumImageUrl ? (
                        <img
                          src={t.albumImageUrl}
                          alt={t.albumName}
                          className="h-10 w-10 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
                          <Music className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-white">{t.name}</div>
                        <div className="truncate text-xs text-slate-400">
                          {isSimple ? (
                            t.primaryArtist
                          ) : (
                            <Link
                              to={`/discover?tab=explore&kind=artist&q=${encodeURIComponent(t.primaryArtist)}`}
                              title={`Explore ${t.primaryArtist} in Discover Similarity Web`}
                              className="hover:text-emerald-400 hover:underline"
                            >
                              {t.primaryArtist}
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 max-w-[55%]">
                      {t.genres.slice(0, 2).map((g) => (
                        <span
                          key={g}
                          className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"
                        >
                          {g}
                        </span>
                      ))}
                      {t.subgenres.slice(0, 1).map((sg) => (
                        <span
                          key={sg}
                          className="hidden sm:inline-block rounded-md border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[11px] font-medium text-teal-300"
                        >
                          {sg}
                        </span>
                      ))}
                      {t.moods.slice(0, 1).map((m) => (
                        <span
                          key={m}
                          className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300"
                        >
                          {m}
                        </span>
                      ))}
                      {t.vibes.slice(0, 2).map((v) => (
                        <span
                          key={v}
                          className="hidden md:inline-block rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300"
                        >
                          {v}
                        </span>
                      ))}
                      {t.decade && (
                        <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                          {t.decade}
                        </span>
                      )}
                      <Heart className="h-4 w-4 fill-emerald-500 text-emerald-500" />
                    </div>
                  </div>
                ))
              : DEMO_TRACKS.map((t) => (
                  <div
                    key={t.name}
                    className="flex items-center justify-between gap-4 rounded-xl border border-slate-800/80 bg-[#0B0E14]/80 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-white">{t.name}</div>
                      <div className="truncate text-xs text-slate-400">{t.artist}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {t.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-300"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
          </div>
        </div>

        {/* Recent Sync Activity */}
        <div className="rounded-2xl border border-slate-800/90 bg-[#131822] p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Sync Activity</h2>
            {status?.spotifyConnected && (
              <button
                type="button"
                onClick={onSyncNow}
                disabled={status.syncState.running}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300 disabled:opacity-50 cursor-pointer"
              >
                Sync now
              </button>
            )}
          </div>

          {status?.recentLogs && status.recentLogs.length > 0 ? (
            <div className="space-y-2.5">
              {status.recentLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-800/70 bg-[#0B0E14]/70 p-3 text-xs"
                >
                  {log.status === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  ) : log.status === 'error' ? (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  ) : (
                    <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-amber-400" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium capitalize text-slate-200">{log.mode} sync</span>
                      <span className="text-[11px] text-slate-500">
                        {new Date(log.started_at + 'Z').toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-slate-400">
                      {log.message || `${log.tracks_added} added / ${log.tracks_fetched} scanned`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
              No sync runs yet. Connect Spotify to start live background syncing.
            </div>
          )}
        </div>
      </div>

      {/* Playlist Generators Preview Grid (shown before first Spotify connection) */}
      {!status?.spotifyConnected && (
      <div>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-white">
              Playlist Generators ({status?.managedPlaylistsCount || 0} active)
            </h2>
          </div>
          <Link
            to="/playlists"
            className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
          >
            Open Playlists Hub →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {UPCOMING_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            return (
              <Link
                key={cat.name}
                to="/playlists"
                className="rounded-2xl border border-slate-800/80 bg-[#131822]/80 p-5 transition hover:border-emerald-500/40"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800/90 text-emerald-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                    {cat.version}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-white">{cat.name}</h3>
                <p className="mt-1 text-xs text-slate-400">{cat.desc}</p>
              </Link>
            );
          })}
        </div>
      </div>
      )}
    </div>
  );
}
