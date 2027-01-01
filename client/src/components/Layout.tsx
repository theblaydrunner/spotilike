import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  CheckCircle2,
  Compass,
  Disc3,
  EyeOff,
  Flame,
  LayoutDashboard,
  Library,
  ListMusic,
  Lock,
  Menu,
  Orbit,
  Palette,
  PanelLeft,
  PanelLeftClose,
  PanelTop,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import { api, type AppStatus } from '../lib/api';
import { CommandPalette } from './CommandPalette';
import {
  NAV_LAYOUT_OPTIONS,
  THEME_OPTIONS,
  useTheme,
  type NavLayout,
} from '../lib/theme';

interface LayoutProps {
  status: AppStatus | null;
  onSyncNow: () => void;
  onLocked?: () => void;
}

export function Layout({ status, onSyncNow, onLocked }: LayoutProps) {
  const {
    theme,
    setTheme,
    navLayout,
    setNavLayout,
    sidebarWidth,
    setSidebarWidth,
    uiMode,
    setUiMode,
  } = useTheme();
  const isSimple = uiMode === 'simple';
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [zenDrawerOpen, setZenDrawerOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [notifsOpen, setNotifsOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [resizingSidebar, setResizingSidebar] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const syncing = status?.syncState.running;
  const enriching = status?.enrichmentState.running;
  const activeTaskCount = (syncing ? 1 : 0) + (enriching ? 1 : 0);

  // Auto-redirect off Advanced-only routes when switching to Simple Mode
  useEffect(() => {
    if (!isSimple) return;
    const advancedOnly = ['/builder', '/discover', '/triage', '/radar', '/visual', '/analytics'];
    if (advancedOnly.some((p) => location.pathname.startsWith(p))) {
      navigate('/playlists', { replace: true });
    }
  }, [isSimple, location.pathname, navigate]);

  // Global Ctrl+K / Cmd+K shortcut for Command Palette (Advanced Mode)
  useEffect(() => {
    if (isSimple) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isSimple]);

  useEffect(() => {
    if (!resizingSidebar) return;
    const onMove = (e: MouseEvent) => {
      setSidebarWidth(e.clientX);
    };
    const onUp = () => setResizingSidebar(false);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizingSidebar, setSidebarWidth]);

  useEffect(() => {
    if (!appearanceOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setAppearanceOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [appearanceOpen]);

  const handleLock = async () => {
    await api.logoutLock();
    onLocked?.();
  };

  const allItems = [
    {
      to: '/',
      label: 'Dashboard',
      tip: 'Overview of synced Liked Songs and sync status',
      icon: LayoutDashboard,
      end: true,
      simple: true,
      iconClass: 'text-emerald-400',
      badgeClass: 'bg-emerald-500/15 border-emerald-500/25 shadow-emerald-500/10',
    },
    {
      to: '/playlists',
      label: 'Playlists',
      tip: isSimple
        ? 'Create and manage auto-updating Spotify playlists'
        : 'Manage unlimited live-syncing Spotify playlists, Sonic Octagon, and Playlist Inspector',
      icon: ListMusic,
      end: false,
      simple: true,
      iconClass: 'text-violet-400',
      badgeClass: 'bg-violet-500/15 border-violet-500/25 shadow-violet-500/10',
    },
    {
      to: '/builder',
      label: 'Rule Builder',
      tip: 'Build custom AND/OR playlist rules with curation filters and live preview',
      icon: SlidersHorizontal,
      end: false,
      simple: false,
      iconClass: 'text-cyan-400',
      badgeClass: 'bg-cyan-500/15 border-cyan-500/25 shadow-cyan-500/10',
    },
    {
      to: '/discover',
      label: 'Discover',
      tip: 'Multi-source track discovery & Sonic Octagon (All-New) with 30s previews',
      icon: Compass,
      end: false,
      simple: false,
      iconClass: 'text-amber-400',
      badgeClass: 'bg-amber-500/15 border-amber-500/25 shadow-amber-500/10',
    },
    {
      to: '/triage',
      label: 'Triage',
      tip: 'Rapid-fire keyboard swipe deck for Discover queue, Orphan Likes, and Unplayed Vault',
      icon: Flame,
      end: false,
      simple: false,
      iconClass: 'text-rose-400',
      badgeClass: 'bg-rose-500/15 border-rose-500/25 shadow-rose-500/10',
    },
    {
      to: '/radar',
      label: 'Radar',
      tip: 'Album Completionist Radar, Rotating Playlist Archiver, and Set-Math Lab',
      icon: Disc3,
      end: false,
      simple: false,
      iconClass: 'text-sky-400',
      badgeClass: 'bg-sky-500/15 border-sky-500/25 shadow-sky-500/10',
    },
    {
      to: '/visual',
      label: 'Visual',
      tip: 'Visual Studio: Sonic Brain, 2D Mood Radar, and 3D Vinyl Crate & Color Wall',
      icon: Orbit,
      end: false,
      simple: false,
      iconClass: 'text-fuchsia-400',
      badgeClass: 'bg-fuchsia-500/15 border-fuchsia-500/25 shadow-fuchsia-500/10',
    },
    {
      to: '/library',
      label: isSimple ? 'Liked Songs' : 'Library',
      tip: isSimple
        ? 'Browse and search your synced Liked Songs by mood, genre, decade, and origin'
        : 'Search, filter, sort by BPM/Energy/Valence, and manually tag your Liked Songs',
      icon: Library,
      end: false,
      simple: true,
      iconClass: 'text-teal-400',
      badgeClass: 'bg-teal-500/15 border-teal-500/25 shadow-teal-500/10',
    },
    {
      to: '/analytics',
      label: 'Analytics',
      tip: 'Sonic DNA profile, Duplicate Edition Auditor with Undo, and Track Healer',
      icon: BarChart3,
      end: false,
      simple: false,
      iconClass: 'text-indigo-400',
      badgeClass: 'bg-indigo-500/15 border-indigo-500/25 shadow-indigo-500/10',
    },
    {
      to: '/settings',
      label: 'Settings',
      tip: isSimple
        ? 'Spotify connection, sync schedule, and appearance'
        : 'Spotify account, themes, layout, enrichment, prefixes, play history, and backups',
      icon: Settings,
      end: false,
      simple: true,
      iconClass: 'text-slate-300',
      badgeClass: 'bg-slate-500/15 border-slate-500/25 shadow-slate-500/10',
    },
    ...(!status?.setupCompleted
      ? [
          {
            to: '/setup',
            label: 'Setup Wizard',
            tip: 'Guided 4-step Spotify OAuth setup',
            icon: Wand2,
            end: false,
            simple: true,
            iconClass: 'text-amber-400',
            badgeClass: 'bg-amber-500/15 border-amber-500/25 shadow-amber-500/10',
          },
        ]
      : []),
  ];

  const items = isSimple ? allItems.filter((i) => i.simple) : allItems;

  const modeSliderToggle = (compact = false) =>
    compact ? (
      <button
        type="button"
        onClick={() => setUiMode(isSimple ? 'advanced' : 'simple')}
        title={
          isSimple
            ? 'Simple Mode active — click to unlock Advanced Mode'
            : 'Advanced Mode active — click to switch to Simple Mode'
        }
        className={`mx-auto mt-2 flex h-8 w-8 items-center justify-center rounded-lg border text-[11px] font-bold transition cursor-pointer ${
          isSimple
            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
            : 'border-violet-500/50 bg-violet-500/15 text-violet-300'
        }`}
      >
        {isSimple ? 'S' : 'A'}
      </button>
    ) : (
      <div className="mt-2.5 px-1">
        <div
          className="grid grid-cols-2 rounded-xl border border-slate-800 bg-[#131822] p-0.5 text-[11px] font-medium"
          title="Switch between Simple Mode (clean classic Liked Songs Manager) and Advanced Mode (full MIR Curation Studio)"
        >
          <button
            type="button"
            onClick={() => setUiMode('simple')}
            className={`rounded-lg py-1.5 text-center transition cursor-pointer ${
              isSimple
                ? 'bg-emerald-500 text-slate-950 font-semibold shadow-sm shadow-emerald-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Simple
          </button>
          <button
            type="button"
            onClick={() => setUiMode('advanced')}
            className={`rounded-lg py-1.5 text-center transition cursor-pointer ${
              !isSimple
                ? 'bg-violet-500 text-white font-semibold shadow-sm shadow-violet-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Advanced
          </button>
        </div>
      </div>
    );

  const renderNavLinks = (compact = false, onClick?: () => void, topbar = false) =>
    items.map((item) => {
      const Icon = item.icon;
      return (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          title={compact ? `${item.label} — ${item.tip}` : item.tip}
          onClick={onClick}
          className={({ isActive }) =>
            `group flex items-center whitespace-nowrap shrink-0 ${
              compact
                ? 'justify-center p-1.5 text-sm'
                : topbar
                ? 'gap-1.5 px-2.5 py-1.5 text-xs'
                : 'gap-2.5 px-2.5 py-1.5 text-sm'
            } rounded-xl font-medium transition-all ${
              isActive
                ? 'bg-slate-800/95 text-white border border-slate-700/80 shadow-sm'
                : 'text-slate-400 border border-transparent hover:bg-slate-800/50 hover:text-slate-100'
            }`
          }
        >
          {topbar ? (
            <Icon className={`h-3.5 w-3.5 shrink-0 ${item.iconClass}`} />
          ) : (
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border shadow-sm transition-transform group-hover:scale-105 ${item.badgeClass}`}
            >
              <Icon className={`h-3.5 w-3.5 ${item.iconClass}`} />
            </span>
          )}
          {!compact && <span className="truncate">{item.label}</span>}
        </NavLink>
      );
    });

  const appearancePopover = appearanceOpen && (
    <div
      ref={popoverRef}
      className="fixed right-4 top-14 z-50 w-72 rounded-2xl border border-slate-800 bg-[#131822] p-4 shadow-2xl space-y-4"
    >
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          <Palette className="h-3.5 w-3.5 text-emerald-400" />
          Theme &amp; Layout
        </span>
        <button
          type="button"
          onClick={() => setAppearanceOpen(false)}
          className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-400">Theme</div>
        <div className="grid grid-cols-2 gap-1.5">
          {THEME_OPTIONS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheme(t.id)}
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                theme === t.id
                  ? 'border-emerald-500/70 bg-emerald-500/10 text-white font-semibold'
                  : 'border-slate-800 bg-[#0B0E14] text-slate-300 hover:border-slate-700'
              }`}
            >
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20"
                style={{
                  background: `linear-gradient(135deg, ${t.previewBg} 45%, ${t.previewAccent} 100%)`,
                }}
              />
              <span className="truncate">{t.label.split(' ')[0]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-400">Navigation Layout</div>
        <div className="grid grid-cols-2 gap-1.5">
          {NAV_LAYOUT_OPTIONS.map((l) => {
            const Icon =
              l.id === 'topbar'
                ? PanelTop
                : l.id === 'sidebar'
                ? PanelLeft
                : l.id === 'rail'
                ? PanelLeftClose
                : EyeOff;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => {
                  setNavLayout(l.id as NavLayout);
                  setAppearanceOpen(false);
                }}
                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs transition cursor-pointer ${
                  navLayout === l.id
                    ? 'border-emerald-500/70 bg-emerald-500/10 text-white font-semibold'
                    : 'border-slate-800 bg-[#0B0E14] text-slate-300 hover:border-slate-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">{l.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const tasksPopover = tasksOpen && (
    <div className="fixed right-4 top-14 z-50 w-80 rounded-2xl border border-slate-700/80 bg-[#131822] p-4 shadow-2xl space-y-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          <Activity className="h-3.5 w-3.5 text-emerald-400" />
          Active Tasks ({activeTaskCount})
        </span>
        <button
          type="button"
          onClick={() => setTasksOpen(false)}
          className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {activeTaskCount === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-4 text-center text-xs text-slate-400">
          All background tasks are idle.
        </div>
      ) : (
        <div className="space-y-2.5">
          {syncing && status?.syncState && (
            <div className="rounded-xl border border-emerald-500/30 bg-[#0B0E14] p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-emerald-300 font-semibold">
                <span>Spotify Sync ({status.syncState.mode})</span>
                <span className="font-mono">
                  {status.syncState.fetched}
                  {status.syncState.totalEstimate ? `/${status.syncState.totalEstimate}` : ''}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-400 transition-all"
                  style={{
                    width: `${
                      status.syncState.totalEstimate
                        ? Math.min(
                            100,
                            Math.round((status.syncState.fetched / status.syncState.totalEstimate) * 100)
                          )
                        : 40
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {enriching && status?.enrichmentState && (
            <div className="rounded-xl border border-amber-500/30 bg-[#0B0E14] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between text-amber-300 font-semibold">
                <span>Enrichment / Deep Tag</span>
                <span className="font-mono">
                  {status.enrichmentState.processed}/{status.enrichmentState.totalTarget}
                </span>
              </div>
              <div className="truncate text-[11px] text-slate-400">
                {status.enrichmentState.currentTrack || 'Processing...'}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-all"
                  style={{
                    width: `${
                      status.enrichmentState.totalTarget > 0
                        ? Math.round(
                            (status.enrichmentState.processed / status.enrichmentState.totalTarget) * 100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => void api.stopEnrichment()}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
              >
                <Square className="h-2.5 w-2.5 fill-current" />
                Stop Task
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const notificationsPopover = notifsOpen && (
    <div className="fixed right-4 top-14 z-50 w-80 rounded-2xl border border-slate-700/80 bg-[#131822] p-4 shadow-2xl space-y-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          <Bell className="h-3.5 w-3.5 text-sky-400" />
          Task History
        </span>
        <button
          type="button"
          onClick={() => setNotifsOpen(false)}
          className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {status?.enrichmentState.lastFinishedAt && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-[#0B0E14] p-2.5 text-xs">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <div className="min-w-0 flex-1">
              <div className="font-medium text-slate-200">Last Enrichment / Deep Tag</div>
              <div className="text-[11px] text-slate-400">
                Processed {status.enrichmentState.processed} tracks •{' '}
                {new Date(status.enrichmentState.lastFinishedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
          </div>
        )}
        {(status?.recentLogs || []).slice(0, 8).map((log) => (
          <div
            key={log.id}
            className="flex items-start gap-2 rounded-xl border border-slate-800 bg-[#0B0E14] p-2.5 text-xs"
          >
            {log.status === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ) : (
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-medium capitalize text-slate-200">{log.mode} sync</span>
                <span className="text-slate-500">
                  {new Date(log.started_at + 'Z').toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="truncate text-[11px] text-slate-400">
                {log.message || `${log.tracks_added} added`}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const utilityButtons = (
    <div className="flex items-center gap-1.5">
      {!isSimple && (
        <button
          type="button"
          onClick={() => setCmdOpen(true)}
          title="Command Palette (Ctrl+K)"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-[#131822]/90 px-2.5 py-1.5 text-[11px] text-slate-400 hover:border-slate-700 hover:text-white cursor-pointer"
        >
          <Search className="h-3.5 w-3.5 text-emerald-400" />
          <span className="hidden sm:inline">Ctrl+K</span>
        </button>
      )}

      {navLayout === 'topbar' && (
        <div
          className="hidden sm:grid grid-cols-2 rounded-full border border-slate-800 bg-[#131822]/90 p-0.5 text-[11px] font-medium"
          title="Switch between Simple Mode and Advanced Mode"
        >
          <button
            type="button"
            onClick={() => setUiMode('simple')}
            className={`rounded-full px-2.5 py-0.5 transition cursor-pointer ${
              isSimple
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Simple
          </button>
          <button
            type="button"
            onClick={() => setUiMode('advanced')}
            className={`rounded-full px-2.5 py-0.5 transition cursor-pointer ${
              !isSimple
                ? 'bg-violet-500 text-white font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Advanced
          </button>
        </div>
      )}

      {(!isSimple || activeTaskCount > 0) && (
        <button
          type="button"
          onClick={() => {
            setTasksOpen((o) => !o);
            setNotifsOpen(false);
            setAppearanceOpen(false);
          }}
          title="Active Tasks & Progress"
          className={`relative inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer ${
            activeTaskCount > 0
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
              : 'border-slate-800 bg-[#131822]/90 text-slate-400 hover:text-white'
          }`}
        >
          <Activity className={`h-3.5 w-3.5 ${activeTaskCount > 0 ? 'animate-pulse text-amber-400' : ''}`} />
          {activeTaskCount > 0 && <span className="font-mono">{activeTaskCount}</span>}
        </button>
      )}

      {!isSimple && (
        <button
          type="button"
          onClick={() => {
            setNotifsOpen((o) => !o);
            setTasksOpen(false);
            setAppearanceOpen(false);
          }}
          title="Task History & Notifications"
          className="rounded-full border border-slate-800 bg-[#131822]/90 p-1.5 text-slate-400 hover:border-slate-700 hover:text-sky-400 cursor-pointer"
        >
          <Bell className="h-3.5 w-3.5" />
        </button>
      )}

      {status?.spotifyConnected && (
        <button
          type="button"
          onClick={onSyncNow}
          disabled={syncing}
          title="Live Sync Now"
          className="rounded-full border border-emerald-500/30 bg-emerald-500/10 p-1.5 text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          setAppearanceOpen((o) => !o);
          setTasksOpen(false);
          setNotifsOpen(false);
        }}
        title="Theme & Layout"
        className="rounded-full border border-slate-800 bg-[#131822]/90 p-1.5 text-slate-300 hover:border-slate-700 hover:text-emerald-400 cursor-pointer"
      >
        <Palette className="h-3.5 w-3.5" />
      </button>

      {status?.passcodeEnabled && (
        <button
          type="button"
          onClick={handleLock}
          title="Lock Spotilike"
          className="rounded-full border border-slate-800 bg-[#131822]/90 p-1.5 text-slate-400 hover:text-amber-300 cursor-pointer"
        >
          <Lock className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );

  const isSidebarMode = navLayout === 'sidebar' || navLayout === 'rail';
  const isRail = navLayout === 'rail';

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col">
      {appearancePopover}
      {tasksPopover}
      {notificationsPopover}
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} onSyncNow={onSyncNow} />

      {/* --- MODE 1: TOP BAR --- */}
      {navLayout === 'topbar' && (
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0E14]/90 backdrop-blur">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen((o) => !o)}
                aria-label="Toggle navigation menu"
                className="rounded-lg border border-slate-800 p-1.5 text-slate-300 hover:bg-slate-800 xl:hidden cursor-pointer shrink-0"
              >
                {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>

              <Link to="/" className="flex items-center gap-2 shrink-0 group">
                <img
                  src="/favicon.svg"
                  alt="Spotilike"
                  className="h-7 w-7 rounded-lg shadow-md shadow-emerald-500/10"
                />
                <div className="flex items-baseline gap-1.5">
                  <span className="text-base font-semibold tracking-tight text-white">spotilike</span>
                  {status?.version && (
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
                      v{status.version}
                    </span>
                  )}
                </div>
              </Link>

              <nav className="hidden xl:flex items-center gap-0.5">{renderNavLinks(false, undefined, true)}</nav>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!status?.spotifyConnected && (
                <Link
                  to="/setup"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Connect Spotify
                </Link>
              )}
              {utilityButtons}
            </div>
          </div>

          {mobileOpen && (
            <nav className="border-t border-slate-800/80 bg-[#0F141E] px-4 py-3 space-y-1 xl:hidden">
              {renderNavLinks(false, () => setMobileOpen(false))}
              {modeSliderToggle(false)}
            </nav>
          )}
        </header>
      )}

      {/* --- MODE 2: ZEN / AUTO-HIDE FLOATING CONTROLS --- */}
      {navLayout === 'hidden' && (
        <>
          <div className="fixed left-4 top-4 z-40 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZenDrawerOpen((o) => !o)}
              className="inline-flex items-center gap-2 rounded-full border border-slate-700/80 bg-[#131822]/90 px-3.5 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur hover:border-emerald-500/50 cursor-pointer"
            >
              {zenDrawerOpen ? <X className="h-3.5 w-3.5" /> : <Menu className="h-3.5 w-3.5 text-emerald-400" />}
              Spotilike
            </button>
            <button
              type="button"
              onClick={() => setAppearanceOpen((o) => !o)}
              title="Theme & Layout"
              className="rounded-full border border-slate-700/80 bg-[#131822]/90 p-2 text-slate-300 shadow-xl backdrop-blur hover:text-emerald-400 cursor-pointer"
            >
              <Palette className="h-3.5 w-3.5" />
            </button>
          </div>

          {zenDrawerOpen && (
            <div className="fixed inset-0 z-30 flex bg-black/50 backdrop-blur-xs">
              <aside className="flex w-64 flex-col border-r border-slate-800 bg-[#0F141E] p-4 pt-16 space-y-1 shadow-2xl">
                {renderNavLinks(false, () => setZenDrawerOpen(false))}
                {modeSliderToggle(false)}
                <div className="mt-auto pt-4 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setNavLayout('topbar');
                      setZenDrawerOpen(false);
                    }}
                    className="w-full rounded-lg border border-slate-800 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                  >
                    Exit Zen Mode
                  </button>
                </div>
              </aside>
              <div className="flex-1" onClick={() => setZenDrawerOpen(false)} />
            </div>
          )}
        </>
      )}

      {/* --- MAIN SHELL (supports Left Sidebar / Icon Rail / Top Bar / Zen) --- */}
      <div className={`flex flex-1 ${isSidebarMode ? 'flex-col md:flex-row' : 'flex-col'}`}>
        {isSidebarMode && (
          <aside
            style={{ width: isRail ? 72 : sidebarWidth }}
            className="relative sticky top-0 z-30 flex shrink-0 flex-col border-b md:border-b-0 md:border-r border-slate-800/80 bg-[#0B0E14]/95 md:h-screen"
          >
            <div
              className={`flex items-center ${
                isRail ? 'justify-center px-2' : 'justify-between px-4'
              } py-4 border-b border-slate-800/70`}
            >
              <Link to="/" className="flex items-center gap-2.5">
                <img
                  src="/favicon.svg"
                  alt="Spotilike"
                  className="h-8 w-8 rounded-lg shadow-md shadow-emerald-500/10"
                />
                {!isRail && (
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-base font-semibold tracking-tight text-white">
                      spotilike
                    </span>
                    {status?.version && (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
                        v{status.version}
                      </span>
                    )}
                  </div>
                )}
              </Link>

              {!isRail && (
                <button
                  type="button"
                  onClick={() => setNavLayout('rail')}
                  title="Collapse to Icon Rail"
                  className="hidden md:inline-flex rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              )}
            </div>

            <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
              {renderNavLinks(isRail)}
              {modeSliderToggle(isRail)}
            </nav>

            {isRail && (
              <div className="border-t border-slate-800/70 p-2.5">
                <button
                  type="button"
                  onClick={() => setNavLayout('sidebar')}
                  title="Expand Sidebar"
                  className="flex w-full items-center justify-center rounded-lg border border-slate-800 py-2 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <PanelLeft className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Drag-to-resize handle on right edge of Left Sidebar */}
            {!isRail && (
              <div
                onMouseDown={() => setResizingSidebar(true)}
                onDoubleClick={() => setSidebarWidth(240)}
                title="Drag to resize sidebar (double-click to reset)"
                className={`hidden md:block absolute top-0 right-0 h-full w-1.5 cursor-col-resize transition-colors ${
                  resizingSidebar ? 'bg-emerald-500/70' : 'hover:bg-emerald-500/40'
                }`}
              />
            )}
          </aside>
        )}

        <div className="flex flex-1 flex-col min-w-0">
          {isSidebarMode && (
            <div className="sticky top-0 z-20 flex items-center justify-end border-b border-slate-800/60 bg-[#0B0E14]/85 px-6 py-2.5 backdrop-blur-md">
              {utilityButtons}
            </div>
          )}
          <main
            className={`mx-auto w-full flex-1 px-4 sm:px-6 ${
              navLayout === 'hidden' ? 'max-w-[1440px] pt-16 pb-8' : 'max-w-7xl py-6'
            }`}
          >
            <Outlet />
          </main>

          <footer className="border-t border-slate-800/70 py-5 text-center text-xs text-slate-500">
            Spotilike • Self-Hosted Spotify Liked Songs Manager • Data stored locally in SQLite
          </footer>
        </div>
      </div>
    </div>
  );
}
