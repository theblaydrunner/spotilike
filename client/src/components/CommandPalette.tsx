import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Compass,
  Disc3,
  Flame,
  LayoutDashboard,
  Library,
  ListMusic,
  Music,
  Orbit,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { api, type LibraryTrack, type ManagedPlaylist } from '../lib/api';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onSyncNow: () => void;
}

const PAGES = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Managed Playlists Hub', to: '/playlists', icon: ListMusic },
  { label: 'Visual Rule Builder', to: '/builder', icon: SlidersHorizontal },
  { label: 'Discover & Suggestions', to: '/discover', icon: Compass },
  { label: 'Rapid-Fire Triage Deck', to: '/triage', icon: Flame },
  { label: 'Radar, Archiver & Set Math', to: '/radar', icon: Disc3 },
  { label: 'Visual Studio (Brain, Mood Radar, Vinyl Crate)', to: '/visual', icon: Orbit },
  { label: 'Liked Songs Library', to: '/library', icon: Library },
  { label: 'Analytics, Auditor & Track Healer', to: '/analytics', icon: BarChart3 },
  { label: 'Settings', to: '/settings', icon: Settings },
];

export function CommandPalette({ open, onClose, onSyncNow }: CommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<LibraryTrack[]>([]);
  const [playlists, setPlaylists] = useState<ManagedPlaylist[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    api
      .getPlaylists()
      .then((res) => setPlaylists(res.managed))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open || !query.trim()) {
      setTracks([]);
      return;
    }
    const timer = setTimeout(() => {
      api
        .getLibrary({ q: query.trim(), limit: 6 })
        .then((res) => setTracks(res.items))
        .catch(() => {});
    }, 140);
    return () => clearTimeout(timer);
  }, [open, query]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matchedPages = PAGES.filter((p) => !q || p.label.toLowerCase().includes(q));
  const matchedPlaylists = playlists
    .filter((p) => !q || p.name.toLowerCase().includes(q))
    .slice(0, 5);

  const go = (to: string) => {
    navigate(to);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-20 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-700/80 bg-[#131822] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-4 py-3">
          <Search className="h-4 w-4 text-emerald-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && matchedPages.length > 0 && !tracks.length) {
                go(matchedPages[0].to);
              }
            }}
            placeholder="Jump to page, playlist, or search any Liked Song..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {/* Quick Actions */}
          {(!q || 'sync'.includes(q)) && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Quick Actions
              </div>
              <button
                type="button"
                onClick={() => {
                  onSyncNow();
                  onClose();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/10 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Trigger Live Spotify Sync Now
              </button>
            </div>
          )}

          {/* Matching Tracks */}
          {tracks.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Liked Songs
              </div>
              {tracks.map((t) => (
                <a
                  key={t.id}
                  href={t.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={onClose}
                  className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs text-slate-200 hover:bg-slate-800/80"
                >
                  <span className="flex items-center gap-2 truncate">
                    <Music className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <span className="font-medium text-white truncate">{t.name}</span>
                    <span className="text-slate-400 truncate">— {t.primaryArtist}</span>
                  </span>
                  {t.bpm && (
                    <span className="font-mono text-[10px] text-purple-300 shrink-0">
                      {Math.round(t.bpm)} BPM
                    </span>
                  )}
                </a>
              ))}
            </div>
          )}

          {/* Matching Playlists */}
          {matchedPlaylists.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Your Managed Playlists
              </div>
              {matchedPlaylists.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => go('/playlists')}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs text-slate-200 hover:bg-slate-800/80 cursor-pointer"
                >
                  <span className="flex items-center gap-2 truncate">
                    <ListMusic className="h-3.5 w-3.5 text-violet-400 shrink-0" />
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {p.liveMatchCount} tracks
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Pages */}
          {matchedPages.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Pages
              </div>
              {matchedPages.map((p) => {
                const Icon = p.icon;
                return (
                  <button
                    key={p.to}
                    type="button"
                    onClick={() => go(p.to)}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs text-slate-300 hover:bg-slate-800/80 hover:text-white cursor-pointer"
                  >
                    <Icon className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    {p.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
