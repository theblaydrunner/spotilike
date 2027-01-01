import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ExternalLink,
  Folder,
  Heart,
  HeartOff,
  ListMusic,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  api,
  formatDuration,
  type ManagedPlaylist,
  type PlaylistInspectorTrack,
} from '../lib/api';
import { TagLegend } from './TagLegend';

interface PlaylistInspectorProps {
  playlists: ManagedPlaylist[];
  initialPlaylistId?: string | null;
  onLibraryChanged?: () => Promise<void>;
  onOpenInject?: (pl: ManagedPlaylist) => void;
}

type StatusFilter = 'all' | 'new' | 'liked';
type SortMode = 'position' | 'new_first' | 'title' | 'artist' | 'year_desc';

export function PlaylistInspector({
  playlists,
  initialPlaylistId,
  onLibraryChanged,
  onOpenInject,
}: PlaylistInspectorProps) {
  const [selectedId, setSelectedId] = useState<string>(
    initialPlaylistId || playlists[0]?.id || ''
  );
  const [tracks, setTracks] = useState<PlaylistInspectorTrack[]>([]);
  const [counts, setCounts] = useState({ total: 0, newCount: 0, likedCount: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortMode>('position');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  // Audio 30s preview player
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (initialPlaylistId) setSelectedId(initialPlaylistId);
    else if (!selectedId && playlists.length > 0) setSelectedId(playlists[0].id);
  }, [initialPlaylistId, playlists, selectedId]);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingId(null);
  }, []);

  useEffect(() => stopAudio, [stopAudio]);

  const loadPlaylistTracks = useCallback(
    async (id: string) => {
      if (!id) return;
      stopAudio();
      setLoading(true);
      setError(null);
      setNotice(null);
      setCheckedIds(new Set());
      try {
        const res = await api.getManagedPlaylistTracks(id);
        setTracks(res.tracks);
        setCounts({
          total: res.totalCount,
          newCount: res.newCount,
          likedCount: res.likedCount,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load playlist tracks');
        setTracks([]);
      } finally {
        setLoading(false);
      }
    },
    [stopAudio]
  );

  useEffect(() => {
    if (selectedId) void loadPlaylistTracks(selectedId);
  }, [selectedId, loadPlaylistTracks]);

  const activePlaylist = playlists.find((p) => p.id === selectedId) || null;

  const visibleTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = tracks.filter((t) => {
      if (statusFilter === 'new' && t.inMasterList) return false;
      if (statusFilter === 'liked' && !t.inMasterList) return false;
      if (q) {
        return (
          t.name.toLowerCase().includes(q) ||
          t.primaryArtist.toLowerCase().includes(q) ||
          t.albumName.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const copy = [...filtered];
    if (sort === 'new_first') {
      copy.sort((a, b) => Number(a.inMasterList) - Number(b.inMasterList) || a.position - b.position);
    } else if (sort === 'title') {
      copy.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === 'artist') {
      copy.sort((a, b) => a.primaryArtist.localeCompare(b.primaryArtist) || a.name.localeCompare(b.name));
    } else if (sort === 'year_desc') {
      copy.sort((a, b) => (b.releaseYear || 0) - (a.releaseYear || 0));
    } else {
      copy.sort((a, b) => a.position - b.position);
    }
    return copy;
  }, [tracks, statusFilter, search, sort]);

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    const allSelected =
      visibleTracks.length > 0 && visibleTracks.every((t) => checkedIds.has(t.id));
    if (allSelected) {
      setCheckedIds(new Set());
    } else {
      setCheckedIds(new Set(visibleTracks.map((t) => t.id)));
    }
  };

  const selectAllNew = () => {
    setCheckedIds(new Set(tracks.filter((t) => !t.inMasterList).map((t) => t.id)));
  };

  const togglePreview = async (track: PlaylistInspectorTrack) => {
    if (playingId === track.id) {
      stopAudio();
      return;
    }
    stopAudio();
    try {
      const res = await api.getTriagePreview(track.primaryArtist, track.name);
      if (!res.previewUrl) return;
      const audio = new Audio(res.previewUrl);
      audio.volume = 0.7;
      audio.onended = () => setPlayingId(null);
      audioRef.current = audio;
      await audio.play();
      setPlayingId(track.id);
    } catch {
      setPlayingId(null);
    }
  };

  const handleMasterListAction = async (action: 'like' | 'unlike') => {
    if (!selectedId || checkedIds.size === 0) return;
    const chosenTracks = tracks.filter((t) => checkedIds.has(t.id));
    const targetIds =
      action === 'like'
        ? chosenTracks.filter((t) => !t.inMasterList).map((t) => t.id)
        : chosenTracks.filter((t) => t.inMasterList).map((t) => t.localTrackId || t.id);

    if (targetIds.length === 0) {
      setNotice(
        action === 'like'
          ? 'All selected tracks are already in your Liked Songs Master List.'
          : 'None of the selected tracks are in your Liked Songs Master List.'
      );
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.updateMasterListFromPlaylist(selectedId, action, targetIds);
      setNotice(res.message);
      // Optimistically update row badges immediately
      const idSet = new Set(targetIds);
      setTracks((prev) =>
        prev.map((t) => {
          const hit = idSet.has(t.id) || (t.localTrackId && idSet.has(t.localTrackId));
          if (!hit) return t;
          return { ...t, inMasterList: action === 'like' };
        })
      );
      setCounts((c) =>
        action === 'like'
          ? { ...c, newCount: Math.max(0, c.newCount - targetIds.length), likedCount: c.likedCount + targetIds.length }
          : { ...c, newCount: c.newCount + targetIds.length, likedCount: Math.max(0, c.likedCount - targetIds.length) }
      );
      setCheckedIds(new Set());
      if (onLibraryChanged) await onLibraryChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Master list update failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFromPlaylist = async () => {
    if (!selectedId || checkedIds.size === 0) return;
    const uris = tracks.filter((t) => checkedIds.has(t.id)).map((t) => t.uri);
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.removeTracksFromManagedPlaylist(selectedId, uris);
      setNotice(`Removed ${res.removedCount} track${res.removedCount === 1 ? '' : 's'} from this Spotify playlist.`);
      setTracks((prev) => prev.filter((t) => !checkedIds.has(t.id)));
      setCheckedIds(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove tracks from playlist');
    } finally {
      setBusy(false);
    }
  };

  if (playlists.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-800 bg-[#131822]/60 p-12 text-center text-sm text-slate-400">
        Create your first managed playlist in the Hub to inspect its tracks here.
      </div>
    );
  }

  const allVisibleChecked =
    visibleTracks.length > 0 && visibleTracks.every((t) => checkedIds.has(t.id));

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left Sidebar: Your Created Playlists */}
      <aside className="rounded-2xl border border-slate-800 bg-[#131822] p-3 lg:col-span-3 space-y-2 h-fit lg:sticky lg:top-6">
        <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Your Playlists ({playlists.length})
        </div>
        <div className="space-y-1 max-h-[65vh] overflow-y-auto pr-1">
          {playlists.map((pl) => {
            const active = pl.id === selectedId;
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => setSelectedId(pl.id)}
                className={`w-full rounded-xl px-3 py-2.5 text-left transition cursor-pointer ${
                  active
                    ? 'bg-emerald-500/15 border border-emerald-500/40 text-white'
                    : 'border border-transparent text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold">{pl.name}</span>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">
                    {pl.lastTrackCount || pl.liveMatchCount}
                  </span>
                </div>
                {pl.folder && (
                  <div className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-sky-300/80">
                    <Folder className="h-2.5 w-2.5" />
                    {pl.folder}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Main Pane: Spotify-Style Track Table */}
      <div className="rounded-2xl border border-slate-800 bg-[#131822] overflow-hidden lg:col-span-9 flex flex-col">
        {/* Playlist Header */}
        {activePlaylist && (
          <div className="border-b border-slate-800 bg-gradient-to-r from-emerald-500/10 via-[#131822] to-[#131822] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ListMusic className="h-5 w-5 text-emerald-400" />
                  <h2 className="text-xl font-bold text-white">{activePlaylist.name}</h2>
                  {activePlaylist.spotifyUrl && (
                    <a
                      href={activePlaylist.spotifyUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Open in Spotify"
                      className="text-slate-400 hover:text-emerald-400"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
                {activePlaylist.description && (
                  <p className="mt-1 text-xs text-slate-400">{activePlaylist.description}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <TagLegend />
                {onOpenInject && (
                  <button
                    type="button"
                    onClick={() => onOpenInject(activePlaylist)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Inject New Songs
                  </button>
                )}
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void loadPlaylistTracks(activePlaylist.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh from Spotify
                </button>
              </div>
            </div>

            {/* Playlist Sonic DNA Strip */}
            {tracks.length > 0 && (() => {
              const vibeCounts = new Map<string, number>();
              const genreCounts = new Map<string, number>();
              for (const tr of tracks) {
                for (const v of tr.vibes) vibeCounts.set(v, (vibeCounts.get(v) || 0) + 1);
                for (const g of tr.genres) genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
              }
              const topVibes = Array.from(vibeCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
              const topGenres = Array.from(genreCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
              if (topVibes.length === 0 && topGenres.length === 0) return null;
              return (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
                    Playlist DNA:
                  </span>
                  {topGenres.map((g) => (
                    <span key={g} className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                      {g}
                    </span>
                  ))}
                  {topVibes.map((v) => (
                    <span key={v} className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-sky-300">
                      {v}
                    </span>
                  ))}
                </div>
              );
            })()}

            {/* Filter Pills + Search + Sort */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    statusFilter === 'all'
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'border border-slate-800 bg-[#0B0E14] text-slate-300'
                  }`}
                >
                  All ({counts.total})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('new')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    statusFilter === 'new'
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'border border-amber-500/30 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  New / Infused ({counts.newCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('liked')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    statusFilter === 'liked'
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'border border-slate-800 bg-[#0B0E14] text-slate-300'
                  }`}
                >
                  <Heart className="h-3 w-3 text-emerald-400" />
                  In Master List ({counts.likedCount})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter tracks..."
                    className="w-44 rounded-lg border border-slate-800 bg-[#0B0E14] py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortMode)}
                  className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="position">Playlist Order</option>
                  <option value="new_first">New / Infused First</option>
                  <option value="title">Title (A–Z)</option>
                  <option value="artist">Artist (A–Z)</option>
                  <option value="year_desc">Release Year (Newest)</option>
                </select>
              </div>
            </div>

            {/* Bulk Action Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#0B0E14]/90 px-3 py-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={selectAllVisible}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  {allVisibleChecked ? 'Deselect All' : `Select All (${visibleTracks.length})`}
                </button>
                {counts.newCount > 0 && (
                  <button
                    type="button"
                    onClick={selectAllNew}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                  >
                    Select All New ({counts.newCount})
                  </button>
                )}
                <span className="text-[11px] text-slate-400">
                  {checkedIds.size} selected
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy || checkedIds.size === 0}
                  onClick={() => void handleMasterListAction('like')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                >
                  <Heart className="h-3 w-3 fill-current" />
                  Add to Master List
                </button>
                <button
                  type="button"
                  disabled={busy || checkedIds.size === 0}
                  onClick={() => void handleMasterListAction('unlike')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 cursor-pointer"
                >
                  <HeartOff className="h-3 w-3" />
                  Remove from Master List
                </button>
                <button
                  type="button"
                  disabled={busy || checkedIds.size === 0}
                  onClick={() => void handleRemoveFromPlaylist()}
                  title="Remove selected tracks from this Spotify playlist only"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove from Playlist
                </button>
              </div>
            </div>

            {notice && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                {notice}
              </div>
            )}
            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </div>
            )}
          </div>
        )}

        {/* Track Rows */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-[#0F141E] text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-10 px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    checked={allVisibleChecked}
                    onChange={selectAllVisible}
                    className="h-3.5 w-3.5 accent-emerald-500 cursor-pointer"
                  />
                </th>
                <th className="w-10 px-2 py-2.5 text-center">#</th>
                <th className="px-3 py-2.5">Title &amp; Artist</th>
                <th className="hidden md:table-cell px-3 py-2.5">Album / Tags</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="hidden sm:table-cell px-3 py-2.5 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    Fetching live Spotify playlist tracks...
                  </td>
                </tr>
              ) : visibleTracks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                    No matching tracks in this view.
                  </td>
                </tr>
              ) : (
                visibleTracks.map((t) => {
                  const isChecked = checkedIds.has(t.id);
                  const isPlaying = playingId === t.id;
                  return (
                    <tr
                      key={`${t.id}-${t.position}`}
                      className={`transition hover:bg-slate-800/35 ${
                        isChecked ? 'bg-emerald-500/5' : ''
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleCheck(t.id)}
                          className="h-3.5 w-3.5 accent-emerald-500 cursor-pointer"
                        />
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => void togglePreview(t)}
                          title="Play / Pause 30s preview"
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition cursor-pointer ${
                            isPlaying
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-800/80 text-slate-400 hover:bg-emerald-500/20 hover:text-emerald-300'
                          }`}
                        >
                          {isPlaying ? (
                            <Pause className="h-3 w-3 fill-current" />
                          ) : (
                            <Play className="h-3 w-3 translate-x-0.5 fill-current" />
                          )}
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          {t.albumImageUrl ? (
                            <img
                              src={t.albumImageUrl}
                              alt={t.albumName}
                              className="h-9 w-9 shrink-0 rounded-md object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-800 text-slate-500">
                              <Music className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <a
                              href={t.externalUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="block truncate max-w-[240px] font-semibold text-white hover:text-emerald-300"
                            >
                              {t.name}
                            </a>
                            <div className="truncate max-w-[240px] text-[11px] text-slate-400">
                              <Link
                                to={`/discover?tab=explore&kind=artist&q=${encodeURIComponent(t.primaryArtist || t.artists[0] || '')}`}
                                title={`Explore ${t.primaryArtist} in Discover Similarity Web`}
                                className="hover:text-emerald-400 hover:underline"
                              >
                                {t.artists.join(', ')}
                              </Link>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="hidden md:table-cell px-3 py-2.5">
                        <div className="truncate max-w-[220px] text-slate-300">
                          <Link
                            to={`/discover?tab=explore&kind=album&q=${encodeURIComponent(t.albumName)}&artist=${encodeURIComponent(t.primaryArtist || '')}`}
                            title={`Explore album "${t.albumName}" in Discover Similarity Web`}
                            className="hover:text-violet-300 hover:underline"
                          >
                            {t.albumName}
                          </Link>
                          {t.releaseYear ? ` (${t.releaseYear})` : ''}
                        </div>
                        {(t.genres.length > 0 || t.vibes.length > 0) && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {t.genres.slice(0, 1).map((g) => (
                              <span
                                key={g}
                                className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-300"
                              >
                                {g}
                              </span>
                            ))}
                            {t.vibes.slice(0, 2).map((v) => (
                              <span
                                key={v}
                                className="rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] text-sky-300"
                              >
                                {v}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {t.inMasterList ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                            <Heart className="h-2.5 w-2.5 fill-current" />
                            Master List
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            <Sparkles className="h-2.5 w-2.5" />
                            New / Infused
                          </span>
                        )}
                      </td>
                      <td className="hidden sm:table-cell px-3 py-2.5 text-right font-mono text-[11px] text-slate-400">
                        {formatDuration(t.durationMs)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
