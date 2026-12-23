import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Analytics } from './pages/Analytics';
import { Builder } from './pages/Builder';
import { Dashboard } from './pages/Dashboard';
import { Library } from './pages/Library';
import { Playlists } from './pages/Playlists';
import { Settings } from './pages/Settings';
import { SetupWizard } from './pages/SetupWizard';
import { Suggestions } from './pages/Suggestions';
import { api, type AppStatus } from './lib/api';

export function App() {
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [loaded, setLoaded] = useState(false);

  const refreshStatus = useCallback(async () => {
    try {
      const s = await api.getStatus();
      setStatus(s);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  // Poll faster while a sync or enrichment run is active
  useEffect(() => {
    const active = Boolean(status?.syncState.running || status?.enrichmentState.running);
    const ms = active ? 1500 : 15000;
    const id = setInterval(refreshStatus, ms);
    return () => clearInterval(id);
  }, [status?.syncState.running, status?.enrichmentState.running, refreshStatus]);

  const handleSyncNow = async () => {
    try {
      await api.triggerSync('incremental');
      await refreshStatus();
    } catch {
      // handled in status logs
    }
  };

  if (!loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0E14] text-sm text-slate-400">
        Loading Spotilike...
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout status={status} onSyncNow={handleSyncNow} />}>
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
          <Route path="/setup" element={<SetupWizard status={status} refreshStatus={refreshStatus} />} />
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
  );
}
