import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpDown,
  Columns3,
  ExternalLink,
  Music,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { api, formatDuration, type LibraryResponse, type LibraryTrack } from '../lib/api';
import { TagLegend } from '../components/TagLegend';
import { useTheme } from '../lib/theme';

const MOOD_OPTIONS = ['Beats', 'Chill', 'High Energy', 'Moody', 'Party', 'Upbeat'];

interface LibraryColumns {
  tags: boolean;
  sonicDna: boolean;
  valenceArousal: boolean;
  decadeOrigin: boolean;
  plays: boolean;
  addedAt: boolean;
  duration: boolean;
}

const DEFAULT_COLS: LibraryColumns = {
  tags: true,
  sonicDna: true,
  valenceArousal: false,
  decadeOrigin: true,
  plays: true,
  addedAt: false,
  duration: true,
};

export function Library() {
  const { uiMode } = useTheme();
  const isSimple = uiMode === 'simple';
  const [q, setQ] = useState('');
  const [decade, setDecade] = useState('');
  const [mood, setMood] = useState('');
  const [nationality, setNationality] = useState('');
  const [enrichedFilter, setEnrichedFilter] = useState('');
  const [orphansOnly, setOrphansOnly] = useState(false);
  const [sort, setSort] = useState('added_desc');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<LibraryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [enrichingId, setEnrichingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewCacheRef = useRef<Map<string, string | null>>(new Map());

  useEffect(() => {
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const toggleTrackPreview = async (t: LibraryTrack) => {
    if (playingId === t.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    let url = previewCacheRef.current.get(t.id);
    if (url === undefined) {
      setLoadingPreviewId(t.id);
      try {
        const res = await api.getTriagePreview(t.primaryArtist, t.name);
        url = res.previewUrl || null;
        previewCacheRef.current.set(t.id, url);
      } catch {
        url = null;
      } finally {
        setLoadingPreviewId(null);
      }
    }
    if (!url) return;
    const audio = new Audio(url);
    audio.volume = 0.7;
    audio.onended = () => setPlayingId(null);
    audioRef.current = audio;
    audio.play().then(() => setPlayingId(t.id)).catch(() => setPlayingId(null));
  };
  const [colsMenuOpen, setColsMenuOpen] = useState(false);
  const [compactRows, setCompactRows] = useState<boolean>(
    () => localStorage.getItem('spotilike_lib_compact') === '1'
  );
  const [cols, setCols] = useState<LibraryColumns>(() => {
    try {
      const saved = localStorage.getItem('spotilike_lib_cols');
      if (saved) return { ...DEFAULT_COLS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_COLS;
  });

  const toggleCol = (key: keyof LibraryColumns) => {
    setCols((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem('spotilike_lib_cols', JSON.stringify(next));
      return next;
    });
  };

  const toggleCompact = () => {
    setCompactRows((prev) => {
      const next = !prev;
      localStorage.setItem('spotilike_lib_compact', next ? '1' : '0');
      return next;
    });
  };

  const toggleHeaderSort = (descKey: string, ascKey: string) => {
    setSort((prev) => (prev === descKey ? ascKey : descKey));
    setPage(1);
  };

  const showCols: LibraryColumns = isSimple
    ? {
        tags: true,
        sonicDna: false,
        valenceArousal: false,
        decadeOrigin: true,
        plays: false,
        addedAt: true,
        duration: true,
      }
    : cols;

  // Manual tag editor modal state
  const [editingTrack, setEditingTrack] = useState<LibraryTrack | null>(null);
  const [editGenres, setEditGenres] = useState('');
  const [editSubgenres, setEditSubgenres] = useState('');
  const [editMoods, setEditMoods] = useState('');
  const [editVibes, setEditVibes] = useState('');
  const [editNationality, setEditNationality] = useState('');
  const [savingTags, setSavingTags] = useState(false);

  const loadLibrary = () => {
    setLoading(true);
    api
      .getLibrary({
        q,
        decade,
        mood,
        nationality,
        enriched: enrichedFilter,
        orphans: orphansOnly,
        sort,
        page,
        limit: 25,
      })
      .then(setData)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const timer = setTimeout(loadLibrary, 150);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, decade, mood, nationality, enrichedFilter, orphansOnly, sort, page]);

  const openEditor = (track: LibraryTrack) => {
    setEditingTrack(track);
    setEditGenres(track.genres.join(', '));
    setEditSubgenres(track.subgenres.join(', '));
    setEditMoods(track.moods.join(', '));
    setEditVibes(track.vibes.join(', '));
    setEditNationality(track.nationality || '');
  };

  const splitCsv = (val: string) =>
    val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSaveTags = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrack) return;
    setSavingTags(true);
    try {
      const res = await api.updateTrackTags(editingTrack.id, {
        genres: splitCsv(editGenres),
        subgenres: splitCsv(editSubgenres),
        moods: splitCsv(editMoods),
        vibes: splitCsv(editVibes),
        nationality: editNationality.trim() || null,
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((t) => (t.id === res.track.id ? res.track : t)),
            }
          : prev
      );
      setEditingTrack(null);
    } finally {
      setSavingTags(false);
    }
  };

  const handleReEnrich = async (trackId: string) => {
    setEnrichingId(trackId);
    try {
      const res = await api.enrichSingleTrack(trackId);
      setData((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((t) => (t.id === res.track.id ? res.track : t)),
            }
          : prev
      );
    } finally {
      setEnrichingId(null);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {isSimple ? 'Liked Songs' : 'Liked Songs Library'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {data ? `${data.total.toLocaleString()} matching tracks` : 'Loading your synced tracks...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isSimple && <TagLegend />}
          {!isSimple && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setColsMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#131822] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-slate-700 hover:text-white cursor-pointer"
            >
              <Columns3 className="h-3.5 w-3.5 text-sky-400" />
              Columns
            </button>
            {colsMenuOpen && (
              <div className="absolute right-0 top-9 z-40 w-56 rounded-2xl border border-slate-700/80 bg-[#131822] p-3 shadow-2xl space-y-2 text-xs">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>Visible Columns</span>
                  <button
                    type="button"
                    onClick={() => setColsMenuOpen(false)}
                    className="text-slate-500 hover:text-white cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                {(
                  [
                    ['tags', 'Enriched Tags'],
                    ['sonicDna', 'BPM & Camelot Key'],
                    ['valenceArousal', 'Valence & Arousal'],
                    ['decadeOrigin', 'Decade & Origin'],
                    ['plays', 'Play Count'],
                    ['addedAt', 'Date Liked'],
                    ['duration', 'Duration'],
                  ] as Array<[keyof LibraryColumns, string]>
                ).map(([k, label]) => (
                  <label key={k} className="flex items-center justify-between cursor-pointer text-slate-300">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={cols[k]}
                      onChange={() => toggleCol(k)}
                      className="accent-emerald-500"
                    />
                  </label>
                ))}
                <div className="border-t border-slate-800 pt-2">
                  <label className="flex items-center justify-between cursor-pointer text-slate-300">
                    <span>Compact Rows</span>
                    <input
                      type="checkbox"
                      checked={compactRows}
                      onChange={toggleCompact}
                      className="accent-sky-400"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search track, artist, genre, mood..."
              className="w-64 rounded-xl border border-slate-800 bg-[#131822] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <select
            value={mood}
            onChange={(e) => {
              setMood(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-800 bg-[#131822] px-3 py-2 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="">All Moods</option>
            {MOOD_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          {data && data.nationalities.length > 0 && (
            <select
              value={nationality}
              onChange={(e) => {
                setNationality(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-800 bg-[#131822] px-3 py-2 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
            >
              <option value="">All Nationalities</option>
              {data.nationalities.map((n) => (
                <option key={n.nationality} value={n.nationality}>
                  {n.nationality} ({n.count})
                </option>
              ))}
            </select>
          )}

          <select
            value={enrichedFilter}
            onChange={(e) => {
              setEnrichedFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-800 bg-[#131822] px-3 py-2 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="">All Status</option>
            <option value="enriched">Enriched</option>
            <option value="pending">Pending Enrichment</option>
          </select>

          {!isSimple && (
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#131822] px-3 py-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={orphansOnly}
                onChange={(e) => {
                  setOrphansOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-amber-400"
              />
              Orphan Likes Only
            </label>
          )}

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-800 bg-[#131822] px-3 py-2 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="added_desc">Recently Liked</option>
            <option value="added_asc">Oldest Liked</option>
            {!isSimple && <option value="plays_desc">Most Played</option>}
            {!isSimple && <option value="plays_asc">Least Played</option>}
            {!isSimple && <option value="bpm_desc">BPM (Fastest)</option>}
            {!isSimple && <option value="bpm_asc">BPM (Slowest)</option>}
            {!isSimple && <option value="arousal_desc">Energy / Arousal (Highest)</option>}
            {!isSimple && <option value="arousal_asc">Energy / Arousal (Calmest)</option>}
            {!isSimple && <option value="valence_desc">Mood Valence (Brightest)</option>}
            {!isSimple && <option value="valence_asc">Mood Valence (Darkest)</option>}
            <option value="year_desc">Release Year (Newest)</option>
            <option value="year_asc">Release Year (Oldest)</option>
            <option value="title_asc">Title (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Decade Filter Pills */}
      {data && data.decades.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDecade('');
              setPage(1);
            }}
            className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
              decade === ''
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-slate-800 bg-[#131822] text-slate-300 hover:border-slate-700'
            }`}
          >
            All Decades
          </button>
          {data.decades.map((d) => (
            <button
              key={d.decade}
              type="button"
              onClick={() => {
                setDecade(d.decade === decade ? '' : d.decade);
                setPage(1);
              }}
              className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                decade === d.decade
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-slate-800 bg-[#131822] text-slate-300 hover:border-slate-700'
              }`}
            >
              {d.decade} <span className="opacity-65">({d.count})</span>
            </button>
          ))}
        </div>
      )}

      {/* Track Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-800/90 bg-[#131822]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-[#0F141E] text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleHeaderSort('title_asc', 'added_desc')}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer uppercase"
                  >
                    Track <ArrowUpDown className="h-3 w-3 opacity-60" />
                  </button>
                </th>
                {showCols.tags && <th className="px-4 py-3">{isSimple ? 'Tags' : 'Enriched Tags'}</th>}
                {showCols.sonicDna && (
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleHeaderSort('bpm_desc', 'bpm_asc')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer uppercase"
                    >
                      BPM / Key <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                )}
                {showCols.valenceArousal && (
                  <th className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => toggleHeaderSort('arousal_desc', 'arousal_asc')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer uppercase"
                    >
                      Valence / Energy <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                )}
                {showCols.decadeOrigin && (
                  <th className="hidden sm:table-cell px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleHeaderSort('year_desc', 'year_asc')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer uppercase"
                    >
                      Era / Origin <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                )}
                {showCols.plays && (
                  <th className="hidden md:table-cell px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleHeaderSort('plays_desc', 'plays_asc')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer uppercase"
                    >
                      Plays <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                )}
                {showCols.addedAt && (
                  <th className="hidden lg:table-cell px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleHeaderSort('added_desc', 'added_asc')}
                      className="inline-flex items-center gap-1 hover:text-white cursor-pointer uppercase"
                    >
                      Liked <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                )}
                {showCols.duration && (
                  <th className="hidden md:table-cell px-4 py-3 text-right">Time</th>
                )}
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading && !data ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-500">
                    Loading library...
                  </td>
                </tr>
              ) : data && data.items.length > 0 ? (
                data.items.map((t) => (
                  <tr key={t.id} className="transition hover:bg-slate-800/30">
                    <td className={`px-4 ${compactRows ? 'py-1.5' : 'py-3'}`}>
                      <div className="flex items-center gap-3">
                        {t.albumImageUrl ? (
                          <img
                            src={t.albumImageUrl}
                            alt={t.albumName}
                            className={`${compactRows ? 'h-8 w-8' : 'h-10 w-10'} shrink-0 rounded-lg object-cover`}
                          />
                        ) : (
                          <div className={`flex ${compactRows ? 'h-8 w-8' : 'h-10 w-10'} shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-500`}>
                            <Music className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <a
                            href={t.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 font-medium text-white hover:text-emerald-400"
                          >
                            <span className="truncate max-w-[200px] sm:max-w-[260px]">{t.name}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-50" />
                          </a>
                          <div className="truncate text-xs text-slate-400 max-w-[260px]">
                            {isSimple ? (
                              t.artists.map((a) => a.name).join(', ') || t.primaryArtist
                            ) : (
                              <>
                                <Link
                                  to={`/discover?tab=explore&kind=artist&q=${encodeURIComponent(t.primaryArtist)}`}
                                  title={`Explore ${t.primaryArtist} in Similarity Web`}
                                  className="hover:text-emerald-400 hover:underline"
                                >
                                  {t.primaryArtist}
                                </Link>
                                {t.albumName && (
                                  <>
                                    {' · '}
                                    <Link
                                      to={`/discover?tab=explore&kind=album&q=${encodeURIComponent(t.albumName)}&artist=${encodeURIComponent(t.primaryArtist)}`}
                                      title={`Explore album "${t.albumName}" in Similarity Web`}
                                      className="text-slate-500 hover:text-violet-300 hover:underline"
                                    >
                                      {t.albumName}
                                    </Link>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {showCols.tags && (
                    <td className={`px-4 ${compactRows ? 'py-1.5' : 'py-3'}`}>
                      <div className="flex flex-wrap gap-1.5 max-w-sm">
                        {t.genres.slice(0, isSimple ? 2 : 3).map((g) => (
                          <span
                            key={g}
                            className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"
                          >
                            {g}
                          </span>
                        ))}
                        {!isSimple &&
                          t.subgenres.slice(0, 2).map((sg) => (
                            <span
                              key={sg}
                              className="rounded-md border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 text-[11px] font-medium text-teal-300"
                            >
                              {sg}
                            </span>
                          ))}
                        {t.moods.slice(0, 2).map((m) => (
                          <span
                            key={m}
                            className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300"
                          >
                            {m}
                          </span>
                        ))}
                        {!isSimple &&
                          t.vibes.slice(0, 3).map((v) => (
                            <span
                              key={v}
                              className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-300"
                            >
                              {v}
                            </span>
                          ))}
                        {!t.enrichedAt && t.genres.length === 0 && t.moods.length === 0 && (
                          <span className="text-[11px] text-slate-500 italic">Pending enrichment</span>
                        )}
                      </div>
                    </td>
                    )}

                    {showCols.sonicDna && (
                      <td className={`px-3 ${compactRows ? 'py-1.5' : 'py-3'} whitespace-nowrap`}>
                        {t.bpm ? (
                          <span
                            title={`Valence: ${t.valence ?? '?'} · Arousal: ${t.arousal ?? '?'} · ${
                              t.aiMeasured ? 'AI-Measured' : 'Estimated'
                            }`}
                            className="rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 font-mono text-[11px] text-purple-300"
                          >
                            {Math.round(t.bpm)} BPM{t.camelotKey ? ` · ${t.camelotKey}` : ''}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-600">—</span>
                        )}
                      </td>
                    )}

                    {showCols.valenceArousal && (
                      <td className={`px-3 ${compactRows ? 'py-1.5' : 'py-3'} whitespace-nowrap font-mono text-[11px] text-slate-300`}>
                        V {t.valence ?? '—'} · E {t.arousal ?? '—'}
                      </td>
                    )}

                    {showCols.decadeOrigin && (
                    <td className={`hidden sm:table-cell px-4 ${compactRows ? 'py-1.5' : 'py-3'}`}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {t.decade && (
                          <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-xs text-slate-300">
                            {t.decade}
                          </span>
                        )}
                        {t.nationality && (
                          <span className="rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-xs text-slate-300">
                            {t.nationality}
                          </span>
                        )}
                      </div>
                    </td>
                    )}

                    {showCols.plays && (
                    <td className={`hidden md:table-cell px-4 ${compactRows ? 'py-1.5' : 'py-3'} text-right font-mono text-xs text-emerald-300`}>
                      {t.playCount > 0 ? t.playCount : <span className="text-slate-600">0</span>}
                    </td>
                    )}

                    {showCols.addedAt && (
                    <td className={`hidden lg:table-cell px-4 ${compactRows ? 'py-1.5' : 'py-3'} text-right font-mono text-[11px] text-slate-400 whitespace-nowrap`}>
                      {t.addedAt ? new Date(t.addedAt).toLocaleDateString() : '—'}
                    </td>
                    )}

                    {showCols.duration && (
                    <td className={`hidden md:table-cell px-4 ${compactRows ? 'py-1.5' : 'py-3'} text-right font-mono text-xs text-slate-400`}>
                      {formatDuration(t.durationMs)}
                    </td>
                    )}

                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title={playingId === t.id ? 'Stop 30s preview' : 'Play 30s song preview'}
                          disabled={loadingPreviewId === t.id}
                          onClick={() => void toggleTrackPreview(t)}
                          className={`rounded-lg p-1.5 transition cursor-pointer ${
                            playingId === t.id
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'text-slate-400 hover:bg-slate-800 hover:text-emerald-400'
                          }`}
                        >
                          {loadingPreviewId === t.id ? (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                          ) : playingId === t.id ? (
                            <Pause className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          title="Edit tags manually"
                          onClick={() => openEditor(t)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Re-enrich track"
                          disabled={enrichingId === t.id}
                          onClick={() => handleReEnrich(t.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-300 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${enrichingId === t.id ? 'animate-spin text-amber-400' : ''}`}
                          />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-500">
                    No matching tracks found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {data && data.total > data.limit && (
          <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-800 px-3 py-1.5 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-800 px-3 py-1.5 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit Tags Modal */}
      {editingTrack && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#131822] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-emerald-400" />
                  Edit Track Tags
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {editingTrack.primaryArtist} — {editingTrack.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTrack(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTags} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Genres (comma-separated)
                </label>
                <input
                  type="text"
                  value={editGenres}
                  onChange={(e) => setEditGenres(e.target.value)}
                  placeholder="Rock, Metal, Indie"
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Subgenres (comma-separated)
                </label>
                <input
                  type="text"
                  value={editSubgenres}
                  onChange={(e) => setEditSubgenres(e.target.value)}
                  placeholder="Thrash Metal, Post-Punk"
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Moods (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={editMoods}
                    onChange={(e) => setEditMoods(e.target.value)}
                    placeholder="High Energy, Moody"
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">Nationality</label>
                  <input
                    type="text"
                    value={editNationality}
                    onChange={(e) => setEditNationality(e.target.value)}
                    placeholder="American, British, Australian..."
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Custom Vibes (comma-separated)
                </label>
                <input
                  type="text"
                  value={editVibes}
                  onChange={(e) => setEditVibes(e.target.value)}
                  placeholder="Late Night Drive, Gym PR, Road Trip"
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTrack(null)}
                  className="rounded-xl border border-slate-800 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTags}
                  className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                >
                  {savingTags ? 'Saving...' : 'Save Manual Tags'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
