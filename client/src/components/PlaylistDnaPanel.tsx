import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Dna,
  ExternalLink,
  Heart,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { api, type AppStatus, type DnaNewDiscovery, type PlaylistDnaReport } from '../lib/api';

const QUICK_THEMES = [
  'Beach Sunset',
  '2AM Night Drive',
  'Morning Coffee',
  'Getting Ready',
  'Rainy Café',
  'Heavy Gym PR',
  'Dark Academia',
  'Rooftop Sunset',
  'Road Trip',
  'Afterparty',
];

interface PlaylistDnaPanelProps {
  status: AppStatus | null;
  initialQuery?: string;
  onLiveRuleCreated?: () => Promise<void>;
}

export function PlaylistDnaPanel({
  status,
  initialQuery = '',
  onLiveRuleCreated,
}: PlaylistDnaPanelProps) {
  const [query, setQuery] = useState(initialQuery);
  const [depth, setDepth] = useState<'quick' | 'deep'>('quick');
  const [hideUnofficialCovers, setHideUnofficialCovers] = useState(true);
  const [sources, setSources] = useState({ deezer: true, listenbrainz: true, spotify: true });
  const [rotationOffset, setRotationOffset] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [report, setReport] = useState<PlaylistDnaReport | null>(null);
  const [subTab, setSubTab] = useState<'matches' | 'discoveries' | 'playlists'>('matches');

  // 3-mode playlist builder state
  const [createMode, setCreateMode] = useState<'likes_only' | 'hybrid' | 'all_new'>('hybrid');
  const [playlistName, setPlaylistName] = useState('');
  const [trackLimit, setTrackLimit] = useState(40);
  const [liveInjectCount, setLiveInjectCount] = useState(0);
  const [liveStage1, setLiveStage1] = useState<'free' | 'ai' | 'both'>('free');
  const [liveStage2, setLiveStage2] = useState<'free' | 'ai_deep'>('free');
  const [creating, setCreating] = useState(false);
  const [staging, setStaging] = useState(false);
  const [savingRule, setSavingRule] = useState(false);
  const hasAi = Boolean(
    status?.enrichmentSummary.aiProvider && status.enrichmentSummary.aiProvider !== 'none'
  );
  const [likingKey, setLikingKey] = useState<string | null>(null);
  const [likedKeys, setLikedKeys] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<{ text: string; url?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Inline 30s audio preview player
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingFp, setPlayingFp] = useState<string | null>(null);

  const runScan = async (q: string, nextOffset = 0) => {
    const clean = q.trim();
    if (!clean) return;
    setError(null);
    setNotice(null);
    setScanning(true);
    try {
      const res = await api.scanPlaylistDna({
        query: clean,
        sources,
        depth,
        rotationOffset: nextOffset,
        hideUnofficialCovers,
      });
      setReport(res.report);
      setRotationOffset(nextOffset);
      setPlaylistName(clean);
      if (res.report.libraryMatches.length === 0 && res.report.newDiscoveries.length > 0) {
        setSubTab('discoveries');
        setCreateMode('all_new');
      } else {
        setSubTab('matches');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Playlist DNA scan failed');
    } finally {
      setScanning(false);
    }
  };

  useEffect(() => {
    if (initialQuery && initialQuery !== query) {
      setQuery(initialQuery);
      void runScan(initialQuery, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const togglePreview = (item: DnaNewDiscovery) => {
    if (!item.previewUrl) return;
    if (playingFp === item.fingerprint) {
      audioRef.current?.pause();
      setPlayingFp(null);
      return;
    }
    if (!audioRef.current) audioRef.current = new Audio();
    audioRef.current.src = item.previewUrl;
    audioRef.current.onended = () => setPlayingFp(null);
    void audioRef.current.play().catch(() => setPlayingFp(null));
    setPlayingFp(item.fingerprint);
  };

  const handleCreatePlaylist = async () => {
    if (!report) return;
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const res = await api.createPlaylistFromDna({
        name: playlistName.trim() || report.query,
        query: report.query,
        mode: createMode,
        limit: trackLimit,
        libraryUris: report.libraryMatches.map((m) => m.uri),
        newTracks: report.newDiscoveries.map((d) => ({
          title: d.title,
          artist: d.artist,
          spotifyUri: d.spotifyUri,
        })),
      });
      setNotice({
        text: `Created "${playlistName.trim() || report.query}" on Spotify with ${res.trackCount} tracks (${createMode.replace('_', ' ')})!`,
        url: res.spotifyUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create playlist');
    } finally {
      setCreating(false);
    }
  };

  const handleSendToDiscover = async () => {
    if (!report || report.newDiscoveries.length === 0) return;
    setError(null);
    setStaging(true);
    try {
      const res = await api.stageDnaToDiscover(report.newDiscoveries.slice(0, 50));
      setNotice({
        text: `Sent ${res.stagedCount} crowd-favorite discoveries to the Discover staging sandbox!`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stage to Discover');
    } finally {
      setStaging(false);
    }
  };

  const handleSaveLiveDnaRule = async () => {
    if (!report || report.dnaSummary.suggestedRuleGroups.length === 0) return;
    setError(null);
    setSavingRule(true);
    try {
      const created = await api.createPlaylist({
        name: `${playlistName.trim() || report.query} (Live DNA)`,
        description: `Live rule learned from ${report.scannedPlaylists.length} public playlists for "${report.query}".`,
        folder: 'Playlist DNA',
        rule: { category: 'combination', groups: report.dnaSummary.suggestedRuleGroups },
        filters: {
          dedupAlternateVersions: true,
          sortMode: 'best_fit',
          curationStrategy: 'hybrid',
          dnaConsensusMode: 'amalgamate',
          dnaConsensusQuery: report.query,
          dnaConsensusTrackIds: report.libraryMatches.map((m) => m.trackId),
        },
        refreshCadence: 'live',
        syncNow: Boolean(status?.spotifyConnected),
      });

      let injected = 0;
      if (liveInjectCount > 0 && status?.spotifyConnected) {
        try {
          const preview = await api.previewInjectSongs(created.playlist.id, {
            count: liveInjectCount,
            query: report.query,
            stage1Source: liveStage1,
            stage2Verify: liveStage2,
          });
          const picked = preview.candidates
            .slice(0, liveInjectCount)
            .map((c) => ({ title: c.title, artist: c.artist }));
          if (picked.length > 0) {
            const committed = await api.commitInjectSongs(created.playlist.id, picked);
            injected = committed.injectedCount;
          }
        } catch {
          // non-fatal if optional inject fails
        }
      }

      setNotice({
        text: `Saved "${playlistName.trim() || report.query} (Live DNA)" as a live-syncing managed playlist${injected > 0 ? ` (+${injected} verified new songs injected)` : ''}!`,
      });
      await onLiveRuleCreated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save live rule');
    } finally {
      setSavingRule(false);
    }
  };

  const handleLikeOne = async (item: DnaNewDiscovery) => {
    setLikingKey(item.fingerprint);
    setError(null);
    try {
      await api.likeRadarTrack(item.title, item.artist);
      setLikedKeys((prev) => new Set(prev).add(item.fingerprint));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to like track on Spotify');
    } finally {
      setLikingKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Scanner Card */}
      <div className="rounded-2xl border border-emerald-500/25 bg-[#131822] p-5 space-y-4">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Dna className="h-4 w-4 text-emerald-400" />
            Crowd-Wisdom Playlist DNA Engine
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Scans live public &amp; editorial playlists across Deezer, ListenBrainz, and Spotify for
            any vibe, time, place, or scenario — matching your Liked Songs by human consensus and
            surfacing new crowd favorites.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runScan(query, 0);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Type ANYTHING — any vibe, game, routine, place, or genre (e.g. Beach Sunset, Boss Fight, 90s Gym)..."
              className="w-full rounded-xl border border-slate-800 bg-[#0B0E14] py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={scanning || !query.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Scanning Public Playlists...' : 'Scan Playlist DNA'}
          </button>
          {report && (
            <button
              type="button"
              disabled={scanning}
              onClick={() => void runScan(query || report.query, rotationOffset + 5)}
              title="Rotate to a fresh batch of public playlists"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
              Rotate Fresh Batch
            </button>
          )}
        </form>

        {/* Source & Depth Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-slate-500">Sources:</span>
            {(
              [
                { key: 'deezer', label: 'Deezer Editorial & Public' },
                { key: 'listenbrainz', label: 'ListenBrainz Community' },
                { key: 'spotify', label: 'Spotify Public' },
              ] as const
            ).map((s) => (
              <label key={s.key} className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sources[s.key]}
                  onChange={(e) => setSources((prev) => ({ ...prev, [s.key]: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-emerald-500"
                />
                {s.label}
              </label>
            ))}
            <label className="inline-flex items-center gap-1.5 text-emerald-300 cursor-pointer">
              <input
                type="checkbox"
                checked={hideUnofficialCovers}
                onChange={(e) => setHideUnofficialCovers(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-500"
              />
              Hide Covers &amp; Unofficial Versions
            </label>
          </div>

          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B0E14] p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setDepth('quick')}
              className={`rounded-md px-2.5 py-1 cursor-pointer ${
                depth === 'quick' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-400'
              }`}
            >
              Wide (~20 playlists)
            </button>
            <button
              type="button"
              onClick={() => setDepth('deep')}
              className={`rounded-md px-2.5 py-1 cursor-pointer ${
                depth === 'deep' ? 'bg-slate-800 text-white font-semibold' : 'text-slate-400'
              }`}
            >
              Deep (~36 playlists)
            </button>
          </div>
        </div>

        {/* Quick Theme Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-500">Quick scan:</span>
          {QUICK_THEMES.map((theme) => (
            <button
              key={theme}
              type="button"
              disabled={scanning}
              onClick={() => {
                setQuery(theme);
                void runScan(theme, 0);
              }}
              className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-500/40 hover:text-white cursor-pointer"
            >
              {theme}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>{error}</div>
        </div>
      )}

      {notice && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            {notice.text}
          </span>
          <div className="flex items-center gap-3">
            {notice.url && (
              <a
                href={notice.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                Open in Spotify <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <Link to="/discover" className="inline-flex items-center gap-1 font-semibold underline">
              Open Discover <Compass className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}

      {/* Results Dashboard */}
      {report && (
        <div className="space-y-4">
          {/* Learned DNA Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-[#131822] p-3.5">
              <div className="text-[11px] text-slate-400">Public Playlists Scanned</div>
              <div className="mt-0.5 text-lg font-bold text-white">
                {report.scannedPlaylists.length}
              </div>
              <div className="text-[11px] text-slate-500">
                {report.totalTracksAnalyzed.toLocaleString()} tracks analyzed
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#131822] p-3.5">
              <div className="text-[11px] text-slate-400">Matched in Your Likes</div>
              <div className="mt-0.5 text-lg font-bold text-emerald-400">
                {report.libraryMatches.length}
              </div>
              <div className="text-[11px] text-slate-500">
                Exact consensus + artist DNA
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#131822] p-3.5">
              <div className="text-[11px] text-slate-400">New Crowd Favorites</div>
              <div className="mt-0.5 text-lg font-bold text-amber-300">
                {report.newDiscoveries.length}
              </div>
              <div className="text-[11px] text-slate-500">
                Unowned tracks with previews
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#131822] p-3.5">
              <div className="text-[11px] text-slate-400">Learned Sonic DNA</div>
              <div className="mt-0.5 text-sm font-bold text-sky-300 truncate">
                {report.dnaSummary.avgBpm ? `${report.dnaSummary.avgBpm} Avg BPM` : 'Multi-Tempo'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {report.dnaSummary.topGenres.slice(0, 3).join(', ') || 'Cross-genre blend'}
              </div>
            </div>
          </div>

          {/* 3-Mode Playlist Creator Bar */}
          <div className="rounded-2xl border border-slate-800 bg-[#131822] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-[#0B0E14] p-1 text-xs">
                {(
                  [
                    { id: 'likes_only', label: 'Filter My Likes Only' },
                    { id: 'hybrid', label: 'Hybrid (My Likes + New)' },
                    { id: 'all_new', label: 'All New Songs (Discovery)' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCreateMode(m.id)}
                    className={`rounded-lg px-3 py-1.5 font-medium transition cursor-pointer ${
                      createMode === m.id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={staging || report.newDiscoveries.length === 0}
                  onClick={handleSendToDiscover}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 cursor-pointer"
                >
                  <Compass className="h-3.5 w-3.5" />
                  {staging ? 'Staging...' : 'Send New to Discover'}
                </button>
                {report.dnaSummary.suggestedRuleGroups.length > 0 && (
                  <button
                    type="button"
                    disabled={savingRule}
                    onClick={handleSaveLiveDnaRule}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 disabled:opacity-40 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {savingRule ? 'Saving...' : 'Save Live DNA Rule'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={playlistName}
                onChange={(e) => setPlaylistName(e.target.value)}
                placeholder="Playlist name..."
                className="flex-1 rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
              />
              <select
                value={trackLimit}
                onChange={(e) => setTrackLimit(Number(e.target.value))}
                className="rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-200"
              >
                <option value={25}>25 tracks</option>
                <option value={40}>40 tracks</option>
                <option value={60}>60 tracks</option>
                <option value={80}>80 tracks</option>
              </select>
              <button
                type="button"
                disabled={creating || !status?.spotifyConnected}
                onClick={handleCreatePlaylist}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {creating ? 'Building on Spotify...' : 'Create Playlist on Spotify'}
              </button>
            </div>

            {/* Optional Cascade Inject Controls for Save Live DNA Rule */}
            {report.dnaSummary.suggestedRuleGroups.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-400">
                    Optional Inject on Live Rule Save:
                  </span>
                  <select
                    value={liveInjectCount}
                    onChange={(e) => setLiveInjectCount(Number(e.target.value))}
                    className="h-7 rounded-lg border border-slate-800 bg-[#0B0E14] px-2 text-[11px] text-slate-200"
                  >
                    <option value={0}>My Likes + Consensus Only (0 tok)</option>
                    <option value={5}>+5 verified new songs</option>
                    <option value={10}>+10 verified new songs</option>
                    <option value={15}>+15 verified new songs</option>
                  </select>
                  {liveInjectCount > 0 && (
                    <>
                      <select
                        value={liveStage1}
                        onChange={(e) =>
                          setLiveStage1(e.target.value as 'free' | 'ai' | 'both')
                        }
                        className="h-7 rounded-lg border border-slate-800 bg-[#0B0E14] px-2 text-[11px] text-slate-200"
                      >
                        <option value="free">Stage 1: Free DNA (0 tok)</option>
                        {hasAi && <option value="ai">Stage 1: AI Curator (1 call)</option>}
                        {hasAi && <option value="both">Stage 1: Both (1 call)</option>}
                      </select>
                      <select
                        value={liveStage2}
                        onChange={(e) =>
                          setLiveStage2(e.target.value as 'free' | 'ai_deep')
                        }
                        className="h-7 rounded-lg border border-slate-800 bg-[#0B0E14] px-2 text-[11px] text-slate-200"
                      >
                        <option value="free">Stage 2: Free BPM Cascade (0 tok)</option>
                        {hasAi && (
                          <option value="ai_deep">Stage 2: AI Deep Verify (1 call)</option>
                        )}
                      </select>
                    </>
                  )}
                </div>
                {liveInjectCount > 0 && (
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    {(liveStage1 === 'free' ? 0 : 1) + (liveStage2 === 'free' ? 0 : 1) === 0
                      ? '0 AI Tokens'
                      : `~${(liveStage1 === 'free' ? 0 : 1) + (liveStage2 === 'free' ? 0 : 1)} AI batch call(s)`}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 3 Result Sub-Tabs */}
          <div className="inline-flex rounded-xl border border-slate-800 bg-[#131822] p-1 text-xs">
            <button
              type="button"
              onClick={() => setSubTab('matches')}
              className={`rounded-lg px-3 py-1.5 font-medium cursor-pointer ${
                subTab === 'matches' ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-300'
              }`}
            >
              Your Library Matches ({report.libraryMatches.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('discoveries')}
              className={`rounded-lg px-3 py-1.5 font-medium cursor-pointer ${
                subTab === 'discoveries'
                  ? 'bg-amber-400 text-slate-950 font-semibold'
                  : 'text-slate-300'
              }`}
            >
              New Crowd Favorites ({report.newDiscoveries.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('playlists')}
              className={`rounded-lg px-3 py-1.5 font-medium cursor-pointer ${
                subTab === 'playlists' ? 'bg-sky-400 text-slate-950 font-semibold' : 'text-slate-300'
              }`}
            >
              Scanned Public Playlists ({report.scannedPlaylists.length})
            </button>
          </div>

          {subTab === 'matches' && (
            <div className="grid gap-2 sm:grid-cols-2">
              {report.libraryMatches.length === 0 ? (
                <div className="col-span-2 rounded-2xl border border-slate-800 bg-[#131822] p-8 text-center text-xs text-slate-400">
                  No direct matches in your Liked Songs for this scan — switch to{' '}
                  <strong>New Crowd Favorites</strong> or use <strong>All New Songs</strong> mode!
                </div>
              ) : (
                report.libraryMatches.slice(0, 40).map((m) => (
                  <div
                    key={m.trackId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#131822] p-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {m.albumImageUrl ? (
                        <img
                          src={m.albumImageUrl}
                          alt={m.albumName}
                          className="h-9 w-9 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
                          <Music className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <a
                          href={m.externalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate block text-xs font-semibold text-white hover:text-emerald-400"
                        >
                          {m.name}
                        </a>
                        <div className="truncate text-[11px] text-slate-400">
                          {m.primaryArtist} • {m.albumName}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        m.matchKind === 'exact_track'
                          ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                          : 'border border-sky-500/30 bg-sky-500/10 text-sky-300'
                      }`}
                    >
                      {m.matchKind === 'exact_track'
                        ? `${m.playlistHits}x consensus`
                        : 'Artist DNA'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {subTab === 'discoveries' && (
            <div className="grid gap-2 sm:grid-cols-2">
              {report.newDiscoveries.slice(0, 40).map((d) => {
                const isPlaying = playingFp === d.fingerprint;
                const isLiked = likedKeys.has(d.fingerprint);
                return (
                  <div
                    key={d.fingerprint}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#131822] p-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {d.previewUrl ? (
                        <button
                          type="button"
                          onClick={() => togglePreview(d)}
                          title="Play 30s preview"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 cursor-pointer"
                        >
                          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        </button>
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
                          <Music className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">{d.title}</div>
                        <div className="truncate text-[11px] text-slate-400">
                          {d.artist}
                          {d.bpm ? ` • ${d.bpm} BPM` : ''} • {d.playlistHits} playlist
                          {d.playlistHits === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={likingKey === d.fingerprint || isLiked || !status?.spotifyConnected}
                      onClick={() => handleLikeOne(d)}
                      title="Like canonical studio edition on Spotify"
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                        isLiked
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-emerald-500 hover:text-slate-950'
                      }`}
                    >
                      <Heart className={`h-3 w-3 ${isLiked ? 'fill-current' : ''}`} />
                      {isLiked ? 'Liked' : likingKey === d.fingerprint ? '...' : 'Like'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {subTab === 'playlists' && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {report.scannedPlaylists.map((pl) => (
                <a
                  key={pl.id}
                  href={pl.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#131822] p-3.5 hover:border-slate-700"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                        {pl.source}
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-300">
                        {pl.overlapPct}% library overlap
                      </span>
                    </div>
                    <h4 className="mt-2 truncate text-xs font-semibold text-white">{pl.name}</h4>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      by {pl.creator} • {pl.trackCount} tracks
                    </p>
                    {pl.description && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{pl.description}</p>
                    )}
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
