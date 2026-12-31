import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Layout } from './components/Layout';
import { Analytics } from './pages/Analytics';
import { Builder } from './pages/Builder';
import { Dashboard } from './pages/Dashboard';
import { Library } from './pages/Library';
import { Playlists } from './pages/Playlists';
import { Radar } from './pages/Radar';
import { Settings } from './pages/Settings';
import { SetupWizard } from './pages/SetupWizard';
import { Suggestions } from './pages/Suggestions';
import { Triage } from './pages/Triage';
import { Visual } from './pages/Visual';
import { api, type AppStatus } from './lib/api';
import { ThemeProvider } from './lib/theme';

export function App() {
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [locked, setLocked] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const lock = await api.getLockStatus();
      if (lock.enabled && !lock.unlocked) {
        setLocked(true);
        return;
      }
      setLocked(false);
      const s = await api.getStatus();
      setStatus(s);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    if (locked) return;
    const active = Boolean(status?.syncState.running || status?.enrichmentState.running);
    const ms = active ? 1500 : 15000;
    const id = setInterval(refreshStatus, ms);
    return () => clearInterval(id);
  }, [locked, status?.syncState.running, status?.enrichmentState.running, refreshStatus]);

  const handleSyncNow = async () => {
    try {
      await api.triggerSync('incremental');
      await refreshStatus();
    } catch {
      // handled in status logs
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockError(null);
    try {
      await api.unlockApp(passcodeInput);
      setPasscodeInput('');
      setLocked(false);
      await refreshStatus();
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Incorrect passcode');
    }
  };

  if (!loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0E14] text-sm text-slate-400">
        Loading Spotilike...
      </div>
    );
  }

  if (locked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0E14] p-4">
        <form
          onSubmit={handleUnlock}
          className="w-full max-w-sm rounded-2xl border border-slate-800 bg-[#131822] p-6 text-center shadow-2xl space-y-4"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-[#0B0E14] text-emerald-400">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Spotilike is Locked</h1>
            <p className="mt-1 text-xs text-slate-400">
              Enter your app passcode to unlock this instance.
            </p>
          </div>
          {unlockError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {unlockError}
            </div>
          )}
          <input
            type="password"
            autoFocus
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            placeholder="Enter passcode"
            className="w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-center text-sm text-white focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
          >
            Unlock
          </button>
        </form>
      </div>
    );
  }

  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
        <Route
          element={
            <Layout
              status={status}
              onSyncNow={handleSyncNow}
              onLocked={() => setLocked(true)}
            />
          }
        >
          <Route
            path="/"
            element={
              status && !status.setupCompleted && !status.spotifyConnected ? (
                <Navigate to="/setup" replace />
              ) : (
                <Dashboard status={status} onSyncNow={handleSyncNow} />
              )
            }
          />
          <Route
            path="/setup"
            element={<SetupWizard status={status} refreshStatus={refreshStatus} />}
          />
          <Route
            path="/playlists"
            element={<Playlists status={status} refreshStatus={refreshStatus} />}
          />
          <Route
            path="/builder"
            element={<Builder status={status} refreshStatus={refreshStatus} />}
          />
          <Route
            path="/discover"
            element={<Suggestions status={status} refreshStatus={refreshStatus} />}
          />
          <Route path="/triage" element={<Triage status={status} />} />
          <Route path="/radar" element={<Radar status={status} />} />
          <Route path="/visual" element={<Visual />} />
          <Route path="/brain" element={<Navigate to="/visual" replace />} />
          <Route path="/library" element={<Library />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route
            path="/settings"
            element={<Settings status={status} refreshStatus={refreshStatus} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}
