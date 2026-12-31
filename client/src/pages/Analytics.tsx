import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Clock,
  CopyCheck,
  ExternalLink,
  HeartPulse,
  History,
  Music,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  api,
  type DedupHistoryItem,
  type DuplicateCluster,
  type LibraryAnalytics,
  type LibraryHealthScanResult,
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
  const [tab, setTab] = useState<'analytics' | 'auditor' | 'healer'>('analytics');
  const [auditorPrefer, setAuditorPrefer] = useState<
    'officialness' | 'most_played' | 'earliest_liked'
  >('officialness');
  const [auditorSubTab, setAuditorSubTab] = useState<'clusters' | 'history'>('clusters');
  const [dedupHistory, setDedupHistory] = useState<DedupHistoryItem[]>([]);
  const [undoBusyId, setUndoBusyId] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<LibraryAnalytics | null>(null);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [clusters, setClusters] = useState<DuplicateCluster[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyCluster, setBusyCluster] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Track Healer state
  const [healerDepth, setHealerDepth] = useState<number>(500);
  const [healerScanning, setHealerScanning] = useState(false);
  const [healerBusyId, setHealerBusyId] = useState<string | null>(null);
  const [healthScan, setHealthScan] = useState<LibraryHealthScanResult | null>(null);

  const handleRunHealthScan = async () => {
    setError(null);
    setNotice(null);
    setHealerScanning(true);
    try {
      const res = await api.scanLibraryHealth(healerDepth);
      setHealthScan(res.scan);
      setNotice(
        `Scanned ${res.scan.scannedCount} tracks — found ${res.scan.unavailableCount} unavailable and ${res.scan.relinkedCount} relinked.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Library health scan failed');
    } finally {
      setHealerScanning(false);
    }
  };

  const handleHealPairs = async (
    pairs: Array<{ oldTrackId: string; newTrackId: string }>,
    busyKey: string
  ) => {
    if (pairs.length === 0) return;
    setError(null);
    setNotice(null);
    setHealerBusyId(busyKey);
    try {
      const res = await api.healTracks(pairs);
      setNotice(
        `Healed ${res.healedCount} track${res.healedCount === 1 ? '' : 's'} — playable studio editions saved to Spotify Liked Songs!`
      );
      if (healthScan) {
        const healedOldIds = new Set(pairs.map((p) => p.oldTrackId));
        const remaining = healthScan.issues.filter((i) => !healedOldIds.has(i.trackId));
        setHealthScan({
          ...healthScan,
          issues: remaining,
          unavailableCount: remaining.filter((i) => i.issueType === 'unavailable').length,
          relinkedCount: remaining.filter((i) => i.issueType === 'relinked').length,
          healableCount: remaining.filter((i) => Boolean(i.replacement)).length,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Track healing failed');
    } finally {
      setHealerBusyId(null);
    }
  };

  const loadAll = async (prefer = auditorPrefer) => {
    setLoading(true);
    try {
      const [aRes, dRes, hRes] = await Promise.all([
        api.getAnalytics(),
        api.getDuplicateClusters(prefer),
        api.getDedupHistory(),
      ]);
      setAnalytics(aRes.analytics);
      setLogs(aRes.recentLogs);
      setClusters(dRes.clusters);
      setDedupHistory(hRes.items);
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
      const keptTrack = cluster.tracks.find((t) => t.id === keepId);
      const res = await api.consolidateDuplicates(removeIds, true, {
        keepTrackId: keepId,
        keepTrackName: keptTrack ? `${keptTrack.name} (${keptTrack.albumName})` : '',
      });
      setNotice(
        `Consolidated "${cluster.canonicalTitle}" — removed ${res.removedCount} duplicate edition(s). Changed your mind? Open History & Undo to restore.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to consolidate duplicates');
    } finally {
      setBusyCluster(null);
    }
  };

  const handleUndoDedup = async (item: DedupHistoryItem) => {
    setError(null);
    setNotice(null);
    setUndoBusyId(item.id);
    try {
      await api.undoDedupHistory(item.id);
      setNotice(
        `Restored "${item.name}" (${item.albumName}) back to your Spotify Liked Songs and local library!`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to undo deduplication');
    } finally {
      setUndoBusyId(null);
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
          <button
            type="button"
            onClick={() => setTab('healer')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              tab === 'healer' ? 'bg-rose-400 text-slate-950 font-semibold' : 'text-slate-300'
            }`}
          >
            <HeartPulse className="h-3.5 w-3.5" />
            Track Healer{healthScan ? ` (${healthScan.issues.length})` : ''}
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

            {/* Sonic DNA Profile + Top Bespoke AI Vibes & Subgenres */}
            {analytics.sonicProfile && (
              <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-purple-400" />
                  Sonic DNA Profile (MIR Science)
                </h3>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-2.5">
                    <div className="font-mono text-lg font-bold text-emerald-300">
                      {analytics.sonicProfile.avgBpm}
                    </div>
                    <div className="text-[10px] uppercase text-slate-500">Avg BPM</div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-2.5">
                    <div className="font-mono text-lg font-bold text-sky-300">
                      {analytics.sonicProfile.avgValence}
                    </div>
                    <div className="text-[10px] uppercase text-slate-500">Avg Valence</div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-2.5">
                    <div className="font-mono text-lg font-bold text-amber-300">
                      {analytics.sonicProfile.avgArousal}
                    </div>
                    <div className="text-[10px] uppercase text-slate-500">Avg Arousal</div>
                  </div>
                </div>
                {analytics.sonicProfile.topKeys.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Top Camelot Musical Keys
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {analytics.sonicProfile.topKeys.map((k) => (
                        <span
                          key={k.label}
                          className="rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 font-mono text-[11px] text-purple-300"
                        >
                          {k.label} <span className="opacity-65">({k.count})</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {analytics.topVibes && analytics.topVibes.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Top Bespoke AI Vibes
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {analytics.topVibes.slice(0, 12).map((v) => (
                        <span
                          key={v.label}
                          className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-300"
                        >
                          {v.label} <span className="opacity-65">({v.count})</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {analytics.topSubgenres && analytics.topSubgenres.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Top Subgenres
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {analytics.topSubgenres.slice(0, 10).map((sg) => (
                        <span
                          key={sg.label}
                          className="rounded-md border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[11px] text-teal-300"
                        >
                          {sg.label} <span className="opacity-65">({sg.count})</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Coverage Funnel */}
                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Enrichment &amp; Sonic DNA Coverage Funnel
                  </div>
                  {[
                    { label: 'Base Enriched', val: analytics.enrichedCount, color: 'bg-emerald-400' },
                    {
                      label: 'Real Deezer BPM',
                      val: analytics.sonicProfile.bpmMeasuredCount ?? 0,
                      color: 'bg-sky-400',
                    },
                    {
                      label: 'AI Sonic DNA',
                      val: analytics.sonicProfile.aiMeasuredCount,
                      color: 'bg-amber-400',
                    },
                  ].map((row) => {
                    const pct =
                      analytics.totalTracks > 0
                        ? Math.round((row.val / analytics.totalTracks) * 100)
                        : 0;
                    return (
                      <div key={row.label} className="space-y-0.5 text-[11px]">
                        <div className="flex justify-between text-slate-300">
                          <span>{row.label}</span>
                          <span className="font-mono text-slate-400">
                            {row.val.toLocaleString()} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div className={`h-full ${row.color}`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Granular MIR Breakdown: BPM Histogram + Emotional Quadrants + Track Durations + Unplayed Artists */}
            {analytics.sonicProfile?.bpmDistribution && (
              <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <BarChart3 className="h-4 w-4 text-sky-400" />
                  Tempo, Mood Quadrants &amp; Duration Breakdown
                </h3>

                <div className="space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    BPM Distribution
                  </div>
                  {(() => {
                    const maxB = Math.max(
                      1,
                      ...analytics.sonicProfile!.bpmDistribution!.map((x) => x.count)
                    );
                    return analytics.sonicProfile!.bpmDistribution!.map((b) => (
                      <div key={b.label} className="flex items-center gap-2 text-[11px]">
                        <span className="w-24 shrink-0 text-slate-300">{b.label}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full bg-emerald-400"
                            style={{ width: `${Math.round((b.count / maxB) * 100)}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono text-slate-400">{b.count}</span>
                      </div>
                    ));
                  })()}
                </div>

                {analytics.sonicProfile.quadrantBreakdown && (
                  <div className="space-y-2 pt-2 border-t border-slate-800/80">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Russell Emotional Quadrants
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {analytics.sonicProfile.quadrantBreakdown.map((q) => {
                        const pct =
                          analytics.totalTracks > 0
                            ? Math.round((q.count / analytics.totalTracks) * 100)
                            : 0;
                        return (
                          <div
                            key={q.label}
                            className="rounded-xl border border-slate-800 bg-[#0B0E14] p-2.5"
                          >
                            <div className="text-[11px] font-medium text-slate-200">{q.label}</div>
                            <div className="mt-0.5 font-mono text-xs text-emerald-300">
                              {q.count.toLocaleString()}{' '}
                              <span className="text-slate-500">({pct}%)</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {analytics.sonicProfile.durationDistribution && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Track Lengths:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {analytics.sonicProfile.durationDistribution.map((d) => (
                        <span
                          key={d.label}
                          className="rounded-md border border-slate-800 bg-[#0B0E14] px-2 py-0.5 font-mono text-slate-300"
                        >
                          {d.label}: <strong className="text-white">{d.count}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {analytics.sonicProfile.topUnplayedArtists &&
                  analytics.sonicProfile.topUnplayedArtists.length > 0 && (
                    <div className="pt-2 border-t border-slate-800/80">
                      <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Most Liked With 0 Tracked Plays
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {analytics.sonicProfile.topUnplayedArtists.slice(0, 8).map((a) => (
                          <span
                            key={a.label}
                            className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-200"
                          >
                            {a.label} <span className="opacity-70">({a.count})</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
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
      ) : tab === 'auditor' ? (
        /* DUPLICATE & ALTERNATE EDITION AUDITOR TAB */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-slate-800 bg-[#131822] p-1">
              <button
                type="button"
                onClick={() => setAuditorSubTab('clusters')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  auditorSubTab === 'clusters'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <CopyCheck className="h-3.5 w-3.5" />
                Active Clusters ({clusters.length})
              </button>
              <button
                type="button"
                onClick={() => setAuditorSubTab('history')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  auditorSubTab === 'history'
                    ? 'bg-sky-400 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                History &amp; Undo ({dedupHistory.filter((h) => !h.undoneAt).length})
              </button>
            </div>
          </div>

          {auditorSubTab === 'history' ? (
            <div className="space-y-3">
              {dedupHistory.length === 0 ? (
                <div className="rounded-2xl border border-slate-800 bg-[#131822] p-10 text-center text-sm text-slate-400">
                  No deduplication history yet. Any duplicate editions you clean up will appear here
                  with 1-click Undo (Re-Like on Spotify).
                </div>
              ) : (
                dedupHistory.map((item) => (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                      item.undoneAt
                        ? 'border-slate-800/60 bg-[#131822]/50 opacity-70'
                        : 'border-slate-800 bg-[#131822]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.albumImageUrl ? (
                        <img
                          src={item.albumImageUrl}
                          alt={item.albumName}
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
                            href={item.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 truncate text-xs font-semibold text-white hover:text-emerald-400"
                          >
                            {item.name}
                            <ExternalLink className="h-3 w-3 opacity-50" />
                          </a>
                          <span className="truncate text-xs text-slate-400">
                            — {item.primaryArtist}
                          </span>
                          {item.undoneAt && (
                            <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              Restored
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-slate-400">
                          Removed Album: <span className="text-slate-300">{item.albumName}</span> •{' '}
                          Liked {new Date(item.addedAt).toLocaleDateString()} • Removed{' '}
                          {new Date(item.removedAt + 'Z').toLocaleString()}
                          {item.keptTrackName ? ` • Kept: ${item.keptTrackName}` : ''}
                        </div>
                      </div>
                    </div>

                    {!item.undoneAt && (
                      <button
                        type="button"
                        disabled={undoBusyId === item.id}
                        onClick={() => handleUndoDedup(item)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500 hover:text-slate-950 disabled:opacity-40 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {undoBusyId === item.id ? 'Restoring...' : 'Undo (Re-Like)'}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-500/20 bg-[#131822] p-5 text-xs text-slate-300 sm:flex-row sm:items-center">
            <div>
              <strong className="text-amber-300">Duplicate Edition Auditor:</strong> Automatically
              groups alternate editions (Deluxe, Remaster, Compilation, Single) of the same song in
              your Liked Songs so you can keep your preferred release and clean up extras with
              1-click Undo.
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
            </>
          )}
        </div>
      ) : null}

      {tab === 'healer' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Greyed-Out &amp; Relinked Track Healer
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Checks your Liked Songs against Spotify&apos;s live market catalog to detect
                  greyed-out / unplayable tracks or silently relinked editions and swap them for
                  playable canonical studio releases.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={healerDepth}
                  onChange={(e) => setHealerDepth(Number(e.target.value))}
                  className="rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-200"
                >
                  <option value={250}>Scan latest 250 tracks</option>
                  <option value={500}>Scan latest 500 tracks</option>
                  <option value={1000}>Scan latest 1,000 tracks</option>
                  <option value={2500}>Scan full library (up to 2,500)</option>
                </select>
                <button
                  type="button"
                  onClick={handleRunHealthScan}
                  disabled={healerScanning}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${healerScanning ? 'animate-spin' : ''}`} />
                  {healerScanning ? 'Scanning Spotify...' : 'Scan Library Health'}
                </button>
              </div>
            </div>

            {healthScan && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3">
                  <div className="text-[11px] text-slate-400">Tracks Scanned</div>
                  <div className="mt-0.5 text-lg font-bold text-white">
                    {healthScan.scannedCount}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3">
                  <div className="text-[11px] text-slate-400">Greyed-Out / Unavailable</div>
                  <div className="mt-0.5 text-lg font-bold text-rose-400">
                    {healthScan.unavailableCount}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3">
                  <div className="text-[11px] text-slate-400">Relinked Editions</div>
                  <div className="mt-0.5 text-lg font-bold text-amber-300">
                    {healthScan.relinkedCount}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3">
                  <div className="text-[11px] text-slate-400">Auto-Healable</div>
                  <div className="mt-0.5 text-lg font-bold text-emerald-400">
                    {healthScan.healableCount}
                  </div>
                </div>
              </div>
            )}
          </div>

          {healthScan && healthScan.healableCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={healerBusyId === '__all__'}
                onClick={() =>
                  handleHealPairs(
                    healthScan.issues
                      .filter((i) => Boolean(i.replacement))
                      .map((i) => ({
                        oldTrackId: i.trackId,
                        newTrackId: i.replacement!.id,
                      })),
                    '__all__'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                <HeartPulse className="h-3.5 w-3.5" />
                {healerBusyId === '__all__'
                  ? 'Healing All...'
                  : `Heal All ${healthScan.healableCount} Playable Matches`}
              </button>
            </div>
          )}

          {healthScan && healthScan.issues.length === 0 ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-8 text-center text-sm text-emerald-200">
              Your scanned library is 100% healthy — no greyed-out or broken tracks detected!
            </div>
          ) : (
            healthScan && (
              <div className="space-y-3">
                {healthScan.issues.map((issue) => (
                  <div
                    key={issue.trackId}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-[#131822] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-white">
                          {issue.name}
                        </span>
                        <span className="text-xs text-slate-400">— {issue.primaryArtist}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            issue.issueType === 'unavailable'
                              ? 'border border-rose-500/30 bg-rose-500/10 text-rose-300'
                              : 'border border-amber-500/30 bg-amber-500/10 text-amber-300'
                          }`}
                        >
                          {issue.issueType}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400">
                        Old Album: <span className="text-slate-300">{issue.albumName}</span> •{' '}
                        {issue.reason}
                      </div>
                      {issue.replacement ? (
                        <div className="text-xs text-emerald-300">
                          Replacement:{' '}
                          <a
                            href={issue.replacement.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold underline"
                          >
                            {issue.replacement.name} ({issue.replacement.albumName})
                          </a>{' '}
                          <span className="text-slate-400">
                            •{' '}
                            {issue.replacement.source === 'spotify_relink'
                              ? 'Spotify Official Relink'
                              : `Studio Search Match (score ${issue.replacement.officialnessScore})`}
                          </span>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">
                          No playable replacement found on Spotify in your region.
                        </div>
                      )}
                    </div>

                    {issue.replacement && (
                      <button
                        type="button"
                        disabled={healerBusyId === issue.trackId}
                        onClick={() =>
                          handleHealPairs(
                            [{ oldTrackId: issue.trackId, newTrackId: issue.replacement!.id }],
                            issue.trackId
                          )
                        }
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-40 cursor-pointer"
                      >
                        <HeartPulse className="h-3.5 w-3.5" />
                        {healerBusyId === issue.trackId ? 'Healing...' : 'Heal Track'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
