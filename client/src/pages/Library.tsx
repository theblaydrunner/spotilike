import { useEffect, useState } from 'react';
import { ExternalLink, Music, Search } from 'lucide-react';
import { api, formatDuration, type LibraryResponse } from '../lib/api';

export function Library() {
  const [q, setQ] = useState('');
  const [decade, setDecade] = useState('');
  const [sort, setSort] = useState('added_desc');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<LibraryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .getLibrary({ q, decade, sort, page, limit: 25 })
        .then(setData)
        .finally(() => setLoading(false));
    }, 150);
    return () => clearTimeout(timer);
  }, [q, decade, sort, page]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Liked Songs Library</h1>
          <p className="mt-1 text-sm text-slate-400">
            {data ? `${data.total.toLocaleString()} matching tracks` : 'Loading your synced tracks...'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search track, artist, album..."
              className="w-64 rounded-xl border border-slate-800 bg-[#131822] py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-800 bg-[#131822] px-3 py-2 text-sm text-slate-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="added_desc">Recently Liked</option>
            <option value="added_asc">Oldest Liked</option>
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
                <th className="px-4 py-3">Track</th>
                <th className="hidden md:table-cell px-4 py-3">Album</th>
                <th className="px-4 py-3">Decade</th>
                <th className="hidden sm:table-cell px-4 py-3">Liked At</th>
                <th className="px-4 py-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {loading && !data ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                    Loading library...
                  </td>
                </tr>
              ) : data && data.items.length > 0 ? (
                data.items.map((t) => (
                  <tr key={t.id} className="transition hover:bg-slate-800/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {t.albumImageUrl ? (
                          <img
                            src={t.albumImageUrl}
                            alt={t.albumName}
                            className="h-10 w-10 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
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
                            <span className="truncate max-w-[220px] sm:max-w-[320px]">{t.name}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-50" />
                          </a>
                          <div className="truncate text-xs text-slate-400">
                            {t.artists.map((a) => a.name).join(', ') || t.primaryArtist}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden md:table-cell px-4 py-3 text-xs text-slate-400 max-w-[220px] truncate">
                      {t.albumName}
                    </td>
                    <td className="px-4 py-3">
                      {t.decade ? (
                        <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-xs text-slate-300">
                          {t.decade}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </td>
                    <td className="hidden sm:table-cell px-4 py-3 text-xs text-slate-400">
                      {new Date(t.addedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-400">
                      {formatDuration(t.durationMs)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-500">
                    No liked songs synced yet. Run a sync from the Setup Wizard or Dashboard.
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
    </div>
  );
}
