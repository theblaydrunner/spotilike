import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, LogOut, RefreshCw, Save, Wand2 } from 'lucide-react';
import { api, type AppStatus } from '../lib/api';

interface SettingsProps {
  status: AppStatus | null;
  refreshStatus: () => Promise<void>;
}

export function Settings({ status, refreshStatus }: SettingsProps) {
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [hasSecret, setHasSecret] = useState(false);
  const [publicUrl, setPublicUrl] = useState('');
  const [redirectUri, setRedirectUri] = useState('');
  const [syncInterval, setSyncInterval] = useState(10);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.getSettings().then((s) => {
      setClientId(s.spotifyClientId);
      setHasSecret(s.hasSpotifyClientSecret);
      setPublicUrl(s.publicUrl);
      setRedirectUri(s.redirectUri);
      setSyncInterval(s.syncIntervalMinutes);
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.saveSettings({
      spotifyClientId: clientId,
      spotifyClientSecret: clientSecret || undefined,
      publicUrl,
      syncIntervalMinutes: syncInterval,
    });
    setRedirectUri(res.redirectUri);
    setClientSecret('');
    setHasSecret(true);
    setSavedNotice(true);
    await refreshStatus();
    setTimeout(() => setSavedNotice(false), 2500);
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

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Settings</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage your Spotify connection, live sync cadence, and server URL.
          </p>
        </div>
        <Link
          to="/setup"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-[#131822] px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
        >
          <Wand2 className="h-3.5 w-3.5 text-amber-400" />
          Setup Wizard
        </Link>
      </div>

      {/* Spotify Account Connection */}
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
              <div className="flex items-center gap-2">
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

      {/* App & Sync Configuration */}
      <form onSubmit={handleSave} className="rounded-2xl border border-slate-800 bg-[#131822] p-6 space-y-5">
        <h2 className="text-base font-semibold text-white">App & Live Sync Configuration</h2>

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
            <label className="block text-xs font-medium text-slate-300">
              Public URL Override (Optional)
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
            <label className="block text-xs font-medium text-slate-300">
              Live Sync Interval (Minutes)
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
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}
