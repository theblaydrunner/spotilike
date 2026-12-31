import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Compass,
  ExternalLink,
  Flame,
  Heart,
  Music,
  Pause,
  Pin,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  api,
  type AppStatus,
  type LibraryTrack,
  type ManagedPlaylist,
  type StagedSuggestion,
} from '../lib/api';

type DeckSource = 'discover' | 'orphans' | 'unplayed';

interface TriageCard {
  uid: string;
  source: DeckSource;
  trackId?: string;
  suggestionId?: string;
  suggestionTargetId?: string;
  canonicalFp?: string;
  title: string;
  artist: string;
  album: string;
  coverUrl: string;
  previewUrl: string | null;
  year: number | null;
  decade: string | null;
  genres: string[];
  subgenres: string[];
  moods: string[];
  vibes: string[];
  reason?: string | null;
  externalUrl?: string;
  playCount?: number;
}

interface TriageProps {
  status: AppStatus | null;
}

export function Triage({ status }: TriageProps) {
  const [deckSource, setDeckSource] = useState<DeckSource>('discover');
  const [cards, setCards] = useState<TriageCard[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [playlists, setPlaylists] = useState<ManagedPlaylist[]>([]);
  const [targetPlaylistId, setTargetPlaylistId] = useState('');
  const [autoPlay, setAutoPlay] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [resolvedPreview, setResolvedPreview] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [flyDir, setFlyDir] = useState<'left' | 'right' | 'up' | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ index: number; action: 'left' | 'right' | 'up' }>>([]);
  const [stats, setStats] = useState({ reviewed: 0, actioned: 0, skipped: 0 });

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const currentCard = cards[index] || null;
  const remaining = Math.max(0, cards.length - index);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2200);
  };

  // Load managed playlists for Pin / Add target
  useEffect(() => {
    api
      .getPlaylists()
      .then((res) => {
        setPlaylists(res.managed);
        if (res.managed.length > 0 && !targetPlaylistId) {
          setTargetPlaylistId(res.managed[0].id);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadDeck = useCallback(async (source: DeckSource) => {
    setLoading(true);
    setIndex(0);
    setHistory([]);
    setFlyDir(null);
    setStats({ reviewed: 0, actioned: 0, skipped: 0 });
    try {
      if (source === 'discover') {
        const res = await api.getStagedSuggestions();
        const mapped: TriageCard[] = res.items.map((s: StagedSuggestion) => ({
          uid: `sug:${s.id}`,
          source: 'discover',
          suggestionId: s.id,
          suggestionTargetId: s.targetPlaylistId,
          canonicalFp: s.canonicalFp,
          title: s.title,
          artist: s.artist,
          album: s.album,
          coverUrl: s.coverUrl || '',
          previewUrl: s.previewUrl,
          year: null,
          decade: null,
          genres: s.sources.map((src) => src.toUpperCase()),
          subgenres: [],
          moods: s.bpm ? [`${Math.round(s.bpm)} BPM`] : [],
          vibes: s.popularity > 0 ? [`Pop ${s.popularity}`] : [],
          reason: s.reason,
        }));
        setCards(mapped);
      } else if (source === 'orphans') {
        const res = await api.getLibrary({ orphans: true, sort: 'added_desc', limit: 100 });
        const mapped: TriageCard[] = res.items.map((t: LibraryTrack) => ({
          uid: `trk:${t.id}`,
          source: 'orphans',
          trackId: t.id,
          title: t.name,
          artist: t.primaryArtist,
          album: t.albumName,
          coverUrl: t.albumImageUrl,
          previewUrl: null,
          year: t.releaseYear,
          decade: t.decade,
          genres: t.genres,
          subgenres: t.subgenres,
          moods: t.moods,
          vibes: t.vibes,
          externalUrl: t.externalUrl,
          playCount: t.playCount,
        }));
        setCards(mapped);
      } else {
        const res = await api.getLibrary({ sort: 'plays_asc', limit: 100 });
        const unplayed = res.items.filter((t) => t.playCount === 0);
        const mapped: TriageCard[] = unplayed.map((t: LibraryTrack) => ({
          uid: `vault:${t.id}`,
          source: 'unplayed',
          trackId: t.id,
          title: t.name,
          artist: t.primaryArtist,
          album: t.albumName,
          coverUrl: t.albumImageUrl,
          previewUrl: null,
          year: t.releaseYear,
          decade: t.decade,
          genres: t.genres,
          subgenres: t.subgenres,
          moods: t.moods,
          vibes: t.vibes,
          externalUrl: t.externalUrl,
          playCount: t.playCount,
        }));
        setCards(mapped);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDeck(deckSource);
  }, [deckSource, loadDeck]);

  // Resolve 30s audio preview for current card
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlaying(false);
    setProgressPct(0);
    setResolvedPreview(null);

    if (!currentCard) return;

    let cancelled = false;
    const initPreview = async () => {
      let url = currentCard.previewUrl;
      if (!url) {
        setPreviewLoading(true);
        try {
          const res = await api.getTriagePreview(currentCard.artist, currentCard.title);
          if (!cancelled) url = res.previewUrl;
        } catch {
          url = null;
        } finally {
          if (!cancelled) setPreviewLoading(false);
        }
      }
      if (cancelled || !url) return;
      setResolvedPreview(url);

      const audio = new Audio(url);
      audio.volume = 0.7;
      audio.ontimeupdate = () => {
        if (audio.duration > 0) {
          setProgressPct(Math.min(100, (audio.currentTime / audio.duration) * 100));
        }
      };
      audio.onended = () => {
        setPlaying(false);
        setProgressPct(0);
      };
      audioRef.current = audio;

      if (autoPlay) {
        audio
          .play()
          .then(() => {
            if (!cancelled) setPlaying(true);
          })
          .catch(() => {
            if (!cancelled) setPlaying(false);
          });
      }
    };

    void initPreview();
    return () => {
      cancelled = true;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [currentCard?.uid, autoPlay]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  }, [playing]);

  const performSwipe = useCallback(
    async (dir: 'left' | 'right' | 'up') => {
      if (!currentCard || busy) return;
      setBusy(true);
      setFlyDir(dir);

      if (audioRef.current) {
        audioRef.current.pause();
        setPlaying(false);
      }

      try {
        if (dir === 'left') {
          if (currentCard.source === 'discover' && currentCard.suggestionId) {
            await api.dismissSuggestion({
              kind: 'track',
              id: currentCard.suggestionId,
              targetPlaylistId: currentCard.suggestionTargetId || '__draft__',
              label: `${currentCard.artist} — ${currentCard.title}`,
              canonicalFp: currentCard.canonicalFp,
            });
            showToast(`Dismissed "${currentCard.title}"`);
          } else {
            showToast(`Skipped "${currentCard.title}"`);
          }
          setStats((s) => ({ ...s, reviewed: s.reviewed + 1, skipped: s.skipped + 1 }));
        } else if (dir === 'right') {
          if (currentCard.source === 'discover' && currentCard.suggestionId) {
            if (!status?.spotifyConnected) {
              showToast('Connect Spotify to like tracks');
            } else {
              await api.likeSuggestionsOnSpotify({
                targetPlaylistId: currentCard.suggestionTargetId || '__draft__',
                ids: [currentCard.suggestionId],
                preferCanonicalAlbum: true,
              });
              showToast(`Liked "${currentCard.title}" on Spotify!`);
            }
          } else if (currentCard.trackId && targetPlaylistId) {
            await api.setPlaylistOverride(targetPlaylistId, currentCard.trackId, 'pin');
            const plName = playlists.find((p) => p.id === targetPlaylistId)?.name || 'playlist';
            showToast(`Pinned "${currentCard.title}" → ${plName}`);
          } else {
            showToast(`Kept "${currentCard.title}"`);
          }
          setStats((s) => ({ ...s, reviewed: s.reviewed + 1, actioned: s.actioned + 1 }));
        } else if (dir === 'up') {
          if (!targetPlaylistId) {
            showToast('Create a managed playlist first to pin tracks!');
          } else if (currentCard.source === 'discover' && currentCard.suggestionId) {
            await api.toggleStagedSuggestion(currentCard.suggestionId, true);
            await api.pushSuggestionsToSpotify({
              targetPlaylistId,
              preferCanonicalAlbum: true,
            });
            const plName = playlists.find((p) => p.id === targetPlaylistId)?.name || 'playlist';
            showToast(`Added "${currentCard.title}" → ${plName}`);
          } else if (currentCard.trackId) {
            await api.setPlaylistOverride(targetPlaylistId, currentCard.trackId, 'pin');
            const plName = playlists.find((p) => p.id === targetPlaylistId)?.name || 'playlist';
            showToast(`Pinned "${currentCard.title}" → ${plName}`);
          }
          setStats((s) => ({ ...s, reviewed: s.reviewed + 1, actioned: s.actioned + 1 }));
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Action failed');
      }

      setTimeout(() => {
        setHistory((h) => [...h, { index, action: dir }]);
        setIndex((i) => i + 1);
        setFlyDir(null);
        setBusy(false);
      }, 210);
    },
    [busy, currentCard, index, playlists, status?.spotifyConnected, targetPlaylistId]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0 || busy) return;
    const last = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setIndex(last.index);
    setStats((s) => ({
      reviewed: Math.max(0, s.reviewed - 1),
      actioned: last.action === 'left' ? s.actioned : Math.max(0, s.actioned - 1),
      skipped: last.action === 'left' ? Math.max(0, s.skipped - 1) : s.skipped,
    }));
    showToast('Rewound last card');
  }, [busy, history]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        void performSwipe('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        void performSwipe('right');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        void performSwipe('up');
      } else if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, performSwipe, togglePlay]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
            <Flame className="h-6 w-6 text-rose-400" />
            Rapid-Fire Triage Deck
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Breeze through discoveries, orphan likes, and unplayed gems with 30s previews and
            keyboard shortcuts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
              autoPlay
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-800 bg-[#131822] text-slate-400'
            }`}
          >
            {autoPlay ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Auto-Play {autoPlay ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0 || busy}
            title="Undo last swipe (Z)"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#131822] px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Undo (Z)
          </button>
        </div>
      </div>

      {/* Deck Switcher + Target Playlist */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-[#131822] p-3.5 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'discover', label: 'Discover Queue', desc: 'Staged new tracks' },
              { id: 'orphans', label: 'Orphan Likes', desc: 'Not in any playlist' },
              { id: 'unplayed', label: 'Unplayed Vault', desc: '0 tracked plays' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDeckSource(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                deckSource === tab.id
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-slate-400 shrink-0">Pin / Add Target:</span>
          <select
            value={targetPlaylistId}
            onChange={(e) => setTargetPlaylistId(e.target.value)}
            className="rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none max-w-[200px]"
          >
            {playlists.length === 0 ? (
              <option value="">No managed playlists yet</option>
            ) : (
              playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Session Stats Strip */}
      <div className="grid grid-cols-4 gap-3 text-center">
        <div className="rounded-xl border border-slate-800 bg-[#131822] py-2.5">
          <div className="text-lg font-bold text-white">{remaining}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Remaining</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#131822] py-2.5">
          <div className="text-lg font-bold text-slate-200">{stats.reviewed}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Reviewed</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#131822] py-2.5">
          <div className="text-lg font-bold text-emerald-400">{stats.actioned}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            {deckSource === 'discover' ? 'Liked / Added' : 'Pinned'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#131822] py-2.5">
          <div className="text-lg font-bold text-rose-400">{stats.skipped}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            {deckSource === 'discover' ? 'Dismissed' : 'Skipped'}
          </div>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="mx-auto w-fit rounded-full border border-emerald-500/30 bg-emerald-500/15 px-4 py-1.5 text-xs font-medium text-emerald-200 shadow-lg">
          {toast}
        </div>
      )}

      {/* Main Card Stage */}
      <div className="flex flex-col items-center justify-center py-2">
        {loading ? (
          <div className="flex h-[420px] w-full max-w-md items-center justify-center rounded-3xl border border-slate-800 bg-[#131822] text-sm text-slate-400">
            Loading triage deck...
          </div>
        ) : !currentCard ? (
          <div className="flex h-[420px] w-full max-w-md flex-col items-center justify-center rounded-3xl border border-slate-800 bg-[#131822] p-8 text-center space-y-4">
            <CheckCircle2 className="h-12 w-12 text-emerald-400" />
            <div>
              <h2 className="text-lg font-bold text-white">
                {cards.length === 0 ? 'This Deck is Empty' : 'Deck Cleared!'}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {deckSource === 'discover'
                  ? 'Generate fresh recommendations on the Discover page to fill this deck.'
                  : 'You reviewed every track in this queue. Switch decks or reload to keep curating.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {deckSource === 'discover' && (
                <Link
                  to="/discover"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Compass className="h-3.5 w-3.5" />
                  Open Discover
                </Link>
              )}
              <button
                type="button"
                onClick={() => void loadDeck(deckSource)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reload Deck
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-md space-y-5">
            {/* Swipeable Card */}
            <div
              className={`relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-b from-[#171E2C] to-[#10141E] p-6 shadow-2xl transition-all duration-200 ${
                flyDir === 'left'
                  ? '-translate-x-28 -rotate-6 opacity-0'
                  : flyDir === 'right'
                  ? 'translate-x-28 rotate-6 opacity-0'
                  : flyDir === 'up'
                  ? '-translate-y-24 scale-95 opacity-0'
                  : 'translate-x-0 translate-y-0 rotate-0 opacity-100'
              }`}
            >
              {/* Cover Art + Play Overlay */}
              <div className="relative mx-auto aspect-square w-60 overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E14] shadow-xl">
                {currentCard.coverUrl ? (
                  <img
                    src={currentCard.coverUrl}
                    alt={currentCard.album}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-600">
                    <Music className="h-14 w-14" />
                  </div>
                )}

                <button
                  type="button"
                  onClick={togglePlay}
                  disabled={!resolvedPreview}
                  title="Play / Pause 30s preview (Space)"
                  className="absolute bottom-3 right-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-lg transition hover:scale-105 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                >
                  {playing ? (
                    <Pause className="h-5 w-5 fill-current" />
                  ) : (
                    <Play className="h-5 w-5 translate-x-0.5 fill-current" />
                  )}
                </button>
              </div>

              {/* Audio Progress Bar */}
              <div className="mt-4 space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span>
                    {previewLoading
                      ? 'Fetching 30s preview...'
                      : resolvedPreview
                      ? playing
                        ? 'Playing 30s preview (Space to pause)'
                        : 'Preview ready (Space to play)'
                      : 'No 30s preview available'}
                  </span>
                  <span>
                    Card {index + 1} / {cards.length}
                  </span>
                </div>
              </div>

              {/* Track Info */}
              <div className="mt-4 text-center">
                <div className="flex items-center justify-center gap-1.5">
                  <h2 className="truncate text-lg font-bold text-white">{currentCard.title}</h2>
                  {currentCard.externalUrl && (
                    <a
                      href={currentCard.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-500 hover:text-emerald-400"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
                <p className="mt-0.5 truncate text-sm font-medium text-emerald-300">
                  {currentCard.artist}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-400">
                  {currentCard.album}
                  {currentCard.year ? ` • ${currentCard.year}` : ''}
                </p>
                {currentCard.reason && (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
                    <Sparkles className="h-3 w-3 shrink-0" />
                    {currentCard.reason}
                  </p>
                )}
              </div>

              {/* Tag Pills */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                {currentCard.genres.slice(0, 2).map((g) => (
                  <span
                    key={g}
                    className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"
                  >
                    {g}
                  </span>
                ))}
                {currentCard.subgenres.slice(0, 2).map((sg) => (
                  <span
                    key={sg}
                    className="rounded-md border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[11px] font-medium text-teal-300"
                  >
                    {sg}
                  </span>
                ))}
                {currentCard.moods.slice(0, 2).map((m) => (
                  <span
                    key={m}
                    className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300"
                  >
                    {m}
                  </span>
                ))}
                {currentCard.vibes.slice(0, 3).map((v) => (
                  <span
                    key={v}
                    className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300"
                  >
                    {v}
                  </span>
                ))}
                {currentCard.decade && (
                  <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-300">
                    {currentCard.decade}
                  </span>
                )}
              </div>
            </div>

            {/* Tactile Action Buttons */}
            <div className="grid grid-cols-3 gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void performSwipe('left')}
                className="flex flex-col items-center gap-1 rounded-2xl border border-rose-500/30 bg-rose-500/10 py-3.5 text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-40 cursor-pointer"
              >
                <X className="h-5 w-5" />
                <span className="text-xs font-semibold">
                  {deckSource === 'discover' ? 'Dismiss' : 'Skip'}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[10px] opacity-70">
                  <ArrowLeft className="h-2.5 w-2.5" /> Left
                </span>
              </button>

              <button
                type="button"
                disabled={busy || !targetPlaylistId}
                onClick={() => void performSwipe('up')}
                className="flex flex-col items-center gap-1 rounded-2xl border border-sky-500/30 bg-sky-500/10 py-3.5 text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-40 cursor-pointer"
              >
                <Pin className="h-5 w-5" />
                <span className="text-xs font-semibold">
                  {deckSource === 'discover' ? 'Add to Playlist' : 'Pin to Playlist'}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[10px] opacity-70">
                  <ArrowUp className="h-2.5 w-2.5" /> Up
                </span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void performSwipe('right')}
                className="flex flex-col items-center gap-1 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 py-3.5 text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40 cursor-pointer"
              >
                <Heart className="h-5 w-5 fill-current" />
                <span className="text-xs font-semibold">
                  {deckSource === 'discover' ? 'Like Track' : 'Pin & Keep'}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[10px] opacity-70">
                  Right <ArrowRight className="h-2.5 w-2.5" />
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
