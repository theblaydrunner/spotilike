import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Filter,
  Music,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  api,
  type AppStatus,
  type ComboConditionField,
  type ComboRuleGroup,
  type DryRunPreviewResponse,
  type PlaylistCurationFilters,
  type PlaylistSortMode,
} from '../lib/api';

interface BuilderProps {
  status: AppStatus | null;
  refreshStatus: () => Promise<void>;
}

const FIELD_OPTIONS: Array<{ value: ComboConditionField; label: string; placeholder: string }> = [
  { value: 'genre', label: 'Genre / Subgenre', placeholder: 'e.g. Rock, Metal, Hip Hop' },
  { value: 'mood', label: 'Mood', placeholder: 'e.g. High Energy, Chill, Moody' },
  { value: 'decade', label: 'Decade', placeholder: 'e.g. 2000s, 1990s, 1980s' },
  { value: 'nationality', label: 'Nationality', placeholder: 'e.g. American, Australian, British' },
  { value: 'artist', label: 'Artist Contains', placeholder: 'e.g. Metallica, Avenged Sevenfold' },
  { value: 'liked_year', label: 'Liked Year', placeholder: 'e.g. 2026' },
  { value: 'vibe', label: 'Custom AI Vibe', placeholder: 'e.g. Gym PR, Late Night Drive' },
  { value: 'min_plays', label: 'Min Play Count', placeholder: 'e.g. 5, 15, 50' },
  { value: 'max_plays', label: 'Max Play Count', placeholder: 'e.g. 0, 2' },
];

export function Builder({ status, refreshStatus }: BuilderProps) {
  const navigate = useNavigate();

  const [name, setName] = useState('2000s Rock & Metal Mix');
  const [description, setDescription] = useState('');
  const [unlikeSync, setUnlikeSync] = useState(false);
  const [groups, setGroups] = useState<ComboRuleGroup[]>([
    {
      conditions: [
        { field: 'genre', value: 'Rock' },
        { field: 'decade', value: '2000s' },
      ],
    },
    {
      conditions: [
        { field: 'genre', value: 'Metal' },
        { field: 'decade', value: '2000s' },
      ],
    },
  ]);

  const [filters, setFilters] = useState<PlaylistCurationFilters>({
    dedupAlternateVersions: true,
    excludeLive: true,
    excludeAcoustic: false,
    excludeRemix: false,
    excludeSkits: true,
    maxTracksPerArtist: null,
    sortMode: 'interleave_artists',
  });

  const [preview, setPreview] = useState<DryRunPreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Debounced live dry-run preview
  useEffect(() => {
    const timer = setTimeout(() => {
      setPreviewLoading(true);
      api
        .previewPlaylistRule({
          rule: { category: 'combination', groups },
          filters,
          sampleLimit: 30,
        })
        .then(setPreview)
        .catch(() => {})
        .finally(() => setPreviewLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [groups, filters]);

  const addGroup = () => {
    setGroups((prev) => [...prev, { conditions: [{ field: 'genre', value: '' }] }]);
  };

  const removeGroup = (gIdx: number) => {
    setGroups((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== gIdx) : prev));
  };

  const addCondition = (gIdx: number) => {
    setGroups((prev) =>
      prev.map((g, i) =>
        i === gIdx ? { ...g, conditions: [...g.conditions, { field: 'decade', value: '' }] } : g
      )
    );
  };

  const removeCondition = (gIdx: number, cIdx: number) => {
    setGroups((prev) =>
      prev.map((g, i) => {
        if (i !== gIdx) return g;
        if (g.conditions.length <= 1) return g;
        return { ...g, conditions: g.conditions.filter((_, ci) => ci !== cIdx) };
      })
    );
  };

  const updateCondition = (
    gIdx: number,
    cIdx: number,
    patch: Partial<{ field: ComboConditionField; value: string; negate: boolean }>
  ) => {
    setGroups((prev) =>
      prev.map((g, i) =>
        i === gIdx
          ? {
              ...g,
              conditions: g.conditions.map((c, ci) => (ci === cIdx ? { ...c, ...patch } : c)),
            }
          : g
      )
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Please enter a playlist name.');
      return;
    }
    setCreating(true);
    try {
      await api.createPlaylist({
        name: name.trim(),
        description: description.trim() || 'Custom combination rule playlist managed by Spotilike.',
        rule: { category: 'combination', groups },
        filters,
        unlikeSync,
        refreshCadence: 'live',
        syncNow: Boolean(status?.spotifyConnected),
      });
      await refreshStatus();
      navigate('/playlists');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create playlist');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Combination Rule Builder</h1>
        <p className="mt-1 text-sm text-slate-400">
          Mix AND / OR rules, auto-deduplicate alternate editions, cap tracks per artist, and dry-run
          preview live before pushing to Spotify.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>{error}</div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: Rule & Curation Editor */}
        <form onSubmit={handleCreate} className="space-y-6 lg:col-span-3">
          {/* Name & Description */}
          <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-300">Playlist Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="My Custom Smart Playlist"
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Auto-managed by Spotilike"
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* AND / OR Groups */}
          <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4 text-emerald-400" />
                Songs in this playlist must match...
              </div>
              <button
                type="button"
                onClick={addGroup}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/20 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add OR Group
              </button>
            </div>

            <div className="space-y-3">
              {groups.map((group, gIdx) => (
                <div key={gIdx} className="space-y-3">
                  {gIdx > 0 && (
                    <div className="flex items-center gap-3">
                      <div className="h-px flex-1 bg-slate-800" />
                      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        OR
                      </span>
                      <div className="h-px flex-1 bg-slate-800" />
                    </div>
                  )}

                  <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-500">
                      <span>Match ALL of these (AND)</span>
                      {groups.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeGroup(gIdx)}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          Remove group
                        </button>
                      )}
                    </div>

                    {group.conditions.map((cond, cIdx) => {
                      const fieldMeta =
                        FIELD_OPTIONS.find((f) => f.value === cond.field) || FIELD_OPTIONS[0];
                      return (
                        <div key={cIdx} className="flex flex-wrap items-center gap-2">
                          <select
                            value={cond.field}
                            onChange={(e) =>
                              updateCondition(gIdx, cIdx, {
                                field: e.target.value as ComboConditionField,
                              })
                            }
                            className="rounded-lg border border-slate-800 bg-[#131822] px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
                          >
                            {FIELD_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              updateCondition(gIdx, cIdx, { negate: !cond.negate })
                            }
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                              cond.negate
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            }`}
                          >
                            {cond.negate ? 'IS NOT' : 'IS'}
                          </button>

                          <input
                            type="text"
                            value={cond.value}
                            onChange={(e) =>
                              updateCondition(gIdx, cIdx, { value: e.target.value })
                            }
                            placeholder={fieldMeta.placeholder}
                            className="min-w-[160px] flex-1 rounded-lg border border-slate-800 bg-[#131822] px-3 py-1.5 text-xs text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
                          />

                          {group.conditions.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeCondition(gIdx, cIdx)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => addCondition(gIdx)}
                      className="inline-flex items-center gap-1 pt-1 text-xs font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add AND condition
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Curation Filters & Dedup */}
          <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <SlidersHorizontal className="h-4 w-4 text-sky-400" />
              Curation, Dedup & Flow Controls
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-xs cursor-pointer">
                <span className="text-slate-200">Auto-Dedup Alternate Versions</span>
                <input
                  type="checkbox"
                  checked={Boolean(filters.dedupAlternateVersions)}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, dedupAlternateVersions: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-xs cursor-pointer">
                <span className="text-slate-200">Exclude Live Recordings</span>
                <input
                  type="checkbox"
                  checked={Boolean(filters.excludeLive)}
                  onChange={(e) => setFilters((f) => ({ ...f, excludeLive: e.target.checked }))}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-xs cursor-pointer">
                <span className="text-slate-200">Exclude Acoustic / Demos</span>
                <input
                  type="checkbox"
                  checked={Boolean(filters.excludeAcoustic)}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, excludeAcoustic: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-xs cursor-pointer">
                <span className="text-slate-200">Exclude Remixes</span>
                <input
                  type="checkbox"
                  checked={Boolean(filters.excludeRemix)}
                  onChange={(e) => setFilters((f) => ({ ...f, excludeRemix: e.target.checked }))}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-xs cursor-pointer">
                <span className="text-slate-200">Exclude Skits (&lt; 90s)</span>
                <input
                  type="checkbox"
                  checked={Boolean(filters.excludeSkits)}
                  onChange={(e) => setFilters((f) => ({ ...f, excludeSkits: e.target.checked }))}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
              <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-xs cursor-pointer">
                <span className="text-slate-200">True Unlike Sync</span>
                <input
                  type="checkbox"
                  checked={unlikeSync}
                  onChange={(e) => setUnlikeSync(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Dedup Edition Priority
                </label>
                <select
                  value={filters.dedupPreference || 'officialness'}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      dedupPreference: e.target.value as 'officialness' | 'most_played',
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white focus:border-emerald-500/60 focus:outline-none"
                >
                  <option value="officialness">Original Studio Album</option>
                  <option value="most_played">Most Played by Me</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Max Songs Per Artist
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={filters.maxTracksPerArtist ?? ''}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      maxTracksPerArtist: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  placeholder="Unlimited"
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">Sort / Flow Order</label>
                <select
                  value={filters.sortMode || 'added_desc'}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, sortMode: e.target.value as PlaylistSortMode }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white focus:border-emerald-500/60 focus:outline-none"
                >
                  <option value="interleave_artists">Interleaved Artists (Best Flow)</option>
                  <option value="smart_shuffle">True Smart Shuffle (Anti-Fatigue)</option>
                  <option value="energy_ramp">Energy Ramp-Up (Warm-Up → Peak)</option>
                  <option value="energy_bell">Energy Bell Curve (Warm-Up → Peak → Cool-Down)</option>
                  <option value="plays_desc">Most Played First</option>
                  <option value="plays_asc">Least Played First</option>
                  <option value="added_desc">Recently Liked</option>
                  <option value="added_asc">Oldest Liked</option>
                  <option value="year_desc">Release Year (Newest)</option>
                  <option value="year_asc">Release Year (Oldest)</option>
                  <option value="popularity_desc">Most Popular First</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {creating ? 'Creating & Syncing...' : 'Create Managed Playlist'}
            </button>
          </div>
        </form>

        {/* Right: Live Dry-Run Preview */}
        <div className="lg:col-span-2">
          <div className="sticky top-20 rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Eye className="h-4 w-4 text-emerald-400" />
                Live Dry-Run Preview
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                {previewLoading ? '...' : `${preview?.totalMatched ?? 0} tracks`}
              </span>
            </div>

            {preview && (preview.removedByDedup > 0 || preview.removedByVariants > 0 || preview.removedByArtistCap > 0) && (
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {preview.removedByDedup > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-amber-300">
                    <Filter className="h-3 w-3" /> {preview.removedByDedup} dupes removed
                  </span>
                )}
                {preview.removedByVariants > 0 && (
                  <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-sky-300">
                    {preview.removedByVariants} variants excluded
                  </span>
                )}
                {preview.removedByArtistCap > 0 && (
                  <span className="rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-purple-300">
                    {preview.removedByArtistCap} capped by artist limit
                  </span>
                )}
              </div>
            )}

            <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
              {preview && preview.sampleTracks.length > 0 ? (
                preview.sampleTracks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center gap-3 rounded-xl border border-slate-800/80 bg-[#0B0E14] px-3 py-2"
                  >
                    {t.albumImageUrl ? (
                      <img
                        src={t.albumImageUrl}
                        alt={t.albumName}
                        className="h-9 w-9 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
                        <Music className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-white">{t.name}</div>
                      <div className="truncate text-[11px] text-slate-400">
                        {t.primaryArtist} {t.decade ? `• ${t.decade}` : ''}
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
                  No tracks match the current rules yet. Adjust conditions or run Metadata Enrichment
                  first!
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
