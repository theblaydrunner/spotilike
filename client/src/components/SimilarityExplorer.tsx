import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Disc3,
  ExternalLink,
  Heart,
  ListMusic,
  Music,
  Network,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  User,
  Wand2,
} from 'lucide-react';
import {
  api,
  type AppStatus,
  type ExploreKind,
  type ExploreResult,
  type ExploreWebNode,
} from '../lib/api';
import { SimilarityWebCanvas } from './SimilarityWebCanvas';

interface SimilarityExplorerProps {
  status: AppStatus | null;
  initialKind?: ExploreKind;
  initialQuery?: string;
  initialArtist?: string;
}

interface ChainCrumb {
  kind: ExploreKind;
  query: string;
  artist?: string;
}

const MOOD_CHIPS = ['Chill', 'High Energy', 'Moody', 'Upbeat', 'Party', 'Beats'];

export function SimilarityExplorer({
  status,
  initialKind,
  initialQuery,
  initialArtist,
}: SimilarityExplorerProps) {
  const hasAi = Boolean(
    status?.enrichmentSummary.aiProvider && status.enrichmentSummary.aiProvider !== 'none'
  );

  const [kind, setKind] = useState<ExploreKind>(initialKind || 'artist');
  const [query, setQuery] = useState(initialQuery || '');
  const [artistHint, setArtistHint] = useState(initialArtist || '');
  const [viewMode, setViewMode] = useState<'split' | 'web' | 'text'>('split');

  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [result, setResult] = useState<ExploreResult | null>(null);
  const [selectedNode, setSelectedNode] = useState<ExploreWebNode | null>(null);
  const [trail, setTrail] = useState<ChainCrumb[]>([]);
  const [topArtists, setTopArtists] = useState<string[]>([]);

  const [creatingMode, setCreatingMode] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; url?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [catalogTab, setCatalogTab] = useState<
    'recommended' | 'popular' | 'hidden' | 'liked'
  >('recommended');
  const [checkedCatIds, setCheckedCatIds] = useState<Set<string>>(new Set());
  const [batchLiking, setBatchLiking] = useState(false);

  // 30s audio preview
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  // Load user's top artists as 1-click starter chips
  useEffect(() => {
    api
      .getAnalytics()
      .then((res) => {
        const names = (res.analytics?.topArtists || []).slice(0, 8).map((a) => a.label);
        setTopArtists(names);
      })
      .catch(() => {});
  }, []);

  const runExplore = async (
    targetKind: ExploreKind,
    targetQuery: string,
    targetArtist?: string,
    options?: { useAi?: boolean; pushTrail?: boolean }
  ) => {
    const clean = targetQuery.trim();
    if (!clean) return;
    setError(null);
    setNotice(null);
    if (options?.useAi) setAiLoading(true);
    else setLoading(true);

    setKind(targetKind);
    setQuery(clean);
    setArtistHint(targetArtist || '');

    try {
      const res = await api.exploreSimilarity({
        kind: targetKind,
        query: clean,
        artist: targetArtist,
        useAi: Boolean(options?.useAi),
      });
      setResult(res.result);
      setCheckedCatIds(new Set());
      setCatalogTab('recommended');
      const centerNode = res.result.graph.nodes.find((n) => n.isCenter) || null;
      setSelectedNode(centerNode);
      if (options?.pushTrail !== false) {
        setTrail((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.kind === targetKind && last.query.toLowerCase() === clean.toLowerCase()) {
            return prev;
          }
          return [...prev.slice(-7), { kind: targetKind, query: clean, artist: targetArtist }];
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Exploration failed');
    } finally {
      setLoading(false);
      setAiLoading(false);
    }
  };

  // Auto-run if navigated here with deep-link params (e.g. clicking an artist/album anywhere in Spotilike)
  useEffect(() => {
    if (initialQuery && initialQuery.trim()) {
      void runExplore(initialKind || 'artist', initialQuery, initialArtist);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKind, initialQuery, initialArtist]);

  const togglePreview = (key: string, url?: string | null) => {
    if (!url) return;
    if (playingKey === key) {
      audioRef.current?.pause();
      setPlayingKey(null);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(url);
    audio.volume = 0.7;
    audio.onended = () => setPlayingKey(null);
    audioRef.current = audio;
    audio.play().then(() => setPlayingKey(key)).catch(() => setPlayingKey(null));
  };

  const handleDiveNode = (node: ExploreWebNode) => {
    if (node.kind === 'album') {
      const artistPart = node.sublabel.replace(/\s*\(\d{4}\)$/, '').trim();
      void runExplore('album', node.label, artistPart);
    } else if (node.kind === 'track') {
      void runExplore('track', node.label, node.sublabel);
    } else {
      void runExplore(node.kind, node.label);
    }
  };

  const handleCreatePlaylist = async (
    mode: 'artist_playlist' | 'album_playlist' | 'web_blend',
    customTitle?: string
  ) => {
    if (!result) return;
    setError(null);
    setNotice(null);
    setCreatingMode(mode);
    try {
      const title =
        customTitle ||
        (mode === 'artist_playlist'
          ? `${result.center.title} & Similar Artists`
          : mode === 'album_playlist'
          ? `${result.center.title} — Similar Albums Mix`
          : `${result.center.title} — Sonic Web Mix`);

      const artists =
        mode === 'artist_playlist'
          ? [
              ...(result.center.kind === 'artist' ? [result.center.title] : []),
              ...result.similarArtists.slice(0, 5).map((a) => a.name),
            ]
          : undefined;

      const albums =
        mode === 'album_playlist'
          ? [
              ...(result.center.kind === 'album'
                ? [{ title: result.center.title, artist: result.center.subtitle.split('·')[0].trim() }]
                : []),
              ...result.similarAlbums.slice(0, 4).map((a) => ({ title: a.title, artist: a.artist })),
            ]
          : undefined;

      const tracks = result.similarTracks.map((t) => ({ title: t.title, artist: t.artist }));

      const res = await api.createPlaylistFromExplore({
        name: title,
        description: `Created from Spotilike Similarity Web centered on ${result.center.title} (${result.center.kind}).`,
        mode,
        tracks,
        albums,
        artists,
        limit: 30,
      });
      setNotice({
        text: `Created "${title}" on Spotify with ${res.trackCount} tracks!`,
        url: res.spotifyUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create playlist');
    } finally {
      setCreatingMode(null);
    }
  };

  const handleLikeTrack = async (id: string, title: string, artist: string) => {
    try {
      await api.likeRadarTrack(title, artist);
      setLikedIds((prev) => new Set(prev).add(id));
    } catch {
      // ignore
    }
  };

  const toggleCatCheck = (id: string) => {
    setCheckedCatIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBatchLikeSelected = async () => {
    if (!result?.artistCatalog || checkedCatIds.size === 0) return;
    const allUnowned = [
      ...result.artistCatalog.recommendedForYou,
      ...result.artistCatalog.mostPopular,
      ...result.artistCatalog.hiddenGems,
    ];
    const byId = new Map(allUnowned.map((t) => [t.id, t]));
    const picked = Array.from(checkedCatIds)
      .map((id) => byId.get(id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t && !likedIds.has(t.id)));
    if (picked.length === 0) return;

    setBatchLiking(true);
    let added = 0;
    try {
      for (const tr of picked) {
        try {
          await api.likeRadarTrack(tr.title, tr.artist);
          setLikedIds((prev) => new Set(prev).add(tr.id));
          added += 1;
        } catch {
          // continue liking others
        }
      }
      setCheckedCatIds(new Set());
      if (added > 0) {
        setNotice({
          text: `Added ${added} ${result.center.title} track${added === 1 ? '' : 's'} to your Spotify Liked Songs!`,
        });
      }
    } finally {
      setBatchLiking(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Search & Entity Mode Header */}
      <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-4">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Network className="h-4 w-4 text-emerald-400" />
              Sonic Similarity Explorer &amp; Electric Web
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Click any Artist, Album, Song, or Mood to map similar artists, same-artist &amp;
              cross-artist companion albums with justifications — then chain endlessly and spawn
              Spotify playlists.
            </p>
          </div>

          {/* Entity Type Switcher */}
          <div className="inline-flex rounded-xl border border-slate-800 bg-[#0B0E14] p-1 text-xs shrink-0">
            {(
              [
                { id: 'artist', label: 'Artist', icon: User },
                { id: 'album', label: 'Album', icon: Disc3 },
                { id: 'track', label: 'Song', icon: Music },
                { id: 'mood', label: 'Mood', icon: Sparkles },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setKind(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition cursor-pointer ${
                    kind === opt.id
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Omnibox Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runExplore(kind, query, artistHint);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                kind === 'artist'
                  ? 'Type any artist (e.g. Metallica, Daft Punk, Kendrick Lamar)...'
                  : kind === 'album'
                  ? 'Type any album (e.g. Master of Puppets, Random Access Memories)...'
                  : kind === 'track'
                  ? 'Type any song (e.g. Enter Sandman, Redbone)...'
                  : 'Type any mood or vibe (e.g. High Energy, Chill, Moody)...'
              }
              className="w-full rounded-xl border border-slate-800 bg-[#0B0E14] py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          {(kind === 'album' || kind === 'track') && (
            <input
              type="text"
              value={artistHint}
              onChange={(e) => setArtistHint(e.target.value)}
              placeholder="Artist (optional)"
              className="sm:w-44 rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          )}
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
          >
            <Network className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Mapping Web...' : 'Explore Web (Free)'}
          </button>
        </form>

        {/* Quick-Start Chips from User's Library */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-slate-500">Your Top Artists:</span>
          {(topArtists.length > 0 ? topArtists : ['Metallica', 'Daft Punk', 'Kendrick Lamar', 'Adele']).map(
            (name) => (
              <button
                key={name}
                type="button"
                onClick={() => void runExplore('artist', name)}
                className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 py-1 text-slate-300 hover:border-emerald-500/40 hover:text-white cursor-pointer"
              >
                {name}
              </button>
            )
          )}
          <span className="ml-2 text-slate-500">Moods:</span>
          {MOOD_CHIPS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => void runExplore('mood', m)}
              className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-2.5 py-1 text-amber-300 hover:bg-amber-500/15 cursor-pointer"
            >
              {m}
            </button>
          ))}
        </div>

        {/* Breadcrumb Chain Trail */}
        {trail.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 border-t border-slate-800/80 pt-3 text-[11px]">
            <span className="text-slate-500 mr-1">Chain Trail:</span>
            {trail.map((c, idx) => (
              <div key={`${c.kind}-${c.query}-${idx}`} className="inline-flex items-center gap-1">
                {idx > 0 && <ChevronRight className="h-3 w-3 text-slate-600" />}
                <button
                  type="button"
                  onClick={() => void runExplore(c.kind, c.query, c.artist, { pushTrail: false })}
                  className={`rounded-md px-2 py-0.5 transition cursor-pointer ${
                    idx === trail.length - 1
                      ? 'bg-emerald-500/15 text-emerald-300 font-semibold border border-emerald-500/30'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {c.query}
                </button>
              </div>
            ))}
          </div>
        )}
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
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            {notice.text}
          </span>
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
        </div>
      )}

      {/* Results Area */}
      {result && (
        <div className="space-y-5">
          {/* Focused Center Banner + View Switcher + 1-Click Playlist Actions */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#131822] p-4 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3.5 min-w-0">
              {result.center.imageUrl ? (
                <img
                  src={result.center.imageUrl}
                  alt={result.center.title}
                  className="h-14 w-14 shrink-0 rounded-xl object-cover border border-slate-700"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-emerald-400">
                  <Network className="h-6 w-6" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                    {result.center.kind}
                  </span>
                  <h3 className="truncate text-lg font-bold text-white">{result.center.title}</h3>
                  {result.aiEnhanced && (
                    <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      AI Critic Justified
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-slate-400">{result.center.subtitle}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* View Switcher */}
              <div className="inline-flex rounded-xl border border-slate-800 bg-[#0B0E14] p-0.5 text-[11px]">
                {(
                  [
                    { id: 'split', label: 'Split (Web + Text)' },
                    { id: 'web', label: 'Electric Web' },
                    { id: 'text', label: 'Textual Only' },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setViewMode(v.id)}
                    className={`rounded-lg px-2.5 py-1.5 font-medium transition cursor-pointer ${
                      viewMode === v.id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              {hasAi && !result.aiEnhanced && (
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() =>
                    void runExplore(kind, result.center.title, artistHint, {
                      useAi: true,
                      pushTrail: false,
                    })
                  }
                  title="Use 1 single AI batch call to write deep music-critic justifications for all similar artists & albums"
                  className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 cursor-pointer"
                >
                  <Wand2 className={`h-3.5 w-3.5 ${aiLoading ? 'animate-spin' : ''}`} />
                  {aiLoading ? 'Justifying...' : 'Deep AI Justify (1 call)'}
                </button>
              )}
            </div>
          </div>

          {/* 1-Click Playlist Spawners */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={creatingMode !== null || !status?.spotifyConnected}
              onClick={() => void handleCreatePlaylist('artist_playlist')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {creatingMode === 'artist_playlist'
                ? 'Creating...'
                : 'New Artist-Specific Playlist'}
            </button>
            <button
              type="button"
              disabled={creatingMode !== null || !status?.spotifyConnected}
              onClick={() => void handleCreatePlaylist('album_playlist')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 text-xs font-semibold text-violet-300 hover:bg-violet-500/25 disabled:opacity-40 cursor-pointer"
            >
              <Disc3 className="h-3.5 w-3.5" />
              {creatingMode === 'album_playlist'
                ? 'Creating...'
                : 'New Album & Siblings Playlist'}
            </button>
            <button
              type="button"
              disabled={creatingMode !== null || !status?.spotifyConnected}
              onClick={() => void handleCreatePlaylist('web_blend')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 text-xs font-semibold text-sky-300 hover:bg-sky-500/25 disabled:opacity-40 cursor-pointer"
            >
              <ListMusic className="h-3.5 w-3.5" />
              {creatingMode === 'web_blend' ? 'Creating...' : 'Create Electric Web Mix'}
            </button>
          </div>

          {/* Artist Deep-Dive Catalog (Matches Your Vibe / Most Popular / Hidden Gems / Already Liked) */}
          {result.center.kind === 'artist' && result.artistCatalog && (
            <div className="rounded-2xl border border-emerald-500/25 bg-[#131822] p-5 space-y-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Music className="h-4 w-4 text-emerald-400" />
                    Explore {result.center.title}&apos;s Catalog
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {result.artistCatalog.likedTracks.length > 0
                      ? `You already like ${result.artistCatalog.likedTracks.length} ${result.center.title} track${result.artistCatalog.likedTracks.length === 1 ? '' : 's'} (e.g. "${result.artistCatalog.likedTracks[0].title}"). Check any songs below to add straight to your Liked Songs.`
                      : `Browse ${result.center.title}'s biggest hits and deep cuts — preview and Like straight to Spotify.`}
                  </p>
                </div>

                {checkedCatIds.size > 0 && (
                  <button
                    type="button"
                    disabled={batchLiking}
                    onClick={() => void handleBatchLikeSelected()}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                  >
                    <Heart className="h-3.5 w-3.5 fill-current" />
                    {batchLiking
                      ? 'Liking...'
                      : `Like Selected (${checkedCatIds.size}) to Spotify`}
                  </button>
                )}
              </div>

              {/* Catalog Sub-Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: 'recommended',
                      label: `Matches Your Vibe (${result.artistCatalog.recommendedForYou.length})`,
                    },
                    {
                      id: 'popular',
                      label: `Most Popular (${result.artistCatalog.mostPopular.length})`,
                    },
                    {
                      id: 'hidden',
                      label: `Hidden Gems / Least Popular (${result.artistCatalog.hiddenGems.length})`,
                    },
                    {
                      id: 'liked',
                      label: `In Your Likes (${result.artistCatalog.likedTracks.length})`,
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCatalogTab(t.id)}
                    className={`h-8 rounded-lg px-3 text-xs font-medium transition cursor-pointer ${
                      catalogTab === t.id
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'border border-slate-800 bg-[#0B0E14] text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {(() => {
                const list =
                  catalogTab === 'recommended'
                    ? result.artistCatalog.recommendedForYou
                    : catalogTab === 'popular'
                    ? result.artistCatalog.mostPopular
                    : catalogTab === 'hidden'
                    ? result.artistCatalog.hiddenGems
                    : result.artistCatalog.likedTracks;

                if (list.length === 0) {
                  return (
                    <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                      No tracks in this tab yet.
                    </div>
                  );
                }

                return (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {list.map((tr) => {
                      const isLiked = tr.inLibrary || likedIds.has(tr.id);
                      const isChecked = checkedCatIds.has(tr.id);
                      return (
                        <div
                          key={tr.id}
                          className={`flex min-w-0 overflow-hidden items-center justify-between gap-2.5 rounded-xl border p-2.5 transition ${
                            isChecked
                              ? 'border-emerald-500/50 bg-emerald-500/10'
                              : 'border-slate-800/80 bg-[#0B0E14] hover:border-slate-700'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            {!isLiked && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleCatCheck(tr.id)}
                                className="h-3.5 w-3.5 shrink-0 accent-emerald-500 cursor-pointer"
                              />
                            )}
                            {tr.coverUrl ? (
                              <img
                                src={tr.coverUrl}
                                alt={tr.title}
                                className="h-9 w-9 shrink-0 rounded-lg object-cover"
                              />
                            ) : (
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
                                <Music className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                title={tr.title}
                                onClick={() => void runExplore('track', tr.title, tr.artist)}
                                className="block w-full truncate text-left text-xs font-semibold text-white hover:text-emerald-300 cursor-pointer"
                              >
                                {tr.title}
                              </button>
                              <div title={tr.reason} className="truncate text-[10px] text-slate-400">
                                {tr.reason}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {tr.previewUrl && (
                              <button
                                type="button"
                                onClick={() => togglePreview(tr.id, tr.previewUrl)}
                                title="Play 30s preview"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:text-emerald-400 cursor-pointer"
                              >
                                {playingKey === tr.id ? (
                                  <Pause className="h-3 w-3 text-emerald-400" />
                                ) : (
                                  <Play className="h-3 w-3" />
                                )}
                              </button>
                            )}
                            {!isLiked ? (
                              <button
                                type="button"
                                onClick={() => void handleLikeTrack(tr.id, tr.title, tr.artist)}
                                title="Add to Spotify Liked Songs"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:border-emerald-500/40 hover:text-emerald-400 cursor-pointer"
                              >
                                <Heart className="h-3 w-3" />
                              </button>
                            ) : (
                              <span
                                title="In your Liked Songs"
                                className="inline-flex h-7 w-7 items-center justify-center text-emerald-400"
                              >
                                <Heart className="h-3 w-3 fill-current" />
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Visual Electric Web + Selected Node Inspector */}
          {(viewMode === 'split' || viewMode === 'web') && (
            <div className="grid gap-4 lg:grid-cols-4">
              <div className="lg:col-span-3">
                <SimilarityWebCanvas
                  nodes={result.graph.nodes}
                  edges={result.graph.edges}
                  selectedNodeId={selectedNode?.id || null}
                  onSelectNode={(n) => setSelectedNode(n)}
                  onDiveNode={handleDiveNode}
                  height={viewMode === 'web' ? 620 : 500}
                />
              </div>

              {/* Selected Node Inspector Side Card */}
              <div className="rounded-2xl border border-slate-800 bg-[#131822] p-4 flex flex-col justify-between space-y-4">
                {selectedNode ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      {selectedNode.imageUrl ? (
                        <img
                          src={selectedNode.imageUrl}
                          alt={selectedNode.label}
                          className="h-12 w-12 rounded-xl object-cover border border-slate-700"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800 text-emerald-400">
                          <Music className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                          {selectedNode.kind} · {selectedNode.similarity}% match
                        </span>
                        <h4 className="mt-1 truncate text-sm font-bold text-white">
                          {selectedNode.label}
                        </h4>
                        <div className="truncate text-xs text-slate-400">
                          {selectedNode.sublabel}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3 text-xs leading-relaxed text-slate-200">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        Why It Connects
                      </div>
                      {selectedNode.justification}
                    </div>

                    <div className="space-y-2">
                      {selectedNode.previewUrl && (
                        <button
                          type="button"
                          onClick={() => togglePreview(selectedNode.id, selectedNode.previewUrl)}
                          className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 text-xs font-medium text-white hover:bg-slate-700 cursor-pointer"
                        >
                          {playingKey === selectedNode.id ? (
                            <>
                              <Pause className="h-3.5 w-3.5 text-emerald-400" /> Stop 30s Preview
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5 text-emerald-400" /> Play 30s Preview
                            </>
                          )}
                        </button>
                      )}

                      {!selectedNode.isCenter && (
                        <button
                          type="button"
                          onClick={() => handleDiveNode(selectedNode)}
                          className="w-full inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                        >
                          Chain Web Into This <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Click any node in the Electric Web to inspect why it connects.
                  </div>
                )}

                <div className="border-t border-slate-800 pt-3 text-[11px] text-slate-500">
                  Web Stats: <strong className="text-slate-300">{result.similarArtists.length}</strong>{' '}
                  artists · <strong className="text-slate-300">{result.similarAlbums.length}</strong>{' '}
                  albums · <strong className="text-slate-300">{result.similarTracks.length}</strong>{' '}
                  tracks
                </div>
              </div>
            </div>
          )}

          {/* Textual Breakdown Cards (Similar Artists, Similar Albums, Similar Tracks) */}
          {(viewMode === 'split' || viewMode === 'text') && (
            <div className="grid gap-5 lg:grid-cols-2">
              {/* Similar Artists Card */}
              <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <User className="h-4 w-4 text-emerald-400" />
                    Similar Artists ({result.similarArtists.length})
                  </h3>
                  <span className="text-[11px] text-slate-500">Click any artist to chain →</span>
                </div>
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {result.similarArtists.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#0B0E14] p-3 hover:border-emerald-500/40 transition"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {a.imageUrl ? (
                          <img
                            src={a.imageUrl}
                            alt={a.name}
                            className="h-10 w-10 shrink-0 rounded-full object-cover border border-slate-700"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-emerald-300">
                            {a.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void runExplore('artist', a.name)}
                              className="truncate text-sm font-semibold text-white hover:text-emerald-400 cursor-pointer"
                            >
                              {a.name}
                            </button>
                            <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                              {a.similarity}%
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                            {a.justification}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {a.topTrack?.previewUrl && (
                          <button
                            type="button"
                            onClick={() => togglePreview(a.id, a.topTrack?.previewUrl)}
                            title={`Preview: ${a.topTrack.title}`}
                            className="rounded-lg border border-slate-800 p-1.5 text-slate-300 hover:text-emerald-400 cursor-pointer"
                          >
                            {playingKey === a.id ? (
                              <Pause className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void runExplore('artist', a.name)}
                          title="Chain web into this artist"
                          className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-emerald-500/40 hover:text-emerald-300 cursor-pointer"
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Similar Albums Card (Same-Artist & Cross-Artist Siblings) */}
              <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Disc3 className="h-4 w-4 text-violet-400" />
                    Similar Albums ({result.similarAlbums.length})
                  </h3>
                  <span className="text-[11px] text-slate-500">Same-Artist &amp; Cross-Artist</span>
                </div>
                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {result.similarAlbums.map((alb) => (
                    <div
                      key={alb.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#0B0E14] p-3 hover:border-violet-500/40 transition"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {alb.coverUrl ? (
                          <img
                            src={alb.coverUrl}
                            alt={alb.title}
                            className="h-10 w-10 shrink-0 rounded-lg object-cover border border-slate-700"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-violet-300">
                            <Disc3 className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void runExplore('album', alb.title, alb.artist)}
                              className="truncate text-sm font-semibold text-white hover:text-violet-300 cursor-pointer"
                            >
                              {alb.title}
                            </button>
                            <span
                              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                alb.relationKind === 'same_artist'
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-violet-500/15 text-violet-300'
                              }`}
                            >
                              {alb.relationKind === 'same_artist' ? 'Same Artist' : 'Cross-Artist'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300">
                            {alb.artist}
                            {alb.year ? ` · ${alb.year}` : ''}
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                            {alb.justification}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void runExplore('album', alb.title, alb.artist)}
                        title="Chain web into this album"
                        className="shrink-0 rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-violet-500/40 hover:text-violet-300 cursor-pointer"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Similar Songs Strip (Full Width) */}
              <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-3 lg:col-span-2">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Music className="h-4 w-4 text-sky-400" />
                    Connected &amp; Similar Songs ({result.similarTracks.length})
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    30s Previews · Like to Spotify · Click to Chain
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {result.similarTracks.map((tr) => (
                    <div
                      key={tr.id}
                      className="flex min-w-0 overflow-hidden items-center justify-between gap-2.5 rounded-xl border border-slate-800/80 bg-[#0B0E14] p-2.5 hover:border-sky-500/40 transition"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        {tr.coverUrl ? (
                          <img
                            src={tr.coverUrl}
                            alt={tr.title}
                            className="h-9 w-9 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
                            <Music className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            title={tr.title}
                            onClick={() => void runExplore('track', tr.title, tr.artist)}
                            className="block w-full truncate text-xs font-semibold text-white hover:text-sky-300 text-left cursor-pointer"
                          >
                            {tr.title}
                          </button>
                          <div className="truncate text-[11px] text-slate-400">
                            {tr.artist}
                            {tr.bpm ? ` · ${tr.bpm} BPM` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {tr.previewUrl && (
                          <button
                            type="button"
                            onClick={() => togglePreview(tr.id, tr.previewUrl)}
                            className="rounded-lg border border-slate-800 p-1.5 text-slate-300 hover:text-emerald-400 cursor-pointer"
                          >
                            {playingKey === tr.id ? (
                              <Pause className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Play className="h-3 w-3" />
                            )}
                          </button>
                        )}
                        {!tr.inLibrary && !likedIds.has(tr.id) ? (
                          <button
                            type="button"
                            onClick={() => void handleLikeTrack(tr.id, tr.title, tr.artist)}
                            title="Add to Spotify Liked Songs"
                            className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:text-emerald-400 cursor-pointer"
                          >
                            <Heart className="h-3 w-3" />
                          </button>
                        ) : (
                          <span
                            title="In your Liked Songs"
                            className="rounded-lg p-1.5 text-emerald-400"
                          >
                            <Heart className="h-3 w-3 fill-current" />
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
