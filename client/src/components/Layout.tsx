import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  Brain,
  Compass,
  Disc3,
  LayoutDashboard,
  Library,
  ListMusic,
  Lock,
  Menu,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { api, type AppStatus } from '../lib/api';

interface LayoutProps {
  status: AppStatus | null;
  onSyncNow: () => void;
  onLocked?: () => void;
}

export function Layout({ status, onSyncNow, onLocked }: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const syncing = status?.syncState.running;

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-slate-800/90 text-white border border-slate-700/80'
        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
    }`;

  const handleLock = async () => {
    await api.logoutLock();
    onLocked?.();
  };

  const navLinks = (onClick?: () => void) => (
    <>
      <NavLink to="/" end className={navClass} onClick={onClick}>
        <LayoutDashboard className="h-4 w-4" />
        Dashboard
      </NavLink>
      <NavLink to="/playlists" className={navClass} onClick={onClick}>
        <ListMusic className="h-4 w-4" />
        Playlists
      </NavLink>
      <NavLink to="/builder" className={navClass} onClick={onClick}>
        <SlidersHorizontal className="h-4 w-4" />
        Rule Builder
      </NavLink>
      <NavLink to="/discover" className={navClass} onClick={onClick}>
        <Compass className="h-4 w-4 text-amber-400" />
        Discover
      </NavLink>
      <NavLink to="/radar" className={navClass} onClick={onClick}>
        <Disc3 className="h-4 w-4 text-sky-400" />
        Radar
      </NavLink>
      <NavLink to="/brain" className={navClass} onClick={onClick}>
        <Brain className="h-4 w-4 text-emerald-400" />
        Brain
      </NavLink>
      <NavLink to="/library" className={navClass} onClick={onClick}>
        <Library className="h-4 w-4" />
        Library
      </NavLink>
      <NavLink to="/analytics" className={navClass} onClick={onClick}>
        <BarChart3 className="h-4 w-4" />
        Analytics
      </NavLink>
      <NavLink to="/settings" className={navClass} onClick={onClick}>
        <Settings className="h-4 w-4" />
        Settings
      </NavLink>
      {!status?.setupCompleted && (
        <NavLink to="/setup" className={navClass} onClick={onClick}>
          <Wand2 className="h-4 w-4 text-amber-400" />
          Setup Wizard
        </NavLink>
      )}
    </>
  );

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0E14]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="rounded-lg border border-slate-800 p-1.5 text-slate-300 hover:bg-slate-800 lg:hidden cursor-pointer"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <Link to="/" className="flex items-center gap-2.5 group">
              <img
                src="/favicon.svg"
                alt="Spotilike"
                className="h-8 w-8 rounded-lg shadow-md shadow-emerald-500/10"
              />
              <div className="flex items-baseline gap-2">
                <span className="text-lg font-semibold tracking-tight text-white">spotilike</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
                  v{status?.version || '1.0.0'}
                </span>
              </div>
            </Link>

            <nav className="hidden lg:flex items-center gap-1">{navLinks()}</nav>
          </div>

          <div className="flex items-center gap-2.5">
            {status?.spotifyConnected ? (
              <>
                <button
                  onClick={onSyncNow}
                  disabled={syncing}
                  className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing
                    ? `Syncing (${status.syncState.fetched}${
                        status.syncState.totalEstimate ? `/${status.syncState.totalEstimate}` : ''
                      })`
                    : 'Live Sync'}
                </button>
                <div className="hidden sm:flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 text-xs text-slate-300">
                  {status.user?.avatarUrl ? (
                    <img
                      src={status.user.avatarUrl}
                      alt={status.user.displayName}
                      className="h-5 w-5 rounded-full object-cover"
                    />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  )}
                  <span className="max-w-[110px] truncate">{status.user?.displayName}</span>
                </div>
              </>
            ) : (
              <Link
                to="/setup"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Connect Spotify
              </Link>
            )}

            {status?.passcodeEnabled && (
              <button
                type="button"
                onClick={handleLock}
                title="Lock Spotilike"
                className="rounded-full border border-slate-800 bg-slate-900 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-300 cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <nav className="border-t border-slate-800/80 bg-[#0F141E] px-4 py-3 space-y-1 lg:hidden">
            {navLinks(() => setMobileOpen(false))}
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-slate-800/70 py-5 text-center text-xs text-slate-500">
        Spotilike v{status?.version || '1.0.0'} • Self-Hosted Live Spotify Liked Songs Manager
      </footer>
    </div>
  );
}
