import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Clock,
  ExternalLink,
  Globe,
  Layers,
  ListMusic,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  api,
  type AppStatus,
  type ManagedPlaylist,
  type PlaylistCategory,
  type PlaylistPreset,
} from '../lib/api';

interface PlaylistsProps {
  status: AppStatus | null;
  refreshStatus: () => Promise<void>;
}

const CATEGORY_TABS: Array<{
  id: PlaylistCategory | 'misc';
  label: string;
  icon: typeof Sparkles;
}> = [
  { id: 'mood', label: 'Mood', icon: Sparkles },
  { id: 'genre', label: 'Genre', icon: Music },
  { id: 'decade', label: 'Decade', icon: Calendar },
  { id: 'nationality', label: 'Nationality', icon: Globe },
  { id: 'liked_at', label: 'Liked At', icon: Clock },
  { id: 'latest', label: 'Latest N', icon: ListMusic },
  { id: 'randomized', label: 'Randomized', icon: Shuffle },
  { id: 'misc', label: 'Everything & Partitions', icon: Layers },
];

export function Playlists({ status, refreshStatus }: PlaylistsProps) {
  const [managed, setManaged] = useState<ManagedPlaylist[]>([]);
  const [presets, setPresets] = useState<PlaylistPreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<PlaylistCategory | 'misc'>('mood');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const res = await api.getPlaylists();
      setManaged(res.managed);
      setPresets(res.presets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load playlists');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredPresets = useMemo(() => {
    return presets.filter((p) => {
      const inTab =
        activeTab === 'misc'
          ? p.category === 'everything' || p.category === 'partition'
          : p.category === activeTab;
      if (!inTab) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    });
  }, [presets, activeTab, search]);

  const handleCreatePreset = async (preset: PlaylistPreset) => {
    setError(null);
    setBusyId(preset.key);
    try {
      await api.createPlaylist({
        name: preset.name,
        description: preset.description,
        rule: preset.rule,
        refreshCadence: preset.cadence,
        syncNow: Boolean(status?.spotifyConnected),
      });
      await loadData();
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create playlist');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncOne = async (id: string) => {
    setError(null);
    setBusyId(id);
    try {
      await api.syncPlaylist(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Playlist sync failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncAll = async () => {
    setError(null);
    setSyncingAll(true);
    try {
      await api.syncAllPlaylists();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync all failed');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleToggleEnabled = async (pl: ManagedPlaylist) => {
    await api.updatePlaylist(pl.id, { enabled: !pl.enabled });
    await loadData();
  };

  const handleToggleUnlike = async (pl: ManagedPlaylist) => {
    await api.updatePlaylist(pl.id, { unlikeSync: !pl.unlikeSync });
    await loadData();
  };

  const handleDelete = async (id: string) => {
    await api.deletePlaylist(id);
    await loadData();
    await refreshStatus();
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Managed Playlists Hub</h1>
          <p className="mt-1 text-sm text-slate-400">
            Create unlimited auto-updating Spotify playlists — zero caps, 10k auto-overflow, and
            optional True Unlike Sync.
          </p>
        </div>

        {managed.length > 0 && status?.spotifyConnected && (
          <button
            type="button"
            onClick={handleSyncAll}
            disabled={syncingAll}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
            {syncingAll ? 'Syncing All...' : 'Sync All Playlists'}
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>{error}</div>
        </div>
      )}

      {/* Active Managed Playlists */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Active Managed Playlists ({managed.length})
          </h2>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-[#131822] p-8 text-center text-sm text-slate-500">
            Loading playlists...
          </div>
        ) : managed.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-[#131822]/50 p-8 text-center text-sm text-slate-400">
            No managed playlists yet. Pick any category below to create your first live-syncing
            playlist in 1 click!
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {managed.map((pl) => (
              <div
                key={pl.id}
                className={`rounded-2xl border bg-[#131822] p-5 transition ${
                  pl.enabled ? 'border-slate-800/90' : 'border-slate-800/50 opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-base font-semibold text-white">{pl.name}</h3>
                      <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-medium uppercase text-slate-300">
                        {pl.refreshCadence}
                      </span>
                      {pl.spotifyPlaylistIds.length > 1 && (
                        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                          +{pl.spotifyPlaylistIds.length - 1} overflow
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-400 truncate">{pl.description}</p>
                  </div>

                  {pl.spotifyUrl && (
                    <a
                      href={pl.spotifyUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Open in Spotify"
                      className="rounded-lg border border-slate-800 p-1.5 text-emerald-400 hover:bg-slate-800"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div>
                    <span className="font-semibold text-white">{pl.liveMatchCount}</span> matching
                    tracks
                    {pl.lastSyncedAt && (
                      <span className="ml-2 text-slate-500">
                        • synced {new Date(pl.lastSyncedAt + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>

                  {pl.rule.category !== 'latest' && pl.rule.category !== 'randomized' && (
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-300">
                      <input
                        type="checkbox"
                        checked={pl.unlikeSync}
                        onChange={() => handleToggleUnlike(pl)}
                        className="h-3.5 w-3.5 accent-emerald-500"
                      />
                      Unlike Sync
                    </label>
                  )}
                </div>

                {pl.lastError && (
                  <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-300">
                    {pl.lastError}
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSyncOne(pl.id)}
                      disabled={busyId === pl.id || !status?.spotifyConnected}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${busyId === pl.id ? 'animate-spin' : ''}`} />
                      Sync Now
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleEnabled(pl)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                    >
                      {pl.enabled ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {pl.enabled ? 'Pause' : 'Resume'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(pl.id)}
                    title="Remove from Spotilike (keeps Spotify playlist)"
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Preset Category Browser */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Create New Automated Playlist
          </h2>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter presets..."
              className="w-56 rounded-xl border border-slate-800 bg-[#131822] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-2">
          {CATEGORY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'border border-slate-800 bg-[#131822] text-slate-300 hover:border-slate-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Preset Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPresets.map((preset) => (
            <div
              key={preset.key}
              className="flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-[#131822] p-4 transition hover:border-slate-700"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">{preset.name}</h3>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      preset.matchCount > 0
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    {preset.matchCount} songs
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{preset.description}</p>
              </div>

              <div className="mt-4 flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-slate-500">
                  {preset.cadence} sync
                </span>
                <button
                  type="button"
                  disabled={busyId === preset.key}
                  onClick={() => handleCreatePreset(preset)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {busyId === preset.key ? 'Creating...' : 'Create'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
