import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, Plus, Sparkles, Wand2, X } from 'lucide-react';
import {
  api,
  type AppStatus,
  type InjectCandidatePreview,
  type ManagedPlaylist,
  type PlaylistDnaFingerprint,
} from '../lib/api';

interface InjectSongsModalProps {
  playlist: ManagedPlaylist;
  status: AppStatus | null;
  onClose: () => void;
  onInjected?: () => Promise<void>;
}

export function InjectSongsModal({
  playlist,
  status,
  onClose,
  onInjected,
}: InjectSongsModalProps) {
  const hasAi = Boolean(
    status?.enrichmentSummary.aiProvider && status.enrichmentSummary.aiProvider !== 'none'
  );

  const [query, setQuery] = useState(playlist.filters?.autoInfuseQuery || playlist.name);
  const [count, setCount] = useState(10);
  // Independent per-stage AI / No-AI choices!
  const [stage1Source, setStage1Source] = useState<'free' | 'ai' | 'both'>('free');
  const [stage2Verify, setStage2Verify] = useState<'free' | 'ai_deep'>('free');

  const [previewing, setPreviewing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [candidates, setCandidates] = useState<InjectCandidatePreview[]>([]);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [playlistDna, setPlaylistDna] = useState<PlaylistDnaFingerprint | null>(null);
  const [stats, setStats] = useState<{ rawScanned: number; filteredOut: number; verifiedCount: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Inline 30s audio preview
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const togglePlay = async (cand: InjectCandidatePreview) => {
    if (playingId === cand.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    audioRef.current?.pause();
    let url = cand.previewUrl;
    if (!url) {
      try {
        const res = await api.getTriagePreview(cand.artist, cand.title);
        url = res.previewUrl;
      } catch {
        url = null;
      }
    }
    if (!url) return;
    const audio = new Audio(url);
    audio.volume = 0.7;
    audio.onended = () => setPlayingId(null);
    audioRef.current = audio;
    audio
      .play()
      .then(() => setPlayingId(cand.id))
      .catch(() => setPlayingId(null));
  };

  const estTokens =
    (stage1Source === 'ai' || stage1Source === 'both' ? 1200 : 0) +
    (stage2Verify === 'ai_deep' ? 1500 : 0);

  const handlePreview = async () => {
    setPreviewing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.previewInjectSongs(playlist.id, {
        count,
        query: query.trim() || playlist.name,
        stage1Source,
        stage2Verify,
      });
      setCandidates(res.candidates);
      setCheckedIds(new Set(res.candidates.map((c) => c.id)));
      setPlaylistDna(res.playlistDna);
      setStats(res.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview scan failed');
    } finally {
      setPreviewing(false);
    }
  };

  const handleCommit = async () => {
    const selected = candidates.filter((c) => checkedIds.has(c.id));
    if (selected.length === 0) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await api.commitInjectSongs(
        playlist.id,
        selected.map((c) => ({ title: c.title, artist: c.artist }))
      );
      setNotice(
        `Injected ${res.injectedCount} verified track${res.injectedCount === 1 ? '' : 's'} into "${playlist.name}" on Spotify!`
      );
      setCandidates([]);
      if (onInjected) await onInjected();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to inject tracks');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#131822] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 p-5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Plus className="h-4 w-4 text-emerald-400" />
              Inject New Songs: {playlist.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Mix &amp; match Free or AI at each stage — preview and audition verified songs before
              pushing to Spotify.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Independent Per-Stage AI / No-AI Pipeline Controls */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Stage 1 — Candidate Sourcing
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'free', label: 'Free DNA', sub: '0 tok' },
                    { id: 'ai', label: 'AI Only', sub: '~1.2k' },
                    { id: 'both', label: 'Both', sub: '~1.2k' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={opt.id !== 'free' && !hasAi}
                    onClick={() => setStage1Source(opt.id)}
                    className={`rounded-lg border px-2 py-1.5 text-center transition cursor-pointer disabled:opacity-40 ${
                      stage1Source === opt.id
                        ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-800 bg-[#131822] text-slate-400'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{opt.label}</div>
                    <div className="text-[9px] opacity-75">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Stage 2 — Sonic Verification
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'free', label: 'Free BPM Cascade', sub: '0 tokens' },
                    { id: 'ai_deep', label: 'AI Deep Verify', sub: '1 call · ~1.5k tok' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={opt.id === 'ai_deep' && !hasAi}
                    onClick={() => setStage2Verify(opt.id)}
                    className={`rounded-lg border px-2 py-1.5 text-center transition cursor-pointer disabled:opacity-40 ${
                      stage2Verify === opt.id
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                        : 'border-slate-800 bg-[#131822] text-slate-400'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{opt.label}</div>
                    <div className="text-[9px] opacity-75">{opt.sub}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-400">
                Theme / Vibe Query
              </label>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-400">
                Songs to Inject
              </label>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-200"
              >
                <option value={5}>+5 tracks</option>
                <option value={10}>+10 tracks</option>
                <option value={15}>+15 tracks</option>
                <option value={25}>+25 tracks</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-xs">
            <span className="text-slate-400">
              Estimated AI cost for this preview:{' '}
              <strong className={estTokens === 0 ? 'text-emerald-300' : 'text-amber-300'}>
                {estTokens === 0 ? '0 tokens (100% Free)' : `~${(estTokens / 1000).toFixed(1)}k tokens`}
              </strong>
            </span>
            <button
              type="button"
              disabled={previewing}
              onClick={() => void handlePreview()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5" />
              {previewing ? 'Scanning & Verifying...' : 'Run Cascade Preview'}
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              <Check className="h-4 w-4 text-emerald-400 shrink-0" />
              {notice}
            </div>
          )}

          {/* Dry-Run Preview Results */}
          {playlistDna && stats && (
            <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                Target DNA: <strong className="text-emerald-300">{playlistDna.avgBpm} BPM</strong> ·
                V <strong className="text-sky-300">{playlistDna.avgValence}</strong> · E{' '}
                <strong className="text-amber-300">{playlistDna.avgArousal}</strong>
              </span>
              <span className="text-slate-400">
                Scanned {stats.rawScanned} → filtered out {stats.filteredOut} →{' '}
                <strong className="text-white">{stats.verifiedCount} verified</strong>
              </span>
            </div>
          )}

          {candidates.length > 0 && (
            <div className="space-y-1.5">
              {candidates.map((c) => {
                const checked = checkedIds.has(c.id);
                const playing = playingId === c.id;
                return (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-2.5 text-xs transition ${
                      checked
                        ? 'border-emerald-500/30 bg-emerald-500/5'
                        : 'border-slate-800 bg-[#0B0E14] opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setCheckedIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(c.id)) next.delete(c.id);
                            else next.add(c.id);
                            return next;
                          })
                        }
                        className="h-3.5 w-3.5 accent-emerald-500 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => void togglePlay(c)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-800 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        {playing ? (
                          <Pause className="h-3 w-3 fill-current" />
                        ) : (
                          <Play className="h-3 w-3 translate-x-0.5 fill-current" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-white">
                          {c.title} <span className="font-normal text-slate-400">— {c.artist}</span>
                        </div>
                        <div className="truncate text-[10px] text-slate-400">{c.reason}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {c.bpm && (
                        <span className="rounded bg-purple-500/10 px-1.5 py-0.5 font-mono text-[10px] text-purple-300">
                          {c.bpm} BPM
                        </span>
                      )}
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                        {c.fitScore}% fit
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 p-4">
          <span className="text-xs text-slate-400">
            {candidates.length > 0 ? `${checkedIds.size} of ${candidates.length} selected` : 'Run preview to audit candidates'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={committing || checkedIds.size === 0 || !status?.spotifyConnected}
              onClick={() => void handleCommit()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {committing ? 'Injecting to Spotify...' : `Inject ${checkedIds.size} Selected to Spotify`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
