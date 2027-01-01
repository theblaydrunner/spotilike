import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Disc3,
  Heart,
  Music,
  Network,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  User,
} from 'lucide-react';
import { api, type DiscoverHomeFeed, type ExploreKind } from '../lib/api';

interface DiscoverHomeProps {
  onOpenExplore: (kind: ExploreKind, query: string, artist?: string) => void;
  onJumpTab: (tab: 'home' | 'explore' | 'tracks' | 'octagon') => void;
}

export function DiscoverHome({ onOpenExplore, onJumpTab }: DiscoverHomeProps) {
  const [feed, setFeed] = useState<DiscoverHomeFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [likingId, setLikingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadFeed = async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await api.getDiscoverHome(refresh);
      setFeed(res.feed);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadFeed(false);
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const togglePreview = (id: string, url?: string | null) => {
    if (!url) return;
    if (playingId === id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(url);
    audio.volume = 0.7;
    audio.onended = () => setPlayingId(null);
    audioRef.current = audio;
    audio.play().then(() => setPlayingId(id)).catch(() => setPlayingId(null));
  };

  const handleLike = async (id: string, title: string, artist: string) => {
    setLikingId(id);
    try {
      await api.likeRadarTrack(title, artist);
      setLikedIds((prev) => new Set(prev).add(id));
    } finally {
      setLikingId(null);
    }
  };

  return (
    <div className="space-y-7">
      {/* Welcoming Hero + Quick-Jump Discover Studios */}
      <div className="rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-[#131822] to-violet-500/10 p-6 space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3 w-3" /> Personalized For Your Library • 0 AI Tokens
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-white">
              Fresh Picks, Albums &amp; Artist Deep-Dives
            </h2>
            <p className="mt-1 text-xs text-slate-300 max-w-2xl">
              Automatically curated from your Liked Songs and managed playlists. Click any artist or
              album to open their interactive Electric Web, browse their full catalog, and like new
              songs in 1 click.
            </p>
          </div>
          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => void loadFeed(true)}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0B0E14]/90 px-3.5 text-xs font-semibold text-slate-200 hover:border-emerald-500/50 hover:text-white disabled:opacity-50 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing Picks...' : 'Refresh Picks'}
          </button>
        </div>

        {/* 3 Studio Shortcut Cards */}
        <div className="grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => onJumpTab('explore')}
            className="group flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0B0E14]/80 p-3.5 text-left transition hover:border-emerald-500/50 cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                <Network className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Artist &amp; Similarity Web</div>
                <div className="truncate text-[11px] text-slate-400">
                  Deep-dive catalogs, Electric Web &amp; album links
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
          </button>

          <button
            type="button"
            onClick={() => onJumpTab('tracks')}
            className="group flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0B0E14]/80 p-3.5 text-left transition hover:border-amber-500/50 cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/15 text-amber-400">
                <Compass className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Suggestions Engine</div>
                <div className="truncate text-[11px] text-slate-400">
                  Multi-source staging, sliders &amp; batch push
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-amber-400" />
          </button>

          <button
            type="button"
            onClick={() => onJumpTab('octagon')}
            className="group flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0B0E14]/80 p-3.5 text-left transition hover:border-violet-500/50 cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-violet-500/30 bg-violet-500/15 text-violet-400">
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Sonic Octagon (All-New)</div>
                <div className="truncate text-[11px] text-slate-400">
                  Drag the magnetic puck to discover brand-new cuts
                </div>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-violet-400" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-800 bg-[#131822] p-12 text-center text-sm text-slate-400">
          Curating personalized song, album &amp; artist shelves from your library...
        </div>
      ) : feed ? (
        <>
          {/* Shelf 1: Artists You Love — Click for Artist Deep-Dive Page */}
          {feed.featuredArtists.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <User className="h-4 w-4 text-emerald-400" />
                    Deep-Dive Artists You Love
                  </h3>
                  <p className="text-xs text-slate-400">
                    Click any artist to see their unowned tracks matching your vibe, most popular
                    hits, hidden gems, and Electric Similarity Web.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {feed.featuredArtists.slice(0, 10).map((a) => (
                  <button
                    key={a.name}
                    type="button"
                    onClick={() => onOpenExplore('artist', a.name)}
                    className="group flex flex-col items-center rounded-2xl border border-slate-800/80 bg-[#131822] p-4 text-center transition hover:border-emerald-500/50 hover:bg-[#161d29] cursor-pointer"
                  >
                    {a.imageUrl ? (
                      <img
                        src={a.imageUrl}
                        alt={a.name}
                        className="h-16 w-16 rounded-full object-cover border-2 border-slate-700 transition group-hover:border-emerald-400"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-800 text-base font-bold text-emerald-300 border-2 border-slate-700">
                        {a.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="mt-2.5 w-full truncate text-xs font-semibold text-white group-hover:text-emerald-300">
                      {a.name}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {a.likedCount} liked{a.topGenre ? ` · ${a.topGenre}` : ''}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Shelf 2: Recommended Albums Based on Your Library & Playlists */}
          {feed.recommendedAlbums.length > 0 && (
            <section className="space-y-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Disc3 className="h-4 w-4 text-violet-400" />
                  Recommended Albums For You
                </h3>
                <p className="text-xs text-slate-400">
                  Unowned studio albums linked to your managed playlists and favorite artists — click
                  any album to inspect its Electric Web &amp; companion albums.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {feed.recommendedAlbums.map((alb) => (
                  <div
                    key={alb.id}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-[#131822] p-3.5 transition hover:border-violet-500/50"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => onOpenExplore('album', alb.title, alb.artist)}
                        className="block w-full overflow-hidden rounded-xl border border-slate-800 cursor-pointer"
                      >
                        {alb.coverUrl ? (
                          <img
                            src={alb.coverUrl}
                            alt={alb.title}
                            className="aspect-square w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex aspect-square w-full items-center justify-center bg-slate-800 text-violet-400">
                            <Disc3 className="h-10 w-10" />
                          </div>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenExplore('album', alb.title, alb.artist)}
                        className="mt-2.5 block w-full truncate text-left text-xs font-semibold text-white hover:text-violet-300 cursor-pointer"
                      >
                        {alb.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenExplore('artist', alb.artist)}
                        className="block truncate text-left text-[11px] text-slate-400 hover:text-emerald-400 cursor-pointer"
                      >
                        {alb.artist}
                        {alb.year ? ` · ${alb.year}` : ''}
                      </button>
                    </div>
                    <div className="mt-2 rounded-lg border border-violet-500/20 bg-violet-500/5 px-2 py-1 text-[10px] text-violet-200 truncate">
                      {alb.reason}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Shelf 3: Recommended Songs For You (30s Previews + 1-Click Like) */}
          {feed.recommendedTracks.length > 0 && (
            <section className="space-y-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Music className="h-4 w-4 text-sky-400" />
                  Recommended Songs Based on Your Library
                </h3>
                <p className="text-xs text-slate-400">
                  Unowned tracks from your artists&apos; closest sonic neighbors — preview in 1
                  click, Heart to add straight to your Spotify Liked Songs, or click any artist to
                  chain deeper.
                </p>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {feed.recommendedTracks.map((tr) => {
                  const isLiked = likedIds.has(tr.id);
                  return (
                    <div
                      key={tr.id}
                      className="flex min-w-0 overflow-hidden items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#131822] p-3 transition hover:border-sky-500/40"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        {tr.coverUrl ? (
                          <img
                            src={tr.coverUrl}
                            alt={tr.title}
                            className="h-11 w-11 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
                            <Music className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            title={tr.title}
                            onClick={() => onOpenExplore('track', tr.title, tr.artist)}
                            className="block w-full truncate text-xs font-semibold text-white hover:text-sky-300 text-left cursor-pointer"
                          >
                            {tr.title}
                          </button>
                          <button
                            type="button"
                            title={tr.artist}
                            onClick={() => onOpenExplore('artist', tr.artist)}
                            className="block w-full truncate text-[11px] text-slate-300 hover:text-emerald-400 text-left cursor-pointer"
                          >
                            {tr.artist}
                          </button>
                          <div className="truncate text-[10px] text-slate-500">{tr.reason}</div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {tr.previewUrl && (
                          <button
                            type="button"
                            onClick={() => togglePreview(tr.id, tr.previewUrl)}
                            title="Play 30s preview"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#0B0E14] text-slate-300 hover:text-emerald-400 cursor-pointer"
                          >
                            {playingId === tr.id ? (
                              <Pause className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isLiked || likingId === tr.id}
                          onClick={() => void handleLike(tr.id, tr.title, tr.artist)}
                          title={isLiked ? 'Added to Liked Songs!' : 'Add to Spotify Liked Songs'}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
                            isLiked
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                              : 'border-slate-800 bg-[#0B0E14] text-slate-400 hover:border-emerald-500/40 hover:text-emerald-400'
                          }`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${isLiked ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
