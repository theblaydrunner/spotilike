import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  Check,
  Copy,
  Cpu,
  Download,
  FlaskConical,
  HardDrive,
  HelpCircle,
  LogOut,
  Palette,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { api, type AiProviderType, type AppStatus, type ServerSnapshotInfo } from '../lib/api';
import { NAV_LAYOUT_OPTIONS, THEME_OPTIONS, useTheme } from '../lib/theme';

interface SettingsProps {
  status: AppStatus | null;
  refreshStatus: () => Promise<void>;
}

const DEFAULT_MODELS: Record<AiProviderType, string> = {
  none: '',
  gemini: 'gemini-3.5-flash-lite',
  claude: 'claude-haiku-4-5-20251001',
  openai: 'gpt-4o-mini',
  openai_compatible: 'llama3.2',
};

function SettingTip({
  text,
  impact,
}: {
  text: string;
  impact?: 'Recommended' | 'High Impact' | 'Optional' | 'Nice-to-Have';
}) {
  const badgeColor =
    impact === 'Recommended'
      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
      : impact === 'High Impact'
      ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
      : 'border-slate-700 bg-slate-800/80 text-slate-400';

  return (
    <span className="inline-flex items-center gap-1.5">
      {impact && (
        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badgeColor}`}>
          {impact}
        </span>
      )}
      <span
        title={text}
        className="inline-flex items-center text-slate-500 hover:text-emerald-300 cursor-help"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </span>
    </span>
  );
}

export function Settings({ status, refreshStatus }: SettingsProps) {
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
  const [settingsTab, setSettingsTab] = useState<
    'account' | 'appearance' | 'enrichment' | 'playlists' | 'security'
  >('account');

  useEffect(() => {
    if (isSimple && (settingsTab === 'enrichment' || settingsTab === 'playlists')) {
      setSettingsTab('account');
    }
  }, [isSimple, settingsTab]);
  // Spotify & sync state
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [hasSecret, setHasSecret] = useState(false);
  const [publicUrl, setPublicUrl] = useState('');
  const [playlistNamePrefix, setPlaylistNamePrefix] = useState('');
  const [prefixBusy, setPrefixBusy] = useState(false);
  const [prefixNotice, setPrefixNotice] = useState<string | null>(null);
  const [redirectUri, setRedirectUri] = useState('');
  const [syncInterval, setSyncInterval] = useState(10);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copied, setCopied] = useState(false);

  // Enrichment state
  const [enrichmentAutoRun, setEnrichmentAutoRun] = useState(true);
  const [aiAutoTag, setAiAutoTag] = useState(true);
  const [musicbrainzEnabled, setMusicbrainzEnabled] = useState(true);
  const [itunesEnabled, setItunesEnabled] = useState(true);
  const [deezerBpmEnabled, setDeezerBpmEnabled] = useState(true);
  const [aiTagNotice, setAiTagNotice] = useState<string | null>(null);
  const [forceAiRetag, setForceAiRetag] = useState(false);
  const [forceFreeRescan, setForceFreeRescan] = useState(false);
  const [passcodeEnabled, setPasscodeEnabled] = useState(false);
  const [newPasscode, setNewPasscode] = useState('');
  const [passcodeNotice, setPasscodeNotice] = useState<string | null>(null);
  const [playHistoryNotice, setPlayHistoryNotice] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [playHistoryBusy, setPlayHistoryBusy] = useState(false);
  const [lastfmApiKey, setLastfmApiKey] = useState('');
  const [hasLastfmKey, setHasLastfmKey] = useState(false);
  const [aiProvider, setAiProvider] = useState<AiProviderType>('none');
  const [aiApiKey, setAiApiKey] = useState('');
  const [hasAiKey, setHasAiKey] = useState(false);
  const [aiModel, setAiModel] = useState('');
  const [aiBaseUrl, setAiBaseUrl] = useState('');

  const [enrichSaved, setEnrichSaved] = useState(false);
  const [lastfmTest, setLastfmTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [aiTest, setAiTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingLastfm, setTestingLastfm] = useState(false);
  const [testingAi, setTestingAi] = useState(false);

  // Backup & Restore state
  const [snapshots, setSnapshots] = useState<ServerSnapshotInfo[]>([]);
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [backupMessage, setBackupMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);

  const loadSnapshots = () => {
    api
      .getBackupSnapshots()
      .then((res) => setSnapshots(res.snapshots))
      .catch(() => {});
  };

  useEffect(() => {
    loadSnapshots();
    api.getSettings().then((s) => {
      setClientId(s.spotifyClientId);
      setHasSecret(s.hasSpotifyClientSecret);
      setPublicUrl(s.publicUrl);
      setPlaylistNamePrefix(s.playlistNamePrefix || '');
      setRedirectUri(s.redirectUri);
      setSyncInterval(s.syncIntervalMinutes);
      setEnrichmentAutoRun(s.enrichmentAutoRun);
      setAiAutoTag(s.aiAutoTag ?? true);
      setMusicbrainzEnabled(s.musicbrainzEnabled);
      setItunesEnabled(s.itunesEnabled);
      setDeezerBpmEnabled(s.deezerBpmEnabled ?? true);
      setPasscodeEnabled(s.passcodeEnabled);
      setHasLastfmKey(s.hasLastfmApiKey);
      setAiProvider(s.aiProvider);
      setHasAiKey(s.hasAiApiKey);
      setAiModel(s.aiModel);
      setAiBaseUrl(s.aiBaseUrl);
    });
  }, []);

  const handleSaveCore = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.saveSettings({
      spotifyClientId: clientId,
      spotifyClientSecret: clientSecret || undefined,
      publicUrl,
      playlistNamePrefix,
      syncIntervalMinutes: syncInterval,
    });
    setRedirectUri(res.redirectUri);
    setClientSecret('');
    if (clientSecret) setHasSecret(true);
    setSavedNotice(true);
    await refreshStatus();
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleApplyPrefix = async (prefixValue: string) => {
    setPrefixBusy(true);
    setPrefixNotice(null);
    try {
      const res = await api.applyPlaylistPrefix(prefixValue);
      setPlaylistNamePrefix(prefixValue);
      setPrefixNotice(
        res.updatedCount > 0
          ? `Saved prefix "${prefixValue || '(none)'}" and renamed ${res.updatedCount} existing Spotify playlist${res.updatedCount === 1 ? '' : 's'}.`
          : `Saved prefix "${prefixValue || '(none)'}" for all future playlists.`
      );
    } catch (err) {
      setPrefixNotice(err instanceof Error ? err.message : 'Failed to apply prefix');
    } finally {
      setPrefixBusy(false);
    }
  };

  const handleSaveEnrichment = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.saveSettings({
      enrichmentAutoRun,
      aiAutoTag,
      musicbrainzEnabled,
      itunesEnabled,
      deezerBpmEnabled,
      lastfmApiKey: lastfmApiKey || undefined,
      aiProvider,
      aiApiKey: aiApiKey || undefined,
      aiModel,
      aiBaseUrl,
    });
    if (lastfmApiKey) setHasLastfmKey(true);
    if (aiApiKey) setHasAiKey(true);
    setLastfmApiKey('');
    setAiApiKey('');
    setEnrichSaved(true);
    await refreshStatus();
    setTimeout(() => setEnrichSaved(false), 2500);
  };

  const handleProviderChange = (next: AiProviderType) => {
    setAiProvider(next);
    setAiModel(DEFAULT_MODELS[next]);
    setAiTest(null);
  };

  const handleTestLastfm = async () => {
    setTestingLastfm(true);
    setLastfmTest(null);
    try {
      const res = await api.testLastFm(lastfmApiKey || undefined);
      setLastfmTest(res);
    } catch (err) {
      setLastfmTest({ ok: false, message: err instanceof Error ? err.message : 'Test failed' });
    } finally {
      setTestingLastfm(false);
    }
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setAiTest(null);
    try {
      const res = await api.testAi({
        provider: aiProvider,
        apiKey: aiApiKey || undefined,
        model: aiModel || undefined,
        baseUrl: aiBaseUrl || undefined,
      });
      setAiTest(res);
    } catch (err) {
      setAiTest({ ok: false, message: err instanceof Error ? err.message : 'AI test failed' });
    } finally {
      setTestingAi(false);
    }
  };

  const handleRunEnrichment = async () => {
    await api.triggerEnrichment(200, false);
    await refreshStatus();
  };

  const handleStopEnrichment = async () => {
    await api.stopEnrichment();
    await refreshStatus();
  };

  const handleDisconnect = async () => {
    await api.disconnectSpotify();
    await refreshStatus();
  };

  const handleFullResync = async () => {
    await api.triggerSync('full');
    await refreshStatus();
  };

  const copyRedirect = async () => {
    await navigator.clipboard.writeText(redirectUri);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveSnapshot = async () => {
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const res = await api.createBackupSnapshot(snapshotLabel.trim() || undefined);
      setSnapshotLabel('');
      loadSnapshots();
      setBackupMessage({
        ok: true,
        text: `Saved snapshot ${res.snapshot.filename} (${res.snapshot.counts.tracks} tracks, ${res.snapshot.counts.playlists} playlists).`,
      });
    } catch (err) {
      setBackupMessage({ ok: false, text: err instanceof Error ? err.message : 'Snapshot failed' });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreSnapshot = async (filename: string, mode: 'merge' | 'replace') => {
    if (
      mode === 'replace' &&
      !window.confirm(
        `Replace all local tracks, tags, and managed playlists with snapshot "${filename}"? (Your Spotify login stays intact.)`
      )
    ) {
      return;
    }
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const res = await api.restoreBackupSnapshot(filename, mode);
      await refreshStatus();
      setBackupMessage({
        ok: true,
        text: `Restored (${mode}): ${res.restoredTracks} tracks, ${res.restoredPlaylists} playlists, ${res.restoredOverrides} overrides.`,
      });
    } catch (err) {
      setBackupMessage({ ok: false, text: err instanceof Error ? err.message : 'Restore failed' });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDeleteSnapshot = async (filename: string) => {
    await api.deleteBackupSnapshot(filename);
    loadSnapshots();
  };

  const handleUploadBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupBusy(true);
    setBackupMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.restoreBackupPayload(parsed, 'merge');
      await refreshStatus();
      setBackupMessage({
        ok: true,
        text: `Imported backup "${file.name}" (merge): ${res.restoredTracks} tracks, ${res.restoredPlaylists} playlists.`,
      });
    } catch (err) {
      setBackupMessage({ ok: false, text: err instanceof Error ? err.message : 'Invalid backup file' });
    } finally {
      setBackupBusy(false);
      e.target.value = '';
    }
  };

  const enrichRunning = status?.enrichmentState.running;
  const totalTracks = status?.stats.totalTracks || 0;
  const enrichedTracks = status?.stats.enrichedTracks || 0;
  const coveragePct = totalTracks > 0 ? Math.round((enrichedTracks / totalTracks) * 100) : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Settings</h1>
          <p className="mt-1 text-sm text-slate-400">
            {isSimple
              ? 'Manage your Spotify connection, live sync schedule, theme, and backups.'
              : 'Configure Spotify OAuth, appearance, enrichment providers, playlists, play history, and backups.'}
          </p>
        </div>
        <Link
          to="/setup"
          title="Open the guided 4-step Spotify OAuth setup"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#131822] px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 self-start sm:self-auto"
        >
          <Wand2 className="h-3.5 w-3.5 text-amber-400" />
          Setup Wizard
        </Link>
      </div>

      {/* Settings Category Buckets */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-800 bg-[#131822] p-1.5">
        {(
          isSimple
            ? ([
                { id: 'account', label: 'Spotify & Sync' },
                { id: 'appearance', label: 'Appearance & Mode' },
                { id: 'security', label: 'Backups & Security' },
              ] as const)
            : ([
                { id: 'account', label: 'Connections & API Keys' },
                { id: 'enrichment', label: 'Enrichment (Basic & Advanced)' },
                { id: 'appearance', label: 'Appearance & Layout' },
                { id: 'playlists', label: 'Playlists & Play History' },
                { id: 'security', label: 'Backups & Security' },
              ] as const)
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSettingsTab(t.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
              settingsTab === t.id
                ? 'bg-emerald-500 text-slate-950 font-semibold shadow-sm'
                : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Spotify Account Connection */}
      {settingsTab === 'account' && (
      <div className="rounded-2xl border border-slate-800 bg-[#131822] p-6">
        <h2 className="text-base font-semibold text-white">Spotify Account</h2>
        <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          {status?.spotifyConnected && status.user ? (
            <>
              <div className="flex items-center gap-3">
                {status.user.avatarUrl ? (
                  <img
                    src={status.user.avatarUrl}
                    alt={status.user.displayName}
                    className="h-11 w-11 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/20 text-sm font-bold text-emerald-300">
                    {status.user.displayName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="text-sm font-semibold text-white">{status.user.displayName}</div>
                  <div className="text-xs text-slate-400">{status.user.email || status.user.id}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/setup"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Refresh Permissions
                </Link>
                <button
                  type="button"
                  onClick={handleFullResync}
                  disabled={status.syncState.running}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${status.syncState.running ? 'animate-spin' : ''}`} />
                  Full Resync
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              </div>
            </>
          ) : (
            <div className="flex w-full items-center justify-between">
              <span className="text-sm text-slate-400">No Spotify account connected.</span>
              <a
                href="/api/auth/login"
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Connect Spotify
              </a>
            </div>
          )}
        </div>
      </div>
      )}

      {/* Appearance & Navigation Layout */}
      {settingsTab === 'appearance' && (
      <div className="rounded-2xl border border-slate-800 bg-[#131822] p-6 space-y-5">
        {/* Interface Mode: Simple vs Advanced */}
        <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-white">Interface Mode</div>
              <div className="text-xs text-slate-400">
                Switch between clean classic Simple Mode and the full Advanced Curation Studio.
                Nothing is ever deleted when switching.
              </div>
            </div>
            <div className="grid grid-cols-2 rounded-xl border border-slate-800 bg-[#131822] p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setUiMode('simple')}
                className={`rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                  isSimple
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Simple
              </button>
              <button
                type="button"
                onClick={() => setUiMode('advanced')}
                className={`rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                  !isSimple
                    ? 'bg-violet-500 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Advanced
              </button>
            </div>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 text-[11px]">
            <div
              className={`rounded-lg border p-2.5 ${
                isSimple
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                  : 'border-slate-800 bg-[#131822] text-slate-400'
              }`}
            >
              <strong className="text-white">Simple Mode:</strong> Classic Liked Songs Manager —
              4-item nav, 1-click playlists (Mood, Genre, Decade, Nationality, Liked At), clean
              library table, zero clutter.
            </div>
            <div
              className={`rounded-lg border p-2.5 ${
                !isSimple
                  ? 'border-violet-500/40 bg-violet-500/10 text-violet-100'
                  : 'border-slate-800 bg-[#131822] text-slate-400'
              }`}
            >
              <strong className="text-white">Advanced Mode:</strong> Full MIR Curation Studio —
              Sonic DNA, AI Prompt Studio, Public DNA Consensus, Progressive Inject, Discover,
              Triage, Visual Brain, Analytics &amp; Rule Builder.
            </div>
          </div>
        </div>

        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Palette className="h-4 w-4 text-emerald-400" />
            Appearance, Themes &amp; Navigation Layout
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Switch themes and navigation chrome instantly — saved automatically per browser.
          </p>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-300">Theme</div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {THEME_OPTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTheme(t.id)}
                className={`flex items-start gap-3 rounded-xl border p-3 text-left transition cursor-pointer ${
                  theme === t.id
                    ? 'border-emerald-500/70 bg-emerald-500/10'
                    : 'border-slate-800 bg-[#0B0E14] hover:border-slate-700'
                }`}
              >
                <div
                  className="mt-0.5 h-7 w-7 shrink-0 rounded-lg border border-white/15 shadow-inner"
                  style={{
                    background: `linear-gradient(135deg, ${t.previewBg} 45%, ${t.previewAccent} 100%)`,
                  }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">{t.label}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                    {t.description}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-300">Navigation Bar Mode</div>
          <div className="grid gap-2.5 sm:grid-cols-4">
            {NAV_LAYOUT_OPTIONS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setNavLayout(l.id)}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                  navLayout === l.id
                    ? 'border-emerald-500/70 bg-emerald-500/10'
                    : 'border-slate-800 bg-[#0B0E14] hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-semibold text-white">{l.label}</div>
                <div className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                  {l.description}
                </div>
              </button>
            ))}
          </div>
        </div>

        {navLayout === 'sidebar' && (
          <div className="space-y-2 pt-2 border-t border-slate-800/70">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Left Sidebar Width ({sidebarWidth}px)
              </span>
              <button
                type="button"
                onClick={() => setSidebarWidth(240)}
                className="text-[11px] text-emerald-400 hover:underline cursor-pointer"
              >
                Reset (240px)
              </button>
            </div>
            <input
              type="range"
              min={185}
              max={360}
              step={5}
              value={sidebarWidth}
              onChange={(e) => setSidebarWidth(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
            <p className="text-[11px] text-slate-500">
              Tip: You can also drag the right edge of the Left Sidebar directly (double-click to
              reset).
            </p>
          </div>
        )}
      </div>
      )}

      {/* Playlist Naming Prefix & Spotify Folder Organization */}
      {settingsTab === 'playlists' && (
      <div className="rounded-2xl border border-slate-800 bg-[#131822] p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Playlist Naming Prefix &amp; Spotify Folders
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Prefix every Spotilike-managed Spotify playlist so they stay grouped together in your
            Spotify sidebar — making them effortless to drag into a Spotify Desktop folder (they
            keep auto-updating inside folders forever).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { label: 'No Prefix', value: '' },
            { label: '[SL] ', value: '[SL] ' },
            { label: '⚡ ', value: '⚡ ' },
            { label: 'Spotilike — ', value: 'Spotilike — ' },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setPlaylistNamePrefix(preset.value)}
              className={`rounded-lg border px-2.5 py-1 text-xs transition cursor-pointer ${
                playlistNamePrefix === preset.value
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 font-semibold'
                  : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={playlistNamePrefix}
            onChange={(e) => setPlaylistNamePrefix(e.target.value)}
            placeholder="e.g. [SL]  or  Spotilike — "
            className="flex-1 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={prefixBusy}
            onClick={() => handleApplyPrefix(playlistNamePrefix)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            {prefixBusy ? 'Applying...' : 'Save & Rename Existing'}
          </button>
        </div>

        {prefixNotice && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
            {prefixNotice}
          </div>
        )}
      </div>
      )}

      {/* Metadata Enrichment Providers */}
      {settingsTab === 'enrichment' && (
      <form
        onSubmit={handleSaveEnrichment}
        className="space-y-5"
      >
        {/* Top Pipeline Status & Global Progress */}
        <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-3">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                <Sparkles className="h-4 w-4 text-amber-400" />
                Metadata Enrichment &amp; Sonic DNA
                <SettingTip
                  text="Spotilike enriches every liked track once and caches it permanently in SQLite. Works 100% free without AI, or plug in an AI provider for bespoke vibes and song-level Valence/Arousal/Key precision."
                />
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Base coverage:{' '}
                <strong className="text-white">
                  {enrichedTracks.toLocaleString()}/{totalTracks.toLocaleString()} ({coveragePct}%)
                </strong>{' '}
                • Measured BPM:{' '}
                <strong className="text-emerald-300">
                  {(status?.stats.bpmMeasuredTracks ?? 0).toLocaleString()}
                </strong>{' '}
                • AI Deep-Tagged:{' '}
                <strong className="text-amber-300">
                  {(status?.stats.aiTaggedTracks ?? 0).toLocaleString()}
                </strong>
              </p>
            </div>
            {enrichRunning && (
              <button
                type="button"
                onClick={handleStopEnrichment}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer self-start sm:self-auto"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop ({status?.enrichmentState.processed}/{status?.enrichmentState.totalTarget})
              </button>
            )}
          </div>

          {enrichRunning && status?.enrichmentState && (
            <div className="rounded-xl border border-amber-500/20 bg-[#0B0E14] p-3 text-xs">
              <div className="flex items-center justify-between text-slate-300">
                <span className="truncate">
                  Running:{' '}
                  <strong className="text-white">
                    {status.enrichmentState.currentTrack || '...'}
                  </strong>
                </span>
                <span className="font-mono text-amber-300">
                  {status.enrichmentState.processed}/{status.enrichmentState.totalTarget}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-amber-400 transition-all"
                  style={{
                    width: `${
                      status.enrichmentState.totalTarget > 0
                        ? Math.round(
                            (status.enrichmentState.processed /
                              status.enrichmentState.totalTarget) *
                              100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {aiTagNotice && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
              {aiTagNotice}
            </div>
          )}

          {/* How Free + AI Layer Together (Non-Destructive Guarantee) */}
          <div className="rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-[11px] text-slate-300 leading-relaxed">
            <strong className="text-emerald-300">Safe to run both (never overwrites):</strong>{' '}
            <strong>Free Enrichment</strong> provides authoritative{' '}
            <span className="text-slate-100">Artist Nationality</span> (MusicBrainz),{' '}
            <span className="text-slate-100">Primary Genres</span> (iTunes), and{' '}
            <span className="text-slate-100">Real Studio BPM</span> (Deezer).{' '}
            <strong>AI Deep Tagging</strong> layers on top — keeping your real Deezer BPM &amp;
            nationality while adding{' '}
            <span className="text-amber-200">
              song-accurate moods, specific subgenres, bespoke vibes, and song-level Valence /
              Arousal / Camelot Key
            </span>
            . Order doesn&apos;t matter: running Free after AI only upgrades BPM without touching
            your AI tags.
          </div>
        </div>

        {/* SECTION 1: BASIC ENRICHMENT (CORE SPOTILIKE — FREE, ZERO AI REQUIRED) */}
        <div className="rounded-2xl border border-emerald-500/25 bg-[#131822] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                <span>Basic Enrichment (Core Genres, Moods &amp; Origins)</span>
                <SettingTip
                  impact="Recommended"
                  text="The original core of Spotilike: zero-key MusicBrainz artist nationalities + iTunes primary genres + automatic sync enrichment. Works 100% free without AI."
                />
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Everything you need for Genres, Moods, Decades, and Nationalities — 100% free.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await api.repairUntaggedTracks();
                    await refreshStatus();
                  } catch {
                    // handled by status bar
                  }
                }}
                disabled={enrichRunning || totalTracks === 0}
                title="What it does: Inherits genres from sibling tracks by the same artist and re-scans untagged Remaster/feat. tracks. When needed: Only if you notice tracks missing genre tags."
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                Fix Untagged
              </button>
              <button
                type="button"
                onClick={handleRunEnrichment}
                disabled={enrichRunning || totalTracks === 0}
                title="What it does: Runs enabled free sources on any pending unenriched tracks right now. When needed: Automatic on sync, so only click if pending tracks remain."
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <Play className="h-3 w-3 fill-current" />
                Run Pending
              </button>
            </div>
          </div>

          {/* 4 Clean Free Toggles (including Auto-Enrich & Auto Deezer BPM) */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-3 cursor-pointer">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  Auto-Enrich New Likes
                  <SettingTip
                    impact="Recommended"
                    text="Purpose: Automatically enriches every new song you like on Spotify after live syncs. Needed? Yes — keeps your playlists, moods, and Sonic DNA up to date hands-free."
                  />
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Runs enabled free sources automatically after every sync.
                </div>
              </div>
              <input
                type="checkbox"
                checked={enrichmentAutoRun}
                onChange={(e) => setEnrichmentAutoRun(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
              />
            </label>

            <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-3 cursor-pointer">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  Deezer Measured BPM (Auto)
                  <SettingTip
                    impact="Recommended"
                    text="Purpose: Pulls real studio-measured BPM from Deezer's free public API on new likes (0 AI tokens). How it helps: Powers accurate BPM sorting, Sonic Octagon tempo, and DJ Harmonic Flow. Needed? Strongly recommended — big accuracy boost for free."
                  />
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Auto-fetches real tempo on new likes without using AI.
                </div>
              </div>
              <input
                type="checkbox"
                checked={deezerBpmEnabled}
                onChange={(e) => setDeezerBpmEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
              />
            </label>

            <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-3 cursor-pointer">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  MusicBrainz Artist Origins
                  <SettingTip
                    impact="Recommended"
                    text="Purpose: Resolves each artist's country/nationality and canonical tags (cached permanently per artist). How it helps: Powers Nationality playlists and the World Sound Map. Needed? Yes for global stats."
                  />
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Artist nationality &amp; canonical tags (cached per artist).
                </div>
              </div>
              <input
                type="checkbox"
                checked={musicbrainzEnabled}
                onChange={(e) => setMusicbrainzEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
              />
            </label>

            <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-3 cursor-pointer">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  iTunes Primary Genres
                  <SettingTip
                    impact="Recommended"
                    text="Purpose: Queries Apple's free public catalog (stripping Remaster/feat. suffixes) for clean primary genres. How it helps: Ensures almost zero untagged songs even without AI. Needed? Yes — best free genre baseline."
                  />
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  Clean zero-key primary genres with Remaster stripping.
                </div>
              </div>
              <input
                type="checkbox"
                checked={itunesEnabled}
                onChange={(e) => setItunesEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500"
              />
            </label>
          </div>

          {/* Manual Free Deep Sonic Scan (Parity with AI Deep Tagging!) */}
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  Manual Free Deep Sonic Scan (Backfill Existing Songs)
                  <SettingTip
                    text="Purpose: Backfills real studio-measured Deezer BPM + baseline Sonic DNA on older songs already in your library (0 AI tokens). Run once on your existing library; new likes are handled automatically when Deezer Measured BPM is enabled above."
                  />
                </div>
                <div className="text-[11px] text-slate-400">
                  Measured BPM:{' '}
                  <strong className="text-emerald-300">
                    {(status?.stats.bpmMeasuredTracks ?? 0).toLocaleString()} /{' '}
                    {totalTracks.toLocaleString()}
                  </strong>{' '}
                  tracks • 100% free, skips already scanned tracks unless forced.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(() => {
                  const freeRem = forceFreeRescan
                    ? totalTracks
                    : Math.max(0, totalTracks - (status?.stats.bpmMeasuredTracks ?? 0));
                  return [
                    { label: 'Scan Next 100', limit: 100 },
                    { label: `Scan All (${freeRem})`, limit: 5000 },
                  ].map((btn) => (
                    <button
                      key={btn.limit}
                      type="button"
                      disabled={enrichRunning || totalTracks === 0 || freeRem === 0}
                      onClick={async () => {
                        setAiTagNotice(null);
                        try {
                          await api.triggerFreeDeepScan(btn.limit, forceFreeRescan);
                          setAiTagNotice(
                            `Started Free Deep Sonic Scan (${btn.label}) — watch live progress above!`
                          );
                          await refreshStatus();
                        } catch (err) {
                          setAiTagNotice(
                            err instanceof Error ? err.message : 'Failed to start free deep scan'
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      {btn.label}
                    </button>
                  ));
                })()}
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={forceFreeRescan}
                onChange={(e) => setForceFreeRescan(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-400"
              />
              Force re-scan already measured tracks
            </label>
          </div>
        </div>

        {/* SECTION 2: ADVANCED SONIC DNA & AI DEEP TAGGING */}
        <div className="rounded-2xl border border-amber-500/25 bg-[#131822] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                <Cpu className="h-4 w-4 text-amber-400" />
                <span>Advanced Sonic DNA &amp; AI Deep Tagging</span>
                <SettingTip
                  impact="High Impact"
                  text="Power-user mode: adds song-accurate moods, specific subgenres, bespoke vibes (e.g. Slow Burn, Late Night Drive), and song-level Valence/Arousal/Camelot Key. Configure your AI API key in the Connections & API Keys tab — or keep it disabled to use free Sonic DNA only."
                />
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Optional deep tagging — manage API keys in{' '}
                <button
                  type="button"
                  onClick={() => setSettingsTab('account')}
                  className="text-emerald-400 underline hover:text-emerald-300 cursor-pointer"
                >
                  Connections &amp; API Keys
                </button>
                .
              </p>
            </div>
            {aiProvider !== 'none' && (
              <button
                type="button"
                onClick={handleTestAi}
                disabled={testingAi}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
                {testingAi ? 'Testing...' : 'Test AI'}
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-400">Provider</label>
              <select
                value={aiProvider}
                onChange={(e) => handleProviderChange(e.target.value as AiProviderType)}
                className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
              >
                <option value="none">Disabled (Free APIs only)</option>
                <option value="gemini">Google Gemini</option>
                <option value="claude">Anthropic Claude</option>
                <option value="openai">OpenAI (ChatGPT / Codex)</option>
                <option value="openai_compatible">Custom OpenAI-Compatible (Ollama / OpenRouter)</option>
              </select>
            </div>
            {aiProvider !== 'none' && (
              <div>
                <label className="block text-[11px] font-medium text-slate-400">Model</label>
                <input
                  type="text"
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                  placeholder={DEFAULT_MODELS[aiProvider]}
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
                />
              </div>
            )}
          </div>

          {aiProvider !== 'none' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-400">
                  API Key {aiProvider === 'openai_compatible' ? '(Optional for Ollama)' : ''}
                </label>
                <input
                  type="password"
                  value={aiApiKey}
                  onChange={(e) => setAiApiKey(e.target.value)}
                  placeholder={hasAiKey ? '•••••••• (saved — leave blank to keep)' : 'Paste API Key'}
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
                />
              </div>
              {aiProvider === 'openai_compatible' && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-400">Base URL</label>
                  <input
                    type="url"
                    value={aiBaseUrl}
                    onChange={(e) => setAiBaseUrl(e.target.value)}
                    placeholder="http://192.168.1.237:11434/v1"
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {aiProvider !== 'none' && (
            <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-3 cursor-pointer">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  Auto-Use AI Tags on New Likes
                  <SettingTip
                    impact="Optional"
                    text="Purpose: Automatically AI-tags newly liked tracks once during sync. Turn OFF to spend 0 automatic tokens while keeping AI available for manual batch tagging, Prompt Studio, and Infusion."
                  />
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  When OFF, zero AI tokens are spent automatically — invoke manual tagging below
                  whenever you want.
                </div>
              </div>
              <input
                type="checkbox"
                checked={aiAutoTag}
                onChange={(e) => setAiAutoTag(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-amber-400"
              />
            </label>
          )}

          {aiProvider !== 'none' && (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    Manual Bespoke AI Deep Tagging (One-Time Per Track)
                    <SettingTip
                      text="Purpose: Batch-tags existing songs (25 tracks per single API call) with bespoke vibes, subgenres, accurate moods, and song-level Valence/Arousal/Camelot Key. Skips already AI-tagged tracks automatically to save tokens."
                    />
                  </div>
                  <div className="text-[11px] text-slate-400">
                    AI Sonic DNA:{' '}
                    <strong className="text-amber-300">
                      {(status?.stats.aiTaggedTracks ?? 0).toLocaleString()} /{' '}
                      {totalTracks.toLocaleString()}
                    </strong>{' '}
                    tracks • 25 songs per API call.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(() => {
                    const remaining = forceAiRetag
                      ? totalTracks
                      : Math.max(0, totalTracks - (status?.stats.aiTaggedTracks ?? 0));
                    const formatEst = (n: number) => {
                      const actual = Math.min(n, remaining);
                      const calls = Math.max(1, Math.ceil(actual / 25));
                      const kTok = Math.max(1, Math.round((actual * 120) / 1000));
                      return `~${calls} call${calls === 1 ? '' : 's'} · ~${kTok}k tok`;
                    };
                    return [
                      { label: 'Tag Next 50', limit: 50, est: formatEst(50) },
                      { label: 'Tag Next 200', limit: 200, est: formatEst(200) },
                      {
                        label: `Tag All (${remaining})`,
                        limit: 5000,
                        est: formatEst(remaining),
                      },
                    ].map((btn) => (
                      <button
                        key={btn.limit}
                        type="button"
                        disabled={enrichRunning || totalTracks === 0 || remaining === 0}
                        title={`Estimated usage: ${btn.est}`}
                        onClick={async () => {
                          setAiTagNotice(null);
                          try {
                            await api.triggerAiDeepTag(btn.limit, forceAiRetag);
                            setAiTagNotice(
                              `Started AI Deep Tagging (${btn.label}, ${btn.est}) — watch live progress above!`
                            );
                            await refreshStatus();
                          } catch (err) {
                            setAiTagNotice(
                              err instanceof Error
                                ? err.message
                                : 'Failed to start AI Deep Tagging'
                            );
                          }
                        }}
                        className="inline-flex flex-col items-start rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-left hover:bg-amber-500/25 disabled:opacity-40 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-200">
                          <Sparkles className="h-3 w-3" />
                          {btn.label}
                        </span>
                        <span className="text-[10px] text-amber-300/75">{btn.est}</span>
                      </button>
                    ));
                  })()}
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forceAiRetag}
                  onChange={(e) => setForceAiRetag(e.target.checked)}
                  className="h-3.5 w-3.5 accent-amber-400"
                />
                Force re-run on already AI-tagged tracks (uses extra tokens)
              </label>

              {/* Real Provider-Agnostic AI Usage Counter */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-500/15 pt-2.5 text-[11px] text-slate-400">
                <div>
                  Tracked AI usage (all features):{' '}
                  <strong className="text-slate-200">
                    {(status?.aiUsage?.calls ?? 0).toLocaleString()} calls
                  </strong>{' '}
                  •{' '}
                  <strong className="text-emerald-300">
                    {(status?.aiUsage?.totalTokens ?? 0).toLocaleString()} tokens
                  </strong>{' '}
                  <span className="text-slate-500">
                    ({(status?.aiUsage?.inputTokens ?? 0).toLocaleString()} in /{' '}
                    {(status?.aiUsage?.outputTokens ?? 0).toLocaleString()} out)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await api.resetAiUsage();
                    await refreshStatus();
                  }}
                  className="rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
                >
                  Reset Counter
                </button>
              </div>
            </div>
          )}

          {aiTest && (
            <div className={`text-xs ${aiTest.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
              {aiTest.message}
            </div>
          )}
        </div>

        {/* SECTION 3: OPTIONAL COMMUNITY TAGS (LAST.FM) */}
        <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                <span>3. Last.fm Community Tags &amp; Similarity</span>
                <SettingTip
                  impact="Nice-to-Have"
                  text="Purpose: Adds crowd-sourced Last.fm track tags and unlocks Last.fm similarity in Discover. Needed? Optional — safe to skip if you already use AI or are happy with iTunes + MusicBrainz + Deezer."
                />
              </div>
              <div className="text-xs text-slate-400">
                Optional free API key for extra community subgenres &amp; Discover similarity.
              </div>
            </div>
            <button
              type="button"
              onClick={handleTestLastfm}
              disabled={testingLastfm}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <FlaskConical className="h-3.5 w-3.5 text-emerald-400" />
              {testingLastfm ? 'Testing...' : 'Test Last.fm'}
            </button>
          </div>
          <input
            type="password"
            value={lastfmApiKey}
            onChange={(e) => setLastfmApiKey(e.target.value)}
            placeholder={hasLastfmKey ? '•••••••• (saved — leave blank to keep)' : 'Paste Last.fm API Key (optional)'}
            className="w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
          />
          {lastfmTest && (
            <div className={`text-xs ${lastfmTest.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
              {lastfmTest.message}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3">
          {enrichSaved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
              <Check className="h-3.5 w-3.5" /> Enrichment settings saved
            </span>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Save Enrichment Settings
          </button>
        </div>
      </form>
      )}

      {/* App & Sync Configuration + AI & Last.fm API Keys */}
      {settingsTab === 'account' && (
      <div className="space-y-5">
      <form onSubmit={handleSaveCore} className="rounded-2xl border border-slate-800 bg-[#131822] p-6 space-y-5">
        <h2 className="text-base font-semibold text-white">Spotify API Credentials &amp; Live Sync</h2>

        <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3">
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Active Spotify Redirect URI
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <code className="truncate text-xs text-emerald-300">{redirectUri}</code>
            <button
              type="button"
              onClick={copyRedirect}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-300">Spotify Client ID</label>
            <input
              type="text"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Spotify Client Secret</label>
            <input
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder={hasSecret ? '•••••••• (saved)' : 'Enter Client Secret'}
              className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              Public URL Override
              <SettingTip
                impact="Optional"
                text="Purpose: Only needed if you expose Spotilike behind an HTTPS reverse proxy (e.g. Nginx/Caddy/Cloudflare). Leave blank for normal LAN homelab usage."
              />
            </label>
            <input
              type="url"
              value={publicUrl}
              onChange={(e) => setPublicUrl(e.target.value)}
              placeholder="https://spotilike.yourdomain.com"
              className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              Live Sync Interval (Minutes)
              <SettingTip
                impact="Recommended"
                text="Purpose: Controls how often Spotilike checks Spotify for newly liked or unliked songs and refreshes your live playlists. 10 minutes is the ideal balance."
              />
            </label>
            <select
              value={syncInterval}
              onChange={(e) => setSyncInterval(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
            >
              <option value={5}>Every 5 minutes</option>
              <option value={10}>Every 10 minutes (Recommended)</option>
              <option value={15}>Every 15 minutes</option>
              <option value={30}>Every 30 minutes</option>
              <option value={60}>Every 60 minutes</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
              <Check className="h-3.5 w-3.5" /> Saved
            </span>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Save Spotify &amp; Sync Settings
          </button>
        </div>
      </form>

      {/* AI Provider & Last.fm API Keys Card (Advanced Mode only) */}
      {!isSimple && (
      <form onSubmit={handleSaveEnrichment} className="rounded-2xl border border-slate-800 bg-[#131822] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Cpu className="h-4 w-4 text-amber-400" />
              AI Provider &amp; Community API Keys
              <SettingTip
                impact="Optional"
                text="All third-party API keys live here. Spotilike works 100% free with zero keys; connect Gemini/Claude/OpenAI/Ollama or Last.fm anytime."
              />
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Manage your AI provider and optional Last.fm credentials in one place.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {aiProvider !== 'none' && (
              <button
                type="button"
                onClick={handleTestAi}
                disabled={testingAi}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                <FlaskConical className="h-3.5 w-3.5 text-amber-400" />
                {testingAi ? 'Testing...' : 'Test AI'}
              </button>
            )}
            <button
              type="button"
              onClick={handleTestLastfm}
              disabled={testingLastfm}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <FlaskConical className="h-3.5 w-3.5 text-emerald-400" />
              {testingLastfm ? 'Testing...' : 'Test Last.fm'}
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-300">AI Provider</label>
            <select
              value={aiProvider}
              onChange={(e) => handleProviderChange(e.target.value as AiProviderType)}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-white"
            >
              <option value="none">Disabled (Free APIs only)</option>
              <option value="gemini">Google Gemini</option>
              <option value="claude">Anthropic Claude</option>
              <option value="openai">OpenAI (ChatGPT / Codex)</option>
              <option value="openai_compatible">Custom OpenAI-Compatible (Ollama / OpenRouter)</option>
            </select>
          </div>
          {aiProvider !== 'none' && (
            <div>
              <label className="block text-xs font-medium text-slate-300">AI Model</label>
              <input
                type="text"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder={DEFAULT_MODELS[aiProvider]}
                className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-white"
              />
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {aiProvider !== 'none' && (
            <div>
              <label className="block text-xs font-medium text-slate-300">
                AI API Key {aiProvider === 'openai_compatible' ? '(Optional for Ollama)' : ''}
              </label>
              <input
                type="password"
                value={aiApiKey}
                onChange={(e) => setAiApiKey(e.target.value)}
                placeholder={hasAiKey ? '•••••••• (saved — leave blank to keep)' : 'Paste AI API Key'}
                className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-white placeholder:text-slate-600"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-300">
              Last.fm API Key (Optional)
            </label>
            <input
              type="password"
              value={lastfmApiKey}
              onChange={(e) => setLastfmApiKey(e.target.value)}
              placeholder={hasLastfmKey ? '•••••••• (saved — leave blank to keep)' : 'Paste Last.fm API Key'}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-white placeholder:text-slate-600"
            />
          </div>
        </div>

        {aiProvider === 'openai_compatible' && (
          <div>
            <label className="block text-xs font-medium text-slate-300">Custom Base URL</label>
            <input
              type="url"
              value={aiBaseUrl}
              onChange={(e) => setAiBaseUrl(e.target.value)}
              placeholder="http://192.168.1.237:11434/v1"
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-sm text-white placeholder:text-slate-600"
            />
          </div>
        )}

        {aiTest && (
          <div className={`text-xs ${aiTest.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
            {aiTest.message}
          </div>
        )}
        {lastfmTest && (
          <div className={`text-xs ${lastfmTest.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
            {lastfmTest.message}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          {enrichSaved && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
              <Check className="h-3.5 w-3.5" /> API Keys saved
            </span>
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Save API Keys
          </button>
        </div>
      </form>
      )}
      </div>
      )}

      {/* Full Backup & Restore */}
      {settingsTab === 'security' && (
      <div className="rounded-2xl border border-slate-800 bg-[#131822] p-6 space-y-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Archive className="h-4 w-4 text-sky-400" />
              Full Backup &amp; Restore
              <SettingTip
                impact="Recommended"
                text="Purpose: Creates a portable JSON snapshot of all tracks, AI tags, Sonic DNA, playlists, and overrides. Helpful before major edits or server migrations."
              />
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Back up all synced Liked Songs, enriched tags, managed playlists, rules, filters, and
              overrides so you can restore anytime.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/backup/export"
              download
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
            >
              <Download className="h-3.5 w-3.5" />
              Download JSON
            </a>
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Import JSON
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleUploadBackupFile}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Save Server Snapshot */}
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={snapshotLabel}
            onChange={(e) => setSnapshotLabel(e.target.value)}
            placeholder="Optional snapshot label (e.g. before-playlist-cleanup)"
            className="flex-1 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-xs text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="button"
            disabled={backupBusy}
            onClick={handleSaveSnapshot}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-sky-500/20 border border-sky-500/30 px-4 py-2 text-xs font-medium text-sky-300 hover:bg-sky-500/30 disabled:opacity-50 cursor-pointer"
          >
            <HardDrive className="h-3.5 w-3.5" />
            Save Server Snapshot
          </button>
        </div>

        {backupMessage && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs ${
              backupMessage.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
          >
            {backupMessage.text}
          </div>
        )}

        {/* Saved Server Snapshots List */}
        {snapshots.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Server Snapshots (/app/data/backups)
            </div>
            {snapshots.map((snap) => (
              <div
                key={snap.filename}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#0B0E14] px-3.5 py-2.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="truncate font-mono text-xs text-slate-200">{snap.filename}</div>
                  <div className="text-[11px] text-slate-500">
                    {(snap.sizeBytes / 1024).toFixed(1)} KB •{' '}
                    {new Date(snap.modifiedAt).toLocaleString()}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => handleRestoreSnapshot(snap.filename, 'merge')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" /> Merge
                  </button>
                  <button
                    type="button"
                    disabled={backupBusy}
                    onClick={() => handleRestoreSnapshot(snap.filename, 'replace')}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSnapshot(snap.filename)}
                    className="rounded-lg p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Play-Count Tracker & Spotify Streaming History Importer */}
      {settingsTab === 'playlists' && (
      <div className="rounded-2xl border border-slate-800 bg-[#131822] p-6 space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-white">
              Personal Play Counts &amp; Streaming History Import
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Spotilike polls Spotify Recently Played every 20 minutes automatically. You can also
              upload your Spotify <code>Streaming_History_Audio_*.json</code> files to backfill
              lifetime play counts!
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={playHistoryBusy || !status?.spotifyConnected}
              onClick={async () => {
                setPlayHistoryBusy(true);
                setPlayHistoryNotice(null);
                try {
                  const res = await api.pollRecentlyPlayed();
                  setPlayHistoryNotice({
                    ok: true,
                    text: `Scanned ${res.scanned} recent listens (${res.recorded} new plays recorded).`,
                  });
                } catch (err) {
                  setPlayHistoryNotice({
                    ok: false,
                    text: err instanceof Error ? err.message : 'Poll failed',
                  });
                } finally {
                  setPlayHistoryBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${playHistoryBusy ? 'animate-spin' : ''}`} />
              Poll Recent Plays
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Import History JSON
              <input
                type="file"
                multiple
                accept="application/json,.json"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length === 0) return;
                  setPlayHistoryBusy(true);
                  setPlayHistoryNotice(null);
                  try {
                    const combined: unknown[] = [];
                    for (const f of files) {
                      const parsed = JSON.parse(await f.text());
                      if (Array.isArray(parsed)) combined.push(...parsed);
                    }
                    const res = await api.importStreamingHistory(combined);
                    setPlayHistoryNotice({
                      ok: true,
                      text: `Imported ${files.length} file(s): ${res.newPlaysRecorded.toLocaleString()} new plays recorded across ${res.matchedToLibrary.toLocaleString()} matched listens.`,
                    });
                  } catch (err) {
                    setPlayHistoryNotice({
                      ok: false,
                      text: err instanceof Error ? err.message : 'Import failed',
                    });
                  } finally {
                    setPlayHistoryBusy(false);
                    e.target.value = '';
                  }
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>
        {playHistoryNotice && (
          <div
            className={`rounded-xl border px-3.5 py-2 text-xs ${
              playHistoryNotice.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
          >
            {playHistoryNotice.text}
          </div>
        )}
      </div>
      )}

      {/* Optional App Passcode Lock */}
      {settingsTab === 'security' && (
      <div className="rounded-2xl border border-slate-800 bg-[#131822] p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Security: Optional App Passcode Lock
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Protect Spotilike with a passcode if you expose it behind an internet-facing reverse
            proxy. Status:{' '}
            <strong className={passcodeEnabled ? 'text-emerald-400' : 'text-slate-300'}>
              {passcodeEnabled ? 'Enabled' : 'Disabled'}
            </strong>
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="password"
            value={newPasscode}
            onChange={(e) => setNewPasscode(e.target.value)}
            placeholder="Enter new passcode (min 4 chars)"
            className="flex-1 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-xs text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="button"
            onClick={async () => {
              if (newPasscode.trim().length < 4) {
                setPasscodeNotice('Passcode must be at least 4 characters.');
                return;
              }
              const res = await api.setPasscode(newPasscode.trim());
              setPasscodeEnabled(res.enabled);
              setNewPasscode('');
              setPasscodeNotice('Passcode enabled.');
              await refreshStatus();
            }}
            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            Set Passcode
          </button>
          {passcodeEnabled && (
            <button
              type="button"
              onClick={async () => {
                await api.setPasscode('');
                setPasscodeEnabled(false);
                setPasscodeNotice('Passcode removed.');
                await refreshStatus();
              }}
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
            >
              Disable Lock
            </button>
          )}
        </div>
        {passcodeNotice && <div className="text-xs text-emerald-400">{passcodeNotice}</div>}
      </div>
      )}
    </div>
  );
}
