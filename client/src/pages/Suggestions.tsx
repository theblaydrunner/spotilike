import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Compass,
  ExternalLink,
  Heart,
  Music,
  Pause,
  Play,
  Plus,
  Send,
  Sparkles,
  UserX,
  Wand2,
} from 'lucide-react';
import {
  api,
  type AiPlaylistConcept,
  type AppStatus,
  type ManagedPlaylist,
  type StagedSuggestion,
} from '../lib/api';

interface SuggestionsProps {
  status: AppStatus | null;
  refreshStatus: () => Promise<void>;
}

export function Suggestions({ status, refreshStatus }: SuggestionsProps) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'tracks' | 'ai-concepts'>('tracks');

  // Target & tuning state
  const [managedPlaylists, setManagedPlaylists] = useState<ManagedPlaylist[]>([]);
  const [targetPlaylistId, setTargetPlaylistId] = useState('__draft__');
  const [newPlaylistName, setNewPlaylistName] = useState('Spotilike Discoveries');
  const [seedArtist, setSeedArtist] = useState('');
  const [seedGenre, setSeedGenre] = useState('');

  const [useDeezer, setUseDeezer] = useState(true);
  const [useListenBrainz, setUseListenBrainz] = useState(true);
  const [useLastfm, setUseLastfm] = useState(false);
  const [useAi, setUseAi] = useState(false);

  const [count, setCount] = useState(50);
  const [similarity, setSimilarity] = useState(50);
  const [minPopularity, setMinPopularity] = useState(55);
  const [preferCanonicalAlbum, setPreferCanonicalAlbum] = useState(true);

  // Staged suggestions, triage & pagination
  const [items, setItems] = useState<StagedSuggestion[]>([]);
  const [generating, setGenerating] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [liking, setLiking] = useState(false);
  const [artistFilter, setArtistFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'score' | 'popularity' | 'artist'>('score');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const [error, setError] = useState<string | null>(null);
  const [likeNotice, setLikeNotice] = useState<string | null>(null);
  const [pushResult, setPushResult] = useState<{
    pushedCount: number;
    spotifyUrl: string;
    unresolvedCount: number;
  } | null>(null);

  // Inline 30s audio preview player
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  // AI Playlist Concepts state
  const [concepts, setConcepts] = useState<AiPlaylistConcept[]>([]);
  const [loadingConcepts, setLoadingConcepts] = useState(false);
  const [creatingConcept, setCreatingConcept] = useState<string | null>(null);

  useEffect(() => {
    api.getPlaylists().then((res) => setManagedPlaylists(res.managed)).catch(() => {});
  }, []);

  useEffect(() => {
    if (status?.enrichmentSummary.hasLastfmKey) setUseLastfm(true);
    if (status?.enrichmentSummary.aiProvider && status.enrichmentSummary.aiProvider !== 'none') {
      setUseAi(true);
    }
  }, [status?.enrichmentSummary.hasLastfmKey, status?.enrichmentSummary.aiProvider]);

  useEffect(() => {
    api
      .getStagedSuggestions(targetPlaylistId)
      .then((res) => setItems(res.items))
      .catch(() => {});
  }, [targetPlaylistId]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const togglePreview = (item: StagedSuggestion) => {
    if (!item.previewUrl) return;
    if (playingId === item.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(item.previewUrl);
    audio.onended = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
    audioRef.current = audio;
    setPlayingId(item.id);
  };

  const handleGenerate = async () => {
    setError(null);
    setPushResult(null);
    setLikeNotice(null);
    setGenerating(true);
    try {
      const res = await api.generateSuggestions({
        targetPlaylistId,
        seedArtist: seedArtist.trim() || undefined,
        seedGenre: seedGenre || undefined,
        sources: {
          deezer: useDeezer,
          listenbrainz: useListenBrainz,
          lastfm: useLastfm,
          ai: useAi,
        },
        count,
        similarity,
        minPopularity,
      });
      setItems(res.items);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate suggestions');
    } finally {
      setGenerating(false);
    }
  };

  const handleLikeSelected = async (singleIds?: string[]) => {
    setError(null);
    setLikeNotice(null);
    setLiking(true);
    try {
      const res = await api.likeSuggestionsOnSpotify({
        targetPlaylistId,
        ids: singleIds,
        preferCanonicalAlbum,
      });
      setLikeNotice(
        `Added ${res.likedCount} track${res.likedCount === 1 ? '' : 's'} directly to your Spotify Liked Songs!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add to Liked Songs');
    } finally {
      setLiking(false);
    }
  };

  const handleToggleCheck = async (item: StagedSuggestion) => {
    const next = !item.checked;
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, checked: next } : x)));
    await api.toggleStagedSuggestion(item.id, next);
  };

  const handleDismissTrack = async (item: StagedSuggestion) => {
    setItems((prev) => prev.filter((x) => x.id !== item.id));
    await api.dismissSuggestion({
      kind: 'track',
      id: item.id,
      targetPlaylistId,
      label: `${item.artist} — ${item.title}`,
      canonicalFp: item.canonicalFp,
    });
  };

  const handleMuteArtist = async (artist: string) => {
    setItems((prev) => prev.filter((x) => x.artist.toLowerCase() !== artist.toLowerCase()));
    await api.dismissSuggestion({
      kind: 'artist',
      targetPlaylistId,
      label: artist,
    });
  };

  const distinctArtists = useMemo(() => {
    return Array.from(new Set(items.map((i) => i.artist))).sort();
  }, [items]);

  const visibleItems = useMemo(() => {
    let list = items.filter((item) => {
      if (artistFilter && item.artist !== artistFilter) return false;
      if (sourceFilter === 'consensus' && item.sources.length < 2) return false;
      if (sourceFilter === 'deezer' && !item.sources.includes('deezer')) return false;
      if (sourceFilter === 'listenbrainz' && !item.sources.includes('listenbrainz')) return false;
      if (sourceFilter === 'lastfm' && !item.sources.includes('lastfm')) return false;
      if (sourceFilter === 'ai' && !item.sources.some((s) => s.startsWith('ai:'))) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === 'popularity') return b.popularity - a.popularity;
      if (sortBy === 'artist') return a.artist.localeCompare(b.artist);
      return b.score - a.score;
    });

    return list;
  }, [items, artistFilter, sourceFilter, sortBy]);

  const checkedCount = useMemo(() => items.filter((i) => i.checked).length, [items]);
  const totalPages = Math.max(1, Math.ceil(visibleItems.length / pageSize));
  const pagedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return visibleItems.slice(start, start + pageSize);
  }, [visibleItems, page, pageSize]);

  const handleBulkCheck = async (targetItems: StagedSuggestion[], checked: boolean) => {
    const ids = targetItems.map((i) => i.id);
    const idSet = new Set(ids);
    setItems((prev) => prev.map((x) => (idSet.has(x.id) ? { ...x, checked } : x)));
    await api.bulkCheckStaged(targetPlaylistId, ids, checked);
  };

  const handlePush = async () => {
    setError(null);
    setPushResult(null);
    setPushing(true);
    try {
      const res = await api.pushSuggestionsToSpotify({
        targetPlaylistId,
        newPlaylistName: targetPlaylistId === '__draft__' ? newPlaylistName : undefined,
        preferCanonicalAlbum,
      });
      setPushResult({
        pushedCount: res.pushedCount,
        spotifyUrl: res.spotifyUrl,
        unresolvedCount: res.unresolved.length,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Push to Spotify failed');
    } finally {
      setPushing(false);
    }
  };

  const handleGenerateAiConcepts = async () => {
    setError(null);
    setLoadingConcepts(true);
    try {
      const res = await api.generateAiConcepts(6);
      setConcepts(res.concepts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI playlist ideas');
    } finally {
      setLoadingConcepts(false);
    }
  };

  const handleCreateConcept = async (concept: AiPlaylistConcept) => {
    setCreatingConcept(concept.name);
    setError(null);
    try {
      await api.createPlaylist({
        name: concept.name,
        description: concept.description,
        rule: { category: 'combination', groups: concept.groups },
        filters: { dedupAlternateVersions: true, sortMode: 'interleave_artists' },
        refreshCadence: 'live',
        syncNow: Boolean(status?.spotifyConnected),
      });
      await refreshStatus();
      navigate('/playlists');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create playlist');
    } finally {
      setCreatingConcept(null);
    }
  };

  const hasAi = Boolean(
    status?.enrichmentSummary.aiProvider && status.enrichmentSummary.aiProvider !== 'none'
  );
  const hasLastfm = Boolean(status?.enrichmentSummary.hasLastfmKey);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Discover &amp; Suggestions Engine
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Stage unowned tracks from Deezer, Last.fm &amp; AI with 30s previews, strict fuzzy
            dedup, and Canonical Studio Album resolution.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-[#131822] p-1">
          <button
            type="button"
            onClick={() => setTab('tracks')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              tab === 'tracks' ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-300'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            Track Suggestions
          </button>
          <button
            type="button"
            onClick={() => setTab('ai-concepts')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              tab === 'ai-concepts'
                ? 'bg-amber-400 text-slate-950 font-semibold'
                : 'text-slate-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Suggested Playlists
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>{error}</div>
        </div>
      )}

      {likeNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <Heart className="h-4 w-4 fill-emerald-400 text-emerald-400" />
          <span>{likeNotice}</span>
        </div>
      )}

      {pushResult && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>
              Pushed <strong>{pushResult.pushedCount}</strong> tracks to Spotify!
              {pushResult.unresolvedCount > 0
                ? ` (${pushResult.unresolvedCount} could not be matched)`
                : ''}
            </span>
          </div>
          <a
            href={pushResult.spotifyUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Open Playlist in Spotify <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {/* TAB 1: MULTI-SOURCE TRACK SUGGESTIONS SANDBOX */}
      {tab === 'tracks' && (
        <div className="space-y-6">
          {/* Controls Panel */}
          <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-5">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Target Playlist (Temporary Staging)
                </label>
                <select
                  value={targetPlaylistId}
                  onChange={(e) => setTargetPlaylistId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white focus:border-emerald-500/60 focus:outline-none"
                >
                  <option value="__draft__">New Draft Discovery Playlist</option>
                  {managedPlaylists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      Existing: {pl.name} ({pl.liveMatchCount} tracks)
                    </option>
                  ))}
                </select>
              </div>

              {targetPlaylistId === '__draft__' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    New Playlist Name (on Push)
                  </label>
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-end text-xs text-slate-400 pb-2">
                  Staged tracks stay temporary until you check &amp; push them to this playlist.
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Optional Core Genre Focus
                </label>
                <select
                  value={seedGenre}
                  onChange={(e) => setSeedGenre(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white focus:border-emerald-500/60 focus:outline-none"
                >
                  <option value="">All Genres (Use Target Playlist)</option>
                  {[
                    'Rock',
                    'Metal',
                    'Hip Hop',
                    'Rap',
                    'Pop',
                    'RnB',
                    'Indie',
                    'Electronic',
                    'House',
                    'Jazz',
                    'Soul',
                    'Funk',
                    'Punk',
                    'Grunge',
                    'Reggae',
                    'Country',
                    'Folk',
                    'Classical',
                  ].map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Optional Seed Artist Focus
                </label>
                <input
                  type="text"
                  value={seedArtist}
                  onChange={(e) => setSeedArtist(e.target.value)}
                  placeholder="e.g. Daft Punk, Radiohead, Fleetwood Mac..."
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
                />
              </div>
            </div>

            {/* Source Toggles */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-slate-400">Sources:</span>
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-1.5 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useDeezer}
                  onChange={(e) => setUseDeezer(e.target.checked)}
                  className="accent-emerald-500"
                />
                Deezer Similarity (Free + 30s Previews)
              </label>
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-1.5 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useListenBrainz}
                  onChange={(e) => setUseListenBrainz(e.target.checked)}
                  className="accent-emerald-500"
                />
                ListenBrainz Similar (Free, No Key)
              </label>
              <label
                className={`inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-1.5 text-xs ${
                  hasLastfm ? 'text-slate-200 cursor-pointer' : 'text-slate-500 opacity-60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={useLastfm && hasLastfm}
                  disabled={!hasLastfm}
                  onChange={(e) => setUseLastfm(e.target.checked)}
                  className="accent-emerald-500"
                />
                Last.fm Similar {!hasLastfm ? '(Add key in Settings)' : ''}
              </label>
              <label
                className={`inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-1.5 text-xs ${
                  hasAi ? 'text-amber-200 cursor-pointer' : 'text-slate-500 opacity-60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={useAi && hasAi}
                  disabled={!hasAi}
                  onChange={(e) => setUseAi(e.target.checked)}
                  className="accent-amber-400"
                />
                AI Curator {!hasAi ? '(Configure AI in Settings)' : ''}
              </label>
            </div>

            {/* 3 Tuning Sliders */}
            <div className="grid gap-5 md:grid-cols-3">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">Suggestion Count</span>
                  <span className="font-mono font-semibold text-emerald-300">{count} tracks</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="mt-2 w-full accent-emerald-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">Similarity Depth</span>
                  <span className="font-mono text-sky-300">
                    {similarity < 35 ? 'Core Match' : similarity < 70 ? 'Balanced' : 'Adventurous'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={similarity}
                  onChange={(e) => setSimilarity(Number(e.target.value))}
                  className="mt-2 w-full accent-sky-400"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">Mainstream Floor</span>
                  <span className="font-mono text-amber-300">
                    {minPopularity >= 65
                      ? 'Known Hits Only'
                      : minPopularity >= 35
                      ? 'Popular + Gems'
                      : 'Deep Cuts OK'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={90}
                  step={5}
                  value={minPopularity}
                  onChange={(e) => setMinPopularity(Number(e.target.value))}
                  className="mt-2 w-full accent-amber-400"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerate}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                <Wand2 className="h-4 w-4" />
                {generating ? 'Discovering Tracks...' : 'Generate Staged Suggestions'}
              </button>
            </div>
          </div>

          {/* Triage & Push Bar */}
          {items.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#131822] px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={artistFilter}
                    onChange={(e) => setArtistFilter(e.target.value)}
                    className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="">All Artists ({distinctArtists.length})</option>
                    {distinctArtists.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>

                  <select
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                    className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="all">All Sources</option>
                    <option value="consensus">Consensus (2+ Sources)</option>
                    <option value="deezer">Deezer</option>
                    <option value="listenbrainz">ListenBrainz</option>
                    <option value="lastfm">Last.fm</option>
                    <option value="ai">AI Curator</option>
                  </select>

                  <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B0E14] p-0.5 text-xs">
                    {(
                      [
                        ['score', 'Best Match'],
                        ['popularity', 'Popular'],
                        ['artist', 'Artist A–Z'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setSortBy(key);
                          setPage(1);
                        }}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          sortBy === key
                            ? 'bg-emerald-500 text-slate-950 font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value={25}>25 / page</option>
                    <option value={50}>50 / page</option>
                    <option value={100}>100 / page</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => handleBulkCheck(visibleItems.slice(0, 15), true)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    Select Top 15
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkCheck(visibleItems, true)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    Select All Visible
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkCheck(items, false)}
                    className="rounded-lg border border-slate-800 px-2.5 py-1.5 text-xs text-slate-400 hover:bg-slate-800 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label
                    title="Ranks original studio albums above Deluxe, Remaster, Compilation, or Live offshoots"
                    className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={preferCanonicalAlbum}
                      onChange={(e) => setPreferCanonicalAlbum(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    Original Studio Album Priority
                  </label>

                  <button
                    type="button"
                    disabled={checkedCount === 0 || liking || !status?.spotifyConnected}
                    onClick={() => handleLikeSelected()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40 cursor-pointer"
                  >
                    <Heart className="h-3.5 w-3.5" />
                    {liking ? 'Liking...' : `Like Selected (${checkedCount})`}
                  </button>

                  <button
                    type="button"
                    disabled={checkedCount === 0 || pushing || !status?.spotifyConnected}
                    onClick={handlePush}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {pushing ? 'Resolving & Pushing...' : `Push to Playlist (${checkedCount})`}
                  </button>
                </div>
              </div>

              {/* Color-Coded Staging List */}
              <div className="space-y-2">
                {pagedItems.map((item) => {
                  const isConsensus = item.sources.length >= 2;
                  const isPlaying = playingId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition ${
                        item.checked
                          ? 'border-emerald-500/40 bg-emerald-500/5'
                          : 'border-amber-500/20 bg-[#131822]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={() => handleToggleCheck(item)}
                          className="h-4 w-4 shrink-0 accent-emerald-500 cursor-pointer"
                        />

                        {item.previewUrl ? (
                          <button
                            type="button"
                            onClick={() => togglePreview(item)}
                            title="Play 30s Deezer preview"
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                              isPlaying
                                ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                                : 'border-slate-700 bg-slate-800 text-emerald-300 hover:bg-slate-700'
                            }`}
                          >
                            {isPlaying ? (
                              <Pause className="h-4 w-4 fill-current" />
                            ) : (
                              <Play className="h-4 w-4 fill-current" />
                            )}
                          </button>
                        ) : item.coverUrl ? (
                          <img
                            src={item.coverUrl}
                            alt={item.album}
                            className="h-9 w-9 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
                            <Music className="h-4 w-4" />
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-medium text-white">
                              {item.title}
                            </span>
                            <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                              Suggested
                            </span>
                            {isConsensus && (
                              <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                Consensus
                              </span>
                            )}
                          </div>
                          <div className="truncate text-xs text-slate-400">
                            {item.artist}
                            {item.album ? ` • ${item.album}` : ''}
                            {item.reason ? ` — ${item.reason}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400">
                          {item.sources.map((s) => (
                            <span
                              key={s}
                              className="rounded border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 uppercase text-[10px]"
                            >
                              {s}
                            </span>
                          ))}
                          <span
                            title="Track popularity score (0–100)"
                            className="font-mono text-slate-500"
                          >
                            Popularity {item.popularity}
                          </span>
                        </div>

                        <button
                          type="button"
                          title="Add directly to Spotify Liked Songs"
                          disabled={liking || !status?.spotifyConnected}
                          onClick={() => handleLikeSelected([item.id])}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-500/10 hover:text-emerald-400 disabled:opacity-40 cursor-pointer"
                        >
                          <Heart className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Dismiss track (never suggest again)"
                          onClick={() => handleDismissTrack(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title={`Mute ${item.artist} (never suggest this artist)`}
                          onClick={() => handleMuteArtist(item.artist)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                        >
                          <UserX className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#131822] px-4 py-2.5 text-xs text-slate-400">
                  <span>
                    Page {page} of {totalPages} ({visibleItems.length} suggestions)
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-slate-800 px-3 py-1 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="rounded-lg border border-slate-800 px-3 py-1 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AI SUGGESTED PLAYLIST CONCEPTS */}
      {tab === 'ai-concepts' && (
        <div className="space-y-6">
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-amber-500/20 bg-[#131822] p-6 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                <Sparkles className="h-4 w-4 text-amber-400" />
                AI-Curated Playlist Concepts from Your Library
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Your connected AI analyzes your Liked Songs and pitches unique playlist themes,
                custom names, and ready-to-sync Spotilike rules.
              </p>
            </div>

            <button
              type="button"
              disabled={loadingConcepts || !hasAi}
              onClick={handleGenerateAiConcepts}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              {loadingConcepts
                ? 'Brainstorming Ideas...'
                : hasAi
                ? 'Generate AI Playlist Ideas'
                : 'Configure AI in Settings First'}
            </button>
          </div>

          {concepts.length > 0 && (
            <div className="grid gap-4 md:grid-cols-2">
              {concepts.map((c) => (
                <div
                  key={c.name}
                  className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#131822] p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          {c.vibe}
                        </span>
                        <h3 className="mt-2 text-base font-semibold text-white">{c.name}</h3>
                      </div>
                      <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                        {c.localMatchCount} liked matches
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">{c.description}</p>

                    {c.sampleNewTracks && c.sampleNewTracks.length > 0 && (
                      <div className="mt-3 rounded-xl border border-slate-800/80 bg-[#0B0E14] p-3">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                          Bonus Unowned Track Ideas
                        </div>
                        <ul className="mt-1.5 space-y-1 text-xs text-slate-300">
                          {c.sampleNewTracks.slice(0, 3).map((st, idx) => (
                            <li key={idx} className="truncate">
                              • {st.title} <span className="text-slate-500">— {st.artist}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex justify-end border-t border-slate-800/80 pt-3">
                    <button
                      type="button"
                      disabled={creatingConcept === c.name}
                      onClick={() => handleCreateConcept(c)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {creatingConcept === c.name ? 'Creating...' : 'Create Live Playlist'}
                    </button>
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
