import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Disc3,
  ExternalLink,
  GitCompare,
  Heart,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import {
  api,
  type AlbumRadarEntry,
  type AppStatus,
  type ManagedPlaylist,
  type MissingAlbumTrack,
  type PlaylistArchive,
  type SetMathResponse,
  type SpotifyUserPlaylist,
} from '../lib/api';

interface RadarProps {
  status: AppStatus | null;
}

export function Radar({ status }: RadarProps) {
  const [tab, setTab] = useState<'archiver' | 'albums' | 'setmath'>('archiver');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Archiver state
  const [archives, setArchives] = useState<PlaylistArchive[]>([]);
  const [spotifyPlaylists, setSpotifyPlaylists] = useState<SpotifyUserPlaylist[]>([]);
  const [loadingSpotifyPl, setLoadingSpotifyPl] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [archiveName, setArchiveName] = useState('');
  const [archiveCadence, setArchiveCadence] = useState<'daily' | 'weekly'>('weekly');
  const [busyArchive, setBusyArchive] = useState<string | null>(null);

  // Album Completionist Radar state
  const [albums, setAlbums] = useState<AlbumRadarEntry[]>([]);
  const [minLiked, setMinLiked] = useState(3);
  const [scanningAlbumKey, setScanningAlbumKey] = useState<string | null>(null);
  const [scannedResult, setScannedResult] = useState<{
    key: string;
    albumTitle: string;
    totalAlbumTracks: number;
    missingTracks: MissingAlbumTrack[];
  } | null>(null);
  const [likedTracks, setLikedTracks] = useState<Set<string>>(new Set());

  // Audio preview player
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingPreview, setPlayingPreview] = useState<string | null>(null);

  // Set Math state
  const [managed, setManaged] = useState<ManagedPlaylist[]>([]);
  const [setA, setSetA] = useState('__all_liked__');
  const [setB, setSetB] = useState('__played_14d__');
  const [setMathOp, setSetMathOp] = useState<'a_minus_b' | 'overlap' | 'b_minus_a' | 'union'>(
    'a_minus_b'
  );
  const [setMathResult, setSetMathResult] = useState<SetMathResponse | null>(null);
  const [setMathPushName, setSetMathPushName] = useState('Fresh Rotation (A - B)');
  const [pushingSet, setPushingSet] = useState(false);

  const loadArchives = () => {
    api.getArchives().then((r) => setArchives(r.archives)).catch(() => {});
  };

  useEffect(() => {
    loadArchives();
    api.getPlaylists().then((r) => setManaged(r.managed)).catch(() => {});
  }, []);

  useEffect(() => {
    api.getAlbumRadar(minLiked).then((r) => setAlbums(r.albums)).catch(() => {});
  }, [minLiked]);

  useEffect(() => {
    if (tab === 'setmath') {
      api.compareSetMath(setA, setB).then(setSetMathResult).catch(() => {});
    }
  }, [tab, setA, setB]);

  useEffect(() => {
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, []);

  const togglePreview = (url: string | null) => {
    if (!url) return;
    if (playingPreview === url) {
      audioRef.current?.pause();
      setPlayingPreview(null);
      return;
    }
    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(url);
    audio.onended = () => setPlayingPreview(null);
    audio.play().catch(() => setPlayingPreview(null));
    audioRef.current = audio;
    setPlayingPreview(url);
  };

  const handleLoadSpotifyPlaylists = async () => {
    setError(null);
    setLoadingSpotifyPl(true);
    try {
      const res = await api.getUserSpotifyPlaylists();
      setSpotifyPlaylists(res.playlists);
      if (res.playlists[0] && !selectedSourceId) {
        setSelectedSourceId(res.playlists[0].id);
        setArchiveName(`${res.playlists[0].name} (Archive)`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Spotify playlists');
    } finally {
      setLoadingSpotifyPl(false);
    }
  };

  const handleCreateArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const chosen = spotifyPlaylists.find((p) => p.id === selectedSourceId);
    if (!selectedSourceId) {
      setError('Pick a Spotify playlist to archive first.');
      return;
    }
    setBusyArchive('creating');
    try {
      await api.createArchive({
        sourcePlaylistId: selectedSourceId,
        sourceName: chosen?.name || selectedSourceId,
        archiveName: archiveName.trim() || `${chosen?.name || 'Playlist'} (Archive)`,
        cadence: archiveCadence,
      });
      loadArchives();
      setNotice('Archive created and initial snapshot completed!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create archive');
    } finally {
      setBusyArchive(null);
    }
  };

  const handleSnapshotNow = async (id: string) => {
    setError(null);
    setNotice(null);
    setBusyArchive(id);
    try {
      const res = await api.snapshotArchive(id);
      loadArchives();
      setNotice(`Snapshot complete: ${res.addedCount} new tracks archived (${res.sourceCount} scanned).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Snapshot failed');
    } finally {
      setBusyArchive(null);
    }
  };

  const handleScanAlbum = async (album: AlbumRadarEntry) => {
    setError(null);
    setScanningAlbumKey(album.key);
    try {
      const res = await api.scanAlbumMissingTracks(album.primaryArtist, album.albumName);
      setScannedResult({ key: album.key, ...res });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to scan album tracklist');
    } finally {
      setScanningAlbumKey(null);
    }
  };

  const handleLikeMissing = async (track: MissingAlbumTrack) => {
    setError(null);
    setNotice(null);
    try {
      const res = await api.likeRadarTrack(track.title, track.artist);
      setLikedTracks((prev) => new Set(prev).add(`${track.artist}::${track.title}`));
      setNotice(`Added "${res.trackName}" (${res.albumName}) to your Spotify Liked Songs!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to like track');
    }
  };

  const handlePushSetMath = async () => {
    setError(null);
    setNotice(null);
    setPushingSet(true);
    try {
      const res = await api.pushSetMath({
        setA,
        setB,
        operation: setMathOp,
        playlistName: setMathPushName.trim() || 'Spotilike Set Math',
      });
      setNotice(`Created Spotify playlist with ${res.pushedCount} tracks!`);
      window.open(res.spotifyUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to push set');
    } finally {
      setPushingSet(false);
    }
  };

  const setOptions = [
    { value: '__all_liked__', label: 'All Liked Songs' },
    { value: '__played_14d__', label: 'Played in Last 14 Days' },
    { value: '__played_30d__', label: 'Played in Last 30 Days' },
    { value: '__unplayed__', label: 'Never Played (0 plays)' },
    ...managed.map((m) => ({ value: m.id, label: `Managed: ${m.name}` })),
  ];

  const activeSetTracks = setMathResult
    ? setMathOp === 'overlap'
      ? setMathResult.overlap
      : setMathOp === 'b_minus_a'
      ? setMathResult.bMinusA
      : setMathOp === 'union'
      ? setMathResult.union
      : setMathResult.aMinusB
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Radar, Archiver &amp; Set Math</h1>
          <p className="mt-1 text-sm text-slate-400">
            Archive rotating Spotify playlists, uncover missing cuts on albums you love, and slice
            playlists with set math.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-[#131822] p-1">
          <button
            type="button"
            onClick={() => setTab('archiver')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'archiver' ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-300'
            }`}
          >
            <Archive className="h-3.5 w-3.5" /> Archiver
          </button>
          <button
            type="button"
            onClick={() => setTab('albums')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'albums' ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-300'
            }`}
          >
            <Disc3 className="h-3.5 w-3.5" /> Album Radar
          </button>
          <button
            type="button"
            onClick={() => setTab('setmath')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'setmath' ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-300'
            }`}
          >
            <GitCompare className="h-3.5 w-3.5" /> Set Math
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {/* TAB 1: PLAYLIST ARCHIVER */}
      {tab === 'archiver' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateArchive}
            className="rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-4"
          >
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Auto-Archive Rotating Spotify Playlists
                </h2>
                <p className="text-xs text-slate-400">
                  Snapshot Discover Weekly, Release Radar, or Daylist before Spotify wipes them.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingSpotifyPl || !status?.spotifyConnected}
                onClick={handleLoadSpotifyPlaylists}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingSpotifyPl ? 'animate-spin' : ''}`} />
                Load My Spotify Playlists
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs text-slate-400">Source Playlist</label>
                {spotifyPlaylists.length > 0 ? (
                  <select
                    value={selectedSourceId}
                    onChange={(e) => {
                      setSelectedSourceId(e.target.value);
                      const found = spotifyPlaylists.find((p) => p.id === e.target.value);
                      if (found) setArchiveName(`${found.name} (Archive)`);
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white"
                  >
                    {spotifyPlaylists.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.trackCount} tracks)
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={selectedSourceId}
                    onChange={(e) => setSelectedSourceId(e.target.value)}
                    placeholder="Click Load or paste Spotify Playlist ID"
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white placeholder:text-slate-600"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs text-slate-400">Archive Playlist Name</label>
                <input
                  type="text"
                  value={archiveName}
                  onChange={(e) => setArchiveName(e.target.value)}
                  placeholder="Discover Weekly Archive"
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white placeholder:text-slate-600"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400">Schedule</label>
                <select
                  value={archiveCadence}
                  onChange={(e) => setArchiveCadence(e.target.value as 'daily' | 'weekly')}
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white"
                >
                  <option value="weekly">Weekly (Discover Weekly / Release Radar)</option>
                  <option value="daily">Daily (Daylist)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyArchive === 'creating' || !status?.spotifyConnected}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {busyArchive === 'creating' ? 'Creating & Snapshotting...' : 'Start Archiving'}
              </button>
            </div>
          </form>

          <div className="grid gap-3 md:grid-cols-2">
            {archives.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl border border-slate-800 bg-[#131822] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{a.archiveName}</h3>
                    <p className="text-xs text-slate-400">
                      Watching: {a.sourceName} • {a.cadence} •{' '}
                      <span className="text-emerald-300 font-medium">{a.totalArchived} archived</span>
                    </p>
                  </div>
                  {a.archiveUrl && (
                    <a
                      href={a.archiveUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-slate-800 p-1.5 text-emerald-400 hover:bg-slate-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
                <div className="flex items-center justify-between border-t border-slate-800/80 pt-2.5">
                  <button
                    type="button"
                    disabled={busyArchive === a.id}
                    onClick={() => handleSnapshotNow(a.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busyArchive === a.id ? 'animate-spin' : ''}`} />
                    Snapshot Now
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteArchive(a.id);
                      loadArchives();
                    }}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: ALBUM COMPLETIONIST RADAR */}
      {tab === 'albums' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-[#131822] px-5 py-3.5">
            <div className="text-xs text-slate-300">
              Showing studio albums where you have liked at least <strong>{minLiked}</strong> tracks (
              {albums.length} albums found).
            </div>
            <select
              value={minLiked}
              onChange={(e) => setMinLiked(Number(e.target.value))}
              className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value={2}>2+ liked tracks</option>
              <option value={3}>3+ liked tracks</option>
              <option value={5}>5+ liked tracks</option>
            </select>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {albums.map((alb) => (
              <div
                key={alb.key}
                className="rounded-2xl border border-slate-800 bg-[#131822] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {alb.albumImageUrl ? (
                      <img
                        src={alb.albumImageUrl}
                        alt={alb.albumName}
                        className="h-12 w-12 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-500">
                        <Disc3 className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-white">
                        {alb.albumName}
                      </div>
                      <div className="truncate text-xs text-slate-400">
                        {alb.primaryArtist} {alb.releaseYear ? `• ${alb.releaseYear}` : ''} •{' '}
                        <span className="text-emerald-300 font-medium">{alb.likedCount} liked</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={scanningAlbumKey === alb.key}
                    onClick={() => handleScanAlbum(alb)}
                    className="shrink-0 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 cursor-pointer"
                  >
                    {scanningAlbumKey === alb.key ? 'Scanning...' : 'Scan Missing'}
                  </button>
                </div>

                {scannedResult && scannedResult.key === alb.key && (
                  <div className="space-y-1.5 rounded-xl border border-slate-800 bg-[#0B0E14] p-3">
                    <div className="text-[11px] text-slate-400">
                      {scannedResult.missingTracks.length} missing cuts out of{' '}
                      {scannedResult.totalAlbumTracks} album tracks:
                    </div>
                    {scannedResult.missingTracks.length === 0 ? (
                      <div className="text-xs text-emerald-400">
                        You already liked every track on this album!
                      </div>
                    ) : (
                      <div className="max-h-48 space-y-1.5 overflow-y-auto">
                        {scannedResult.missingTracks.map((mt) => {
                          const likedKey = `${mt.artist}::${mt.title}`;
                          const isLiked = likedTracks.has(likedKey);
                          return (
                            <div
                              key={`${mt.trackPosition}-${mt.title}`}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {mt.previewUrl && (
                                  <button
                                    type="button"
                                    onClick={() => togglePreview(mt.previewUrl)}
                                    className="rounded p-1 bg-slate-800 text-emerald-300 hover:bg-slate-700 cursor-pointer"
                                  >
                                    {playingPreview === mt.previewUrl ? (
                                      <Pause className="h-3 w-3" />
                                    ) : (
                                      <Play className="h-3 w-3" />
                                    )}
                                  </button>
                                )}
                                <span className="truncate text-slate-200">
                                  {mt.trackPosition}. {mt.title}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={isLiked || !status?.spotifyConnected}
                                onClick={() => handleLikeMissing(mt)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 cursor-pointer"
                              >
                                <Heart className={`h-3 w-3 ${isLiked ? 'fill-emerald-400' : ''}`} />
                                {isLiked ? 'Liked' : 'Like'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: PLAYLIST SET MATH (VENN / SUBTRACT) */}
      {tab === 'setmath' && (
        <div className="space-y-5">
          <div className="grid gap-4 rounded-2xl border border-slate-800 bg-[#131822] p-5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-300">Set A</label>
              <select
                value={setA}
                onChange={(e) => setSetA(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white"
              >
                {setOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300">Set B</label>
              <select
                value={setB}
                onChange={(e) => setSetB(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white"
              >
                {setOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {setMathResult && (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                {(
                  [
                    ['a_minus_b', 'A − B (Subtract)', setMathResult.aMinusBCount],
                    [
                      'overlap',
                      `A ∩ B (${setMathResult.overlapPctOfA}% overlap)`,
                      setMathResult.overlapCount,
                    ],
                    ['b_minus_a', 'B − A (Only in B)', setMathResult.bMinusACount],
                    ['union', 'A ∪ B (Combined)', setMathResult.unionCount],
                  ] as const
                ).map(([opKey, label, num]) => (
                  <button
                    key={opKey}
                    type="button"
                    onClick={() => setSetMathOp(opKey)}
                    className={`rounded-2xl border p-4 text-left transition cursor-pointer ${
                      setMathOp === opKey
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-slate-800 bg-[#131822] hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs text-slate-400">{label}</div>
                    <div className="mt-1 text-2xl font-bold text-white">{num.toLocaleString()}</div>
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-2 rounded-2xl border border-slate-800 bg-[#131822] p-4 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={setMathPushName}
                  onChange={(e) => setSetMathPushName(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={pushingSet || !status?.spotifyConnected || activeSetTracks.length === 0}
                  onClick={handlePushSetMath}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {pushingSet ? 'Creating...' : 'Push Selected Set to Spotify'}
                </button>
              </div>

              <div className="max-h-96 space-y-1.5 overflow-y-auto rounded-2xl border border-slate-800 bg-[#131822] p-4">
                {activeSetTracks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800/70 bg-[#0B0E14] px-3 py-2 text-xs"
                  >
                    <div className="truncate">
                      <span className="font-medium text-white">{t.name}</span>{' '}
                      <span className="text-slate-400">— {t.primaryArtist}</span>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-500">{t.decade || ''}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
