import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  CopyCheck,
  ExternalLink,
  Music,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  api,
  type DuplicateCluster,
  type LibraryAnalytics,
  type SyncLog,
} from '../lib/api';

function HorizontalBarList({
  title,
  items,
  colorClass = 'bg-emerald-500',
}: {
  title: string;
  items: Array<{ label: string; count: number }>;
  colorClass?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-3">
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      {items.length === 0 ? (
        <div className="text-xs text-slate-500 py-4 text-center">No data yet.</div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <div key={item.label} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="truncate text-slate-300">{item.label}</span>
                <span className="font-mono text-slate-400">{item.count}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className={`h-full rounded-full ${colorClass}`}
                  style={{ width: `${Math.max(4, Math.round((item.count / max) * 100))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Analytics() {
  const [tab, setTab] = useState<'analytics' | 'auditor'>('analytics');
  const [auditorPrefer, setAuditorPrefer] = useState<
    'officialness' | 'most_played' | 'earliest_liked'
  >('officialness');
  const [analytics, setAnalytics] = useState<LibraryAnalytics | null>(null);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [clusters, setClusters] = useState<DuplicateCluster[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyCluster, setBusyCluster] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = async (prefer = auditorPrefer) => {
    setLoading(true);
    try {
      const [aRes, dRes] = await Promise.all([
        api.getAnalytics(),
        api.getDuplicateClusters(prefer),
      ]);
      setAnalytics(aRes.analytics);
      setLogs(aRes.recentLogs);
      setClusters(dRes.clusters);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll(auditorPrefer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auditorPrefer]);

  const handleConsolidateCluster = async (cluster: DuplicateCluster, keepId: string) => {
    const removeIds = cluster.tracks.filter((t) => t.id !== keepId).map((t) => t.id);
    if (removeIds.length === 0) return;

    const ok = window.confirm(
      `Keep "${cluster.tracks.find((t) => t.id === keepId)?.albumName}" and unlike ${removeIds.length} duplicate edition(s) of "${cluster.canonicalTitle}" from Spotify? (Tip: Save a Backup Snapshot in Settings first!)`
    );
    if (!ok) return;

    setError(null);
    setNotice(null);
    setBusyCluster(cluster.fingerprint);
    try {
      const res = await api.consolidateDuplicates(removeIds, true);
      setNotice(
        `Consolidated "${cluster.canonicalTitle}" — removed ${res.removedCount} duplicate edition(s).`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to consolidate duplicates');
    } finally {
      setBusyCluster(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Library Analytics &amp; Edition Auditor
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Explore your Liked Songs breakdown and clean up duplicate Deluxe/Remaster/Compilation
            editions.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-[#131822] p-1">
          <button
            type="button"
            onClick={() => setTab('analytics')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              tab === 'analytics'
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-slate-300'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Analytics
          </button>
          <button
            type="button"
            onClick={() => setTab('auditor')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              tab === 'auditor' ? 'bg-amber-400 text-slate-950 font-semibold' : 'text-slate-300'
            }`}
          >
            <CopyCheck className="h-3.5 w-3.5" />
            Duplicate Auditor ({clusters.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>{error}</div>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {loading && !analytics ? (
        <div className="rounded-2xl border border-slate-800 bg-[#131822] p-12 text-center text-sm text-slate-500">
          Computing analytics...
        </div>
      ) : tab === 'analytics' && analytics ? (
        <div className="space-y-6">
          {/* KPI Row */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                Total Listening Time
                <Clock className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="mt-2 text-3xl font-bold text-white">{analytics.totalHours}h</div>
              <div className="mt-1 text-xs text-slate-500">
                Across {analytics.totalTracks.toLocaleString()} liked songs
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                Unique Artists
                <Users className="h-4 w-4 text-sky-400" />
              </div>
              <div className="mt-2 text-3xl font-bold text-white">
                {analytics.uniqueArtists.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500">Distinct primary artists</div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                Metadata Coverage
                <Sparkles className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-2 text-3xl font-bold text-white">{analytics.enrichmentPct}%</div>
              <div className="mt-1 text-xs text-slate-500">
                {analytics.enrichedCount.toLocaleString()} enriched tracks
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5">
              <div className="flex items-center justify-between text-xs text-slate-400">
                Duplicate Editions Found
                <CopyCheck className="h-4 w-4 text-rose-400" />
              </div>
              <div className="mt-2 text-3xl font-bold text-white">
                {analytics.duplicateClusterCount}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {analytics.extraDuplicateTracks} extra edition copies
              </div>
            </div>
          </div>

          {/* Monthly Liking Velocity */}
          {analytics.monthlyVelocity.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5">
              <h3 className="text-sm font-semibold text-white">
                Monthly Liking Velocity (Last {analytics.monthlyVelocity.length} Active Months)
              </h3>
              <div className="mt-4 flex h-40 items-end gap-2">
                {(() => {
                  const maxV = Math.max(1, ...analytics.monthlyVelocity.map((m) => m.count));
                  return analytics.monthlyVelocity.map((m) => (
                    <div key={m.month} className="flex flex-1 flex-col items-center gap-1.5">
                      <span className="text-[10px] font-mono text-slate-400">{m.count}</span>
                      <div
                        className="w-full rounded-t-md bg-emerald-500/80 transition hover:bg-emerald-400"
                        style={{
                          height: `${Math.max(8, Math.round((m.count / maxV) * 110))}px`,
                        }}
                      />
                      <span className="text-[9px] text-slate-500 truncate max-w-full">
                        {m.month.slice(2)}
                      </span>
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}

          {/* Breakdown Grid */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <HorizontalBarList
              title="By Decade"
              items={analytics.decades}
              colorClass="bg-sky-400"
            />
            <HorizontalBarList
              title="Top Genres"
              items={analytics.topGenres}
              colorClass="bg-emerald-500"
            />
            <HorizontalBarList
              title="Top Artists"
              items={analytics.topArtists}
              colorClass="bg-amber-400"
            />
            <HorizontalBarList
              title="Moods"
              items={analytics.topMoods}
              colorClass="bg-purple-400"
            />
            <HorizontalBarList
              title="Top Nationalities"
              items={analytics.topNationalities}
              colorClass="bg-teal-400"
            />
            {analytics.topPlayedTracks.length > 0 && (
              <HorizontalBarList
                title={`Most Played Tracks (${analytics.totalTrackedPlays.toLocaleString()} plays)`}
                items={analytics.topPlayedTracks}
                colorClass="bg-rose-400"
              />
            )}

            {/* Sync Health Telemetry */}
            <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Activity className="h-4 w-4 text-emerald-400" />
                Recent Sync Health
              </h3>
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {logs.slice(0, 10).map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start gap-2 rounded-xl border border-slate-800/70 bg-[#0B0E14] p-2.5 text-xs"
                  >
                    {log.status === 'success' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-medium capitalize text-slate-200">{log.mode}</span>
                        <span className="text-slate-500">
                          {new Date(log.started_at + 'Z').toLocaleDateString()}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {log.message || `${log.tracks_added} added`}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* DUPLICATE & ALTERNATE EDITION AUDITOR TAB */
        <div className="space-y-4">
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-500/20 bg-[#131822] p-5 text-xs text-slate-300 sm:flex-row sm:items-center">
            <div>
              <strong className="text-amber-300">The "40 Versions of Master of Puppets" Fix:</strong>{' '}
              Groups duplicate editions of the same song in your Liked Songs and highlights your
              preferred version (with personal play counts).
            </div>
            <div className="inline-flex shrink-0 rounded-lg border border-slate-800 bg-[#0B0E14] p-0.5">
              <button
                type="button"
                onClick={() => setAuditorPrefer('officialness')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  auditorPrefer === 'officialness'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Prefer Studio Album
              </button>
              <button
                type="button"
                onClick={() => setAuditorPrefer('most_played')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  auditorPrefer === 'most_played'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Prefer Most Played
              </button>
              <button
                type="button"
                onClick={() => setAuditorPrefer('earliest_liked')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  auditorPrefer === 'earliest_liked'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Prefer Earliest Liked (OG)
              </button>
            </div>
          </div>

          {clusters.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-[#131822]/50 p-12 text-center text-sm text-slate-400">
              Your Liked Songs library is spotless — zero duplicate editions detected!
            </div>
          ) : (
            <div className="space-y-4">
              {clusters.map((cluster) => (
                <div
                  key={cluster.fingerprint}
                  className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        {cluster.canonicalTitle}{' '}
                        <span className="font-normal text-slate-400">— {cluster.primaryArtist}</span>
                      </h3>
                      <p className="text-xs text-slate-500">
                        {cluster.tracks.length} editions found in your Liked Songs
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {cluster.tracks.map((t) => (
                      <div
                        key={t.id}
                        className={`flex flex-col justify-between gap-3 rounded-xl border px-3.5 py-2.5 sm:flex-row sm:items-center ${
                          t.recommended
                            ? 'border-emerald-500/40 bg-emerald-500/5'
                            : 'border-slate-800/80 bg-[#0B0E14]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {t.albumImageUrl ? (
                            <img
                              src={t.albumImageUrl}
                              alt={t.albumName}
                              className="h-10 w-10 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
                              <Music className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <a
                                href={t.externalUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 truncate text-xs font-semibold text-white hover:text-emerald-400"
                              >
                                {t.name}
                                <ExternalLink className="h-3 w-3 opacity-50" />
                              </a>
                              {t.recommended && (
                                <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                  Recommended
                                </span>
                              )}
                              {t.earliestLiked && (
                                <span className="shrink-0 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                                  OG Liked
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[11px] text-slate-400">
                              Album: <span className="text-slate-300">{t.albumName}</span> •{' '}
                              {t.releaseYear || '—'} •{' '}
                              <span className="text-sky-300">
                                Liked {new Date(t.addedAt).toLocaleDateString()}
                              </span>{' '}
                              •{' '}
                              <span className="font-semibold text-emerald-300">
                                {t.playCount} {t.playCount === 1 ? 'play' : 'plays'}
                              </span>{' '}
                              • Officialness {t.officialnessScore}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={busyCluster === cluster.fingerprint}
                          onClick={() => handleConsolidateCluster(cluster, t.id)}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Keep This &amp; Clean Others
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
