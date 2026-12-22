import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Music2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api, type AppStatus } from '../lib/api';

interface SetupWizardProps {
  status: AppStatus | null;
  refreshStatus: () => Promise<void>;
}

export function SetupWizard({ status, refreshStatus }: SetupWizardProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlError = searchParams.get('error');
  const urlConnected = searchParams.get('connected') === '1';

  const [step, setStep] = useState<number>(1);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [hasExistingSecret, setHasExistingSecret] = useState(false);
  const [publicUrl, setPublicUrl] = useState('');
  const [redirectUri, setRedirectUri] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(urlError);

  useEffect(() => {
    api.getSettings().then((s) => {
      setClientId(s.spotifyClientId);
      setHasExistingSecret(s.hasSpotifyClientSecret);
      setPublicUrl(s.publicUrl);
      setRedirectUri(s.redirectUri);
    });
  }, []);

  useEffect(() => {
    if (urlConnected || status?.spotifyConnected) {
      if (status && status.stats.totalTracks > 0) {
        setStep(4);
      } else {
        setStep(3);
      }
    }
  }, [urlConnected, status?.spotifyConnected, status?.stats.totalTracks]);

  const effectiveRedirectUri = publicUrl.trim()
    ? `${publicUrl.trim().replace(/\/+$/, '')}/api/auth/callback`
    : redirectUri || `${window.location.origin.replace('://localhost', '://127.0.0.1')}/api/auth/callback`;

  const copyRedirectUri = async () => {
    await navigator.clipboard.writeText(effectiveRedirectUri);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveCredentials = async (andConnect: boolean) => {
    setError(null);
    if (!clientId.trim()) {
      setError('Please enter your Spotify Client ID.');
      return;
    }
    if (!clientSecret.trim() && !hasExistingSecret) {
      setError('Please enter your Spotify Client Secret.');
      return;
    }

    setSaving(true);
    try {
      await api.saveSettings({
        spotifyClientId: clientId.trim(),
        spotifyClientSecret: clientSecret.trim() || undefined,
        publicUrl: publicUrl.trim(),
      });
      await refreshStatus();
      if (andConnect) {
        window.location.href = '/api/auth/login';
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save credentials');
    } finally {
      setSaving(false);
    }
  };

  const handleInitialSync = async () => {
    setError(null);
    try {
      await api.triggerSync('full');
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start sync');
    }
  };

  const handleFinish = async () => {
    await api.saveSettings({ setupCompleted: true });
    await refreshStatus();
    navigate('/');
  };

  const steps = [
    { id: 1, label: 'Spotify App' },
    { id: 2, label: 'Credentials' },
    { id: 3, label: 'Initial Sync' },
    { id: 4, label: 'Ready' },
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-[#131822] shadow-lg shadow-emerald-500/10">
          <img src="/favicon.svg" alt="Spotilike" className="h-10 w-10" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Welcome to Spotilike</h1>
        <p className="mt-1.5 text-sm text-slate-400">
          Connect your Spotify Premium account in 4 quick steps — no manual .env editing required.
        </p>
      </div>

      {/* Progress Stepper */}
      <div className="mb-8 flex items-center justify-between rounded-xl border border-slate-800/80 bg-[#131822] px-4 py-3">
        {steps.map((s, idx) => {
          const active = step === s.id;
          const completed = step > s.id;
          return (
            <div key={s.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep(s.id)}
                className={`flex items-center gap-2 text-xs font-medium transition cursor-pointer ${
                  active ? 'text-white' : completed ? 'text-emerald-400' : 'text-slate-500'
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                    active
                      ? 'bg-emerald-500 text-slate-950'
                      : completed
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {completed ? <Check className="h-3.5 w-3.5" /> : s.id}
                </span>
                <span className="hidden sm:inline">{s.label}</span>
              </button>
              {idx < steps.length - 1 && (
                <div className="mx-2 hidden h-px w-8 bg-slate-800 sm:block" />
              )}
            </div>
          );
        })}
      </div>

      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>{error}</div>
        </div>
      )}

      {/* Step 1: Create Spotify Developer App */}
      {step === 1 && (
        <div className="rounded-2xl border border-slate-800 bg-[#131822] p-6 shadow-xl">
          <h2 className="text-lg font-semibold text-white">1. Create a Spotify Developer App</h2>
          <p className="mt-1 text-sm text-slate-400">
            Spotify requires a free Developer App under your Premium account to grant Spotilike live
            access to your Liked Songs.
          </p>

          <ol className="mt-5 space-y-3 text-sm text-slate-300">
            <li className="flex gap-3">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs text-slate-300">
                1
              </span>
              <span>
                Open the{' '}
                <a
                  href="https://developer.spotify.com/dashboard"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-emerald-400 hover:underline"
                >
                  Spotify Developer Dashboard <ExternalLink className="h-3 w-3" />
                </a>{' '}
                and click <strong className="text-white">Create app</strong>.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs text-slate-300">
                2
              </span>
              <span>
                Check <strong className="text-white">Web API</strong> and paste the exact{' '}
                <strong className="text-white">Redirect URI</strong> below:
              </span>
            </li>
          </ol>

          <div className="mt-4 rounded-xl border border-slate-700/80 bg-[#0B0E14] p-3">
            <div className="flex items-center justify-between gap-2">
              <code className="truncate text-xs text-emerald-300">{effectiveRedirectUri}</code>
              <button
                type="button"
                onClick={copyRedirectUri}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-medium text-slate-400">
              Optional: Reverse Proxy / Public URL override
            </label>
            <input
              type="url"
              value={publicUrl}
              onChange={(e) => setPublicUrl(e.target.value)}
              placeholder="https://spotilike.yourdomain.com"
              className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-500">
              Leave blank to auto-detect. For local HTTP testing, Spotify requires 127.0.0.1 instead
              of localhost.
            </p>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 cursor-pointer"
            >
              Next: Enter Credentials <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Enter Client ID & Secret + OAuth */}
      {step === 2 && (
        <div className="rounded-2xl border border-slate-800 bg-[#131822] p-6 shadow-xl">
          <h2 className="text-lg font-semibold text-white">2. Connect Your Spotify App</h2>
          <p className="mt-1 text-sm text-slate-400">
            Paste your <strong className="text-slate-200">Client ID</strong> and{' '}
            <strong className="text-slate-200">Client Secret</strong> from Spotify Developer Dashboard →
            Settings. Stored locally in your SQLite volume.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300">Spotify Client ID</label>
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="e.g. 9f2a1b3c4d5e..."
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Spotify Client Secret
              </label>
              <input
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder={
                  hasExistingSecret ? '•••••••••••• (already saved, leave blank to keep)' : 'Paste Client Secret'
                }
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-500/80" />
            Credentials never leave your server — they live in your mounted Docker SQLite database.
          </div>

          <div className="mt-6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rounded-xl border border-slate-800 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800/60 cursor-pointer"
            >
              Back
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveCredentials(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save & Connect Spotify'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Initial Liked Songs Sync */}
      {step === 3 && (
        <div className="rounded-2xl border border-slate-800 bg-[#131822] p-6 shadow-xl">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-400" />
            <div>
              <h2 className="text-lg font-semibold text-white">
                3. Spotify Connected as {status?.user?.displayName || 'You'}
              </h2>
              <p className="text-sm text-slate-400">
                Let's run your initial Liked Songs import into Spotilike's local library.
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-slate-800 bg-[#0B0E14] p-5 text-center">
            {status?.syncState.running ? (
              <div className="space-y-3">
                <RefreshCw className="mx-auto h-8 w-8 animate-spin text-emerald-400" />
                <div className="text-sm font-medium text-white">
                  Importing your Liked Songs...
                </div>
                <div className="text-xs text-slate-400">
                  Fetched <span className="font-semibold text-emerald-300">{status.syncState.fetched}</span>
                  {status.syncState.totalEstimate ? ` of ${status.syncState.totalEstimate}` : ''} tracks (
                  {status.syncState.added} new)
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <Music2 className="mx-auto h-8 w-8 text-emerald-400" />
                <div className="text-sm text-slate-300">
                  Imported tracks so far:{' '}
                  <span className="font-semibold text-white">{status?.stats.totalTracks || 0}</span>
                </div>
                <button
                  type="button"
                  onClick={handleInitialSync}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                  Start Initial Liked Songs Import
                </button>
              </div>
            )}
          </div>

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={() => setStep(4)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-5 py-2 text-sm font-medium text-white hover:bg-slate-700 cursor-pointer"
            >
              Continue <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Done */}
      {step === 4 && (
        <div className="rounded-2xl border border-emerald-500/30 bg-[#131822] p-6 text-center shadow-xl">
          <Sparkles className="mx-auto h-10 w-10 text-emerald-400" />
          <h2 className="mt-3 text-xl font-bold text-white">Spotilike is Live!</h2>
          <p className="mt-1.5 text-sm text-slate-400">
            Your library has{' '}
            <span className="font-semibold text-white">
              {status?.stats.totalTracks.toLocaleString() || 0}
            </span>{' '}
            liked songs synced and will automatically check for new likes every{' '}
            <span className="font-semibold text-emerald-300">
              {status?.syncIntervalMinutes || 10} minutes
            </span>
            .
          </p>

          <button
            type="button"
            onClick={handleFinish}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 cursor-pointer"
          >
            Open Dashboard <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
