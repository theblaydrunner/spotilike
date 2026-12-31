import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  ExternalLink,
  Grid3X3,
  Music,
  Palette,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import { api, type VinylAlbumEntry } from '../lib/api';

type CrateViewMode = 'crate' | 'mosaic';
type MosaicSortMode = 'color' | 'liked' | 'newest' | 'oldest';

const MOOD_FILTERS = ['All', 'High Energy', 'Chill', 'Moody', 'Party', 'Upbeat', 'Beats'];

function rgbToHslHue(r: number, g: number, b: number): { hue: number; sat: number; light: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
    }
    h *= 60;
  }
  return { hue: h, sat: s, light: l };
}

export function VinylCrateWall() {
  const [albums, setAlbums] = useState<VinylAlbumEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<CrateViewMode>('crate');
  const [sortMode, setSortMode] = useState<MosaicSortMode>('color');
  const [moodFilter, setMoodFilter] = useState('All');
  const [activeIndex, setActiveIndex] = useState(0);
  const [hues, setHues] = useState<Record<string, { sortKey: number; hex: string }>>({});

  // Turntable preview audio state
  const [playingTrackKey, setPlayingTrackKey] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    api
      .getVisualCrate(200)
      .then((res) => setAlbums(res.albums))
      .finally(() => setLoading(false));
  }, []);

  // Extract dominant color / hue from album covers asynchronously for Rainbow Color Sort
  useEffect(() => {
    if (albums.length === 0) return;
    let cancelled = false;
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const extract = async () => {
      const next: Record<string, { sortKey: number; hex: string }> = {};
      for (const a of albums) {
        if (cancelled) return;
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            try {
              ctx.drawImage(img, 0, 0, 16, 16);
              const data = ctx.getImageData(0, 0, 16, 16).data;
              let rSum = 0;
              let gSum = 0;
              let bSum = 0;
              let count = 0;
              for (let i = 0; i < data.length; i += 4) {
                rSum += data[i];
                gSum += data[i + 1];
                bSum += data[i + 2];
                count += 1;
              }
              const r = Math.round(rSum / count);
              const g = Math.round(gSum / count);
              const b = Math.round(bSum / count);
              const { hue, sat, light } = rgbToHslHue(r, g, b);
              // Put monochrome/grayscale covers cleanly at the end of the spectrum sorted by lightness
              const sortKey = sat < 0.14 ? 400 + light * 100 : hue;
              const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
              next[a.key] = { sortKey, hex };
            } catch {
              next[a.key] = { sortKey: 999, hex: '#1e293b' };
            }
            resolve();
          };
          img.onerror = () => {
            next[a.key] = { sortKey: 999, hex: '#1e293b' };
            resolve();
          };
          img.src = a.coverUrl;
        });
      }
      if (!cancelled) setHues(next);
    };

    void extract();
    return () => {
      cancelled = true;
    };
  }, [albums]);

  const filteredAlbums = useMemo(() => {
    const base =
      moodFilter === 'All'
        ? albums
        : albums.filter((a) =>
            a.moods.some((m) => m.toLowerCase() === moodFilter.toLowerCase())
          );

    const copy = [...base];
    if (sortMode === 'color') {
      copy.sort((a, b) => (hues[a.key]?.sortKey ?? 999) - (hues[b.key]?.sortKey ?? 999));
    } else if (sortMode === 'liked') {
      copy.sort((a, b) => b.likedCount - a.likedCount);
    } else if (sortMode === 'newest') {
      copy.sort((a, b) => (b.year || 0) - (a.year || 0));
    } else if (sortMode === 'oldest') {
      copy.sort((a, b) => (a.year || 9999) - (b.year || 9999));
    }
    return copy;
  }, [albums, hues, moodFilter, sortMode]);

  useEffect(() => {
    if (activeIndex >= filteredAlbums.length) setActiveIndex(0);
  }, [filteredAlbums.length, activeIndex]);

  const activeAlbum = filteredAlbums[activeIndex] || null;
  const isSpinning = Boolean(activeAlbum && playingTrackKey === activeAlbum.key);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingTrackKey(null);
    setAudioProgress(0);
  }, []);

  useEffect(() => stopAudio, [stopAudio]);

  const toggleSpin = async (album: VinylAlbumEntry) => {
    if (playingTrackKey === album.key) {
      stopAudio();
      return;
    }
    stopAudio();
    setLoadingPreview(true);
    try {
      const res = await api.getTriagePreview(album.artist, album.representativeTrack.name);
      if (!res.previewUrl) return;
      const audio = new Audio(res.previewUrl);
      audio.volume = 0.72;
      audio.ontimeupdate = () => {
        if (audio.duration > 0) {
          setAudioProgress(Math.min(100, (audio.currentTime / audio.duration) * 100));
        }
      };
      audio.onended = () => {
        setPlayingTrackKey(null);
        setAudioProgress(0);
      };
      audioRef.current = audio;
      await audio.play();
      setPlayingTrackKey(album.key);
    } catch {
      setPlayingTrackKey(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  // Keyboard navigation in Crate mode
  useEffect(() => {
    if (viewMode !== 'crate') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight') {
        setActiveIndex((i) => Math.min(filteredAlbums.length - 1, i + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode, filteredAlbums.length]);

  if (loading) {
    return (
      <div className="flex h-[520px] items-center justify-center rounded-2xl border border-slate-800 bg-[#131822] text-sm text-slate-400">
        Stacking your vinyl crate &amp; analyzing cover art spectrum...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#131822] p-3.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('crate')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
              viewMode === 'crate'
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Disc3 className="h-3.5 w-3.5" />
            3D Vinyl Crate
          </button>
          <button
            type="button"
            onClick={() => setViewMode('mosaic')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
              viewMode === 'mosaic'
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5" />
            Color Mosaic Wall ({filteredAlbums.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-800 bg-[#0B0E14] p-1">
            {(
              [
                { id: 'color', label: 'Rainbow' },
                { id: 'liked', label: 'Most Liked' },
                { id: 'newest', label: 'Newest' },
                { id: 'oldest', label: 'Oldest' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSortMode(s.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                  sortMode === s.id
                    ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <select
            value={moodFilter}
            onChange={(e) => setMoodFilter(e.target.value)}
            className="rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            {MOOD_FILTERS.map((m) => (
              <option key={m} value={m}>
                Mood: {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* View 1: 3D Flipping Vinyl Crate & Spinning Turntable */}
      {viewMode === 'crate' && activeAlbum && (
        <div className="rounded-3xl border border-slate-800 bg-gradient-to-b from-[#131822] to-[#090C12] p-6 sm:p-8 space-y-8 overflow-hidden">
          {/* Featured Sleeve + Sliding Spinning Vinyl Disc */}
          <div className="flex flex-col items-center justify-center gap-8 lg:flex-row">
            <div className="relative flex items-center justify-center py-4 pr-16 sm:pr-24">
              {/* Vinyl Record Sliding Out Behind Sleeve */}
              <div
                onClick={() => void toggleSpin(activeAlbum)}
                title="Click vinyl to spin 30s preview"
                className={`absolute left-28 sm:left-36 h-56 w-56 sm:h-64 sm:w-64 rounded-full border border-slate-700/80 shadow-2xl transition-all duration-500 cursor-pointer flex items-center justify-center ${
                  isSpinning ? 'translate-x-10 animate-[spin_4s_linear_infinite]' : 'translate-x-2 hover:translate-x-6'
                }`}
                style={{
                  background:
                    'repeating-radial-gradient(circle at center, #0b0d12 0px, #0b0d12 3px, #161b26 4px, #0b0d12 5px)',
                }}
              >
                <div className="h-20 w-20 sm:h-24 sm:w-24 overflow-hidden rounded-full border-4 border-slate-900 shadow-inner">
                  <img
                    src={activeAlbum.coverUrl}
                    alt={activeAlbum.albumName}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="absolute h-3 w-3 rounded-full bg-[#090C12] border border-slate-600" />
              </div>

              {/* Front Album Sleeve */}
              <div className="relative z-10 h-60 w-60 sm:h-68 sm:w-68 overflow-hidden rounded-2xl border border-white/15 bg-[#0B0E14] shadow-[0_20px_60px_rgba(0,0,0,0.75)]">
                <img
                  src={activeAlbum.coverUrl}
                  alt={activeAlbum.albumName}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => void toggleSpin(activeAlbum)}
                  disabled={loadingPreview}
                  className="absolute bottom-3 right-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-xl transition hover:scale-105 hover:bg-emerald-400 cursor-pointer"
                >
                  {isSpinning ? (
                    <Pause className="h-5 w-5 fill-current" />
                  ) : (
                    <Play className="h-5 w-5 translate-x-0.5 fill-current" />
                  )}
                </button>
              </div>
            </div>

            {/* Album Sleeve Liner Notes */}
            <div className="w-full max-w-md space-y-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-emerald-400 font-semibold">
                  <Palette className="h-3.5 w-3.5" />
                  Record {activeIndex + 1} of {filteredAlbums.length}
                  {activeAlbum.year ? ` • ${activeAlbum.year}` : ''}
                </div>
                <h2 className="mt-1 text-2xl font-bold text-white">{activeAlbum.albumName}</h2>
                <p className="text-sm font-medium text-slate-300">{activeAlbum.artist}</p>
              </div>

              {isSpinning && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-150"
                      style={{ width: `${audioProgress}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-emerald-300">
                    Spinning preview: {activeAlbum.representativeTrack.name}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {activeAlbum.genres.map((g) => (
                  <span
                    key={g}
                    className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"
                  >
                    {g}
                  </span>
                ))}
                {activeAlbum.subgenres.map((sg) => (
                  <span
                    key={sg}
                    className="rounded-md border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[11px] font-medium text-teal-300"
                  >
                    {sg}
                  </span>
                ))}
                {activeAlbum.moods.map((m) => (
                  <span
                    key={m}
                    className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300"
                  >
                    {m}
                  </span>
                ))}
                {activeAlbum.vibes.map((v) => (
                  <span
                    key={v}
                    className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300"
                  >
                    {v}
                  </span>
                ))}
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3 space-y-1.5 max-h-36 overflow-y-auto">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Your Liked Tracks on This Record ({activeAlbum.likedCount})
                </div>
                {activeAlbum.tracks.map((tr) => (
                  <a
                    key={tr.id}
                    href={tr.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between text-xs text-slate-300 hover:text-emerald-300"
                  >
                    <span className="truncate flex items-center gap-1.5">
                      <Music className="h-3 w-3 text-slate-500 shrink-0" />
                      {tr.name}
                    </span>
                    <ExternalLink className="h-3 w-3 opacity-50 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* 3D Flipping Crate Shelf Strip */}
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              className="rounded-xl border border-slate-800 bg-[#0B0E14] p-2.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 overflow-x-auto py-2 px-1 max-w-2xl">
              {filteredAlbums
                .slice(Math.max(0, activeIndex - 4), Math.min(filteredAlbums.length, activeIndex + 5))
                .map((alb) => {
                  const realIdx = filteredAlbums.indexOf(alb);
                  const isCurrent = realIdx === activeIndex;
                  return (
                    <button
                      key={alb.key}
                      type="button"
                      onClick={() => setActiveIndex(realIdx)}
                      title={`${alb.albumName} — ${alb.artist}`}
                      className={`shrink-0 overflow-hidden rounded-xl border transition-all duration-200 cursor-pointer ${
                        isCurrent
                          ? 'h-20 w-20 border-emerald-400 scale-105 shadow-lg shadow-emerald-500/20'
                          : 'h-14 w-14 border-slate-800 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={alb.coverUrl}
                        alt={alb.albumName}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
            </div>

            <button
              type="button"
              disabled={activeIndex >= filteredAlbums.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(filteredAlbums.length - 1, i + 1))}
              className="rounded-xl border border-slate-800 bg-[#0B0E14] p-2.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* View 2: Color-Sorted Album Art Mosaic Wall */}
      {viewMode === 'mosaic' && (
        <div className="rounded-2xl border border-slate-800 bg-[#0B0E14] p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Click any album cover to pull it onto the Vinyl Turntable &amp; spin its 30s preview.
            </span>
            {sortMode === 'color' && (
              <span className="text-[11px] text-emerald-300">
                Sorted by dominant cover-art HSL spectrum
              </span>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
            {filteredAlbums.map((alb, idx) => (
              <button
                key={alb.key}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setViewMode('crate');
                  void toggleSpin(alb);
                }}
                title={`${alb.albumName} — ${alb.artist} (${alb.likedCount} liked)`}
                className="group relative aspect-square overflow-hidden rounded-lg border border-white/5 bg-slate-900 transition hover:z-10 hover:scale-110 hover:border-emerald-400 hover:shadow-xl cursor-pointer"
              >
                <img
                  src={alb.coverUrl}
                  alt={alb.albumName}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/85 via-black/20 to-transparent p-1.5 opacity-0 transition group-hover:opacity-100 text-left">
                  <div className="truncate text-[10px] font-semibold text-white">
                    {alb.albumName}
                  </div>
                  <div className="truncate text-[9px] text-emerald-300">{alb.artist}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
