import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Ban,
  Calendar,
  Clock,
  Coffee,
  Dna,
  ExternalLink,
  Flame,
  Folder,
  Globe,
  Image as ImageIcon,
  Layers,
  ListMusic,
  MapPin,
  Music,
  Pause,
  Pin,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  api,
  type AiPlaylistConcept,
  type AppStatus,
  type CurationStrategy,
  type LibraryTrack,
  type ManagedPlaylist,
  type PlaylistPreset,
  type PresetSection,
} from '../lib/api';
import { CoverDesignerModal } from '../components/CoverDesignerModal';
import { InjectSongsModal } from '../components/InjectSongsModal';
import { PlaylistDnaPanel } from '../components/PlaylistDnaPanel';
import { PlaylistInspector } from '../components/PlaylistInspector';
import { SonicOctagonCreator } from '../components/SonicOctagonCreator';
import { useTheme } from '../lib/theme';

interface PlaylistsProps {
  status: AppStatus | null;
  refreshStatus: () => Promise<void>;
}

type HubTabId = PresetSection | 'ai_suggested' | 'dna';

const STUDIO_TABS: Array<{ id: HubTabId; label: string; icon: typeof Sparkles }> = [
  { id: 'dna', label: 'Playlist DNA (Public)', icon: Dna },
  { id: 'ai_suggested', label: 'AI Prompt Studio', icon: Wand2 },
];

const CURATED_TABS: Array<{ id: HubTabId; label: string; icon: typeof Sparkles }> = [
  { id: 'yolo', label: 'YOLO & Conceptual', icon: Zap },
  { id: 'routines', label: 'Routines & Times', icon: Coffee },
  { id: 'places', label: 'Places & Destinations', icon: MapPin },
  { id: 'scenarios', label: 'Activities & Scenarios', icon: Flame },
  { id: 'vibes', label: 'Vibes & Aesthetics', icon: Sparkles },
  { id: 'living', label: 'Living & Flow', icon: RefreshCw },
];

const TAXONOMY_TABS: Array<{ id: HubTabId; label: string; icon: typeof Sparkles }> = [
  { id: 'mood', label: 'Mood', icon: Sparkles },
  { id: 'genre', label: 'Genre', icon: Music },
  { id: 'decade', label: 'Decade', icon: Calendar },
  { id: 'nationality', label: 'Nationality', icon: Globe },
  { id: 'liked_at', label: 'Liked At', icon: Clock },
  { id: 'latest', label: 'Latest N', icon: ListMusic },
  { id: 'randomized', label: 'Randomized', icon: Shuffle },
  { id: 'misc', label: 'Everything & Partitions', icon: Layers },
];

export function Playlists({ status, refreshStatus }: PlaylistsProps) {
  const { uiMode, setUiMode } = useTheme();
  const isSimple = uiMode === 'simple';
  const [managed, setManaged] = useState<ManagedPlaylist[]>([]);
  const [presets, setPresets] = useState<PlaylistPreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<HubTabId>(isSimple ? 'mood' : 'yolo');
  const [search, setSearch] = useState('');
  const [aiConcepts, setAiConcepts] = useState<AiPlaylistConcept[]>([]);
  const [loadingAiConcepts, setLoadingAiConcepts] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiPromptResult, setAiPromptResult] = useState<AiPlaylistConcept | null>(null);
  const [loadingAiPrompt, setLoadingAiPrompt] = useState(false);
  const [dnaInitialQuery, setDnaInitialQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<string>('__all__');
  const [coverPlaylistId, setCoverPlaylistId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedPlaylist | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [hubView, setHubView] = useState<'hub' | 'octagon' | 'inspector'>('hub');
  const [inspectorPlaylistId, setInspectorPlaylistId] = useState<string | null>(null);
  const [injectTarget, setInjectTarget] = useState<ManagedPlaylist | null>(null);

  // Create & Fine-Tune Playlist Modal state (with Track Count & Strictness slider)
  const [createDraft, setCreateDraft] = useState<{
    name: string;
    description: string;
    folder: string;
    rule: PlaylistPreset['rule'];
    filters?: PlaylistPreset['filters'];
    cadence: PlaylistPreset['cadence'];
    maxTracks: number; // 0 = unlimited (all matches)
    maxPerArtist: number; // 0 = no cap
    minPopularity: number; // 0 = all cuts
    curationStrategy: CurationStrategy;
    alsoInfuseCount: number; // 0 = don't sprinkle, else 5/10/15/25 (when library >= target)
    autoFillEnabled: boolean; // whether to fill gap when target > library
    stage1Mode: 'dna' | 'ai' | 'both'; // Stage 1 Candidate Harvest
    stage2Mode: 'free' | 'ai'; // Stage 2 Cascade Verification
    dnaConsensusMode: 'off' | 'boost' | 'amalgamate'; // Public Playlist DNA Consensus Blending
    dnaConsensusQuery: string;
    dnaConsensusTrackIds: string[];
    dnaPreviewStats: { scannedPlaylists: number; matchedTracks: number } | null;
    availableMatches: number;
  } | null>(null);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [scanningDraftDna, setScanningDraftDna] = useState(false);

  const derivePresetDnaQuery = (name: string, description: string): string => {
    const cleaned = (description || '')
      .replace(/[—–-]/g, ' ')
      .replace(
        /\b(warm|gentle|soundtrack|music|songs|tracks|cuts|and|the|for|with|from|your|into|that|this|all|pure|only|zero|plans|boost|draw|clean|line|between|mode|evening)\b/gi,
        ' '
      )
      .replace(/[^a-z0-9\s]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const words = cleaned.split(' ').filter((w) => w.length >= 3);
    return words.length >= 3 ? words.slice(0, 6).join(' ') : name;
  };

  const openCreateModalForPreset = (preset: PlaylistPreset) => {
    const defaultCap = preset.filters?.maxTracks ?? (preset.matchCount > 60 ? 50 : 0);
    setCreateDraft({
      name: preset.name,
      description: preset.description,
      folder: ['yolo', 'routines', 'places', 'scenarios', 'vibes'].includes(preset.section)
        ? 'Curated'
        : '',
      rule: preset.rule,
      filters: preset.filters,
      cadence: preset.cadence,
      maxTracks: defaultCap || 50,
      maxPerArtist: preset.filters?.maxTracksPerArtist ?? 3,
      minPopularity: preset.filters?.minPopularity ?? 0,
      curationStrategy: preset.filters?.curationStrategy ?? 'hybrid',
      alsoInfuseCount: 0,
      autoFillEnabled: true,
      stage1Mode: 'dna',
      stage2Mode: 'free',
      dnaConsensusMode: 'off',
      dnaConsensusQuery: derivePresetDnaQuery(preset.name, preset.description),
      dnaConsensusTrackIds: [],
      dnaPreviewStats: null,
      availableMatches: preset.matchCount,
    });
  };

  const openCreateModalForAiConcept = (concept: AiPlaylistConcept) => {
    setCreateDraft({
      name: concept.name,
      description: concept.description,
      folder: 'AI Curated',
      rule: { category: 'combination', groups: concept.groups },
      filters: { dedupAlternateVersions: true, sortMode: 'best_fit' },
      cadence: 'live',
      maxTracks: Math.min(50, Math.max(20, concept.localMatchCount || 40)),
      maxPerArtist: 3,
      minPopularity: 0,
      curationStrategy: 'hybrid',
      alsoInfuseCount: 0,
      autoFillEnabled: true,
      stage1Mode: 'dna',
      stage2Mode: 'free',
      dnaConsensusMode: 'off',
      dnaConsensusQuery: concept.name,
      dnaConsensusTrackIds: [],
      dnaPreviewStats: null,
      availableMatches: concept.localMatchCount,
    });
  };

  const handleScanDraftDna = async () => {
    if (!createDraft) return;
    const q = (createDraft.dnaConsensusQuery || createDraft.name).trim();
    if (!q) return;
    setScanningDraftDna(true);
    try {
      const res = await api.scanPlaylistDna({
        query: q,
        depth: 'quick',
        hideUnofficialCovers: true,
      });
      const ids = res.report.libraryMatches.map((m) => m.trackId);
      setCreateDraft((prev) =>
        prev
          ? {
              ...prev,
              dnaConsensusTrackIds: ids,
              dnaPreviewStats: {
                scannedPlaylists: res.report.scannedPlaylists.length,
                matchedTracks: ids.length,
              },
            }
          : null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Public DNA consensus scan failed');
    } finally {
      setScanningDraftDna(false);
    }
  };

  const handleConfirmCreateDraft = async () => {
    if (!createDraft || !createDraft.name.trim()) return;
    setError(null);
    setCreatingDraft(true);
    try {
      // If Public DNA Consensus Blending is enabled and not yet scanned, scan automatically first
      let consensusTrackIds = createDraft.dnaConsensusTrackIds;
      const dnaQuery = (createDraft.dnaConsensusQuery || createDraft.name).trim();
      if (createDraft.dnaConsensusMode !== 'off' && consensusTrackIds.length === 0 && dnaQuery) {
        try {
          const res = await api.scanPlaylistDna({
            query: dnaQuery,
            depth: 'quick',
            hideUnofficialCovers: true,
          });
          consensusTrackIds = res.report.libraryMatches.map((m) => m.trackId);
        } catch {
          // non-fatal if public DNA scan fails
        }
      }

      const created = await api.createPlaylist({
        name: createDraft.name.trim(),
        description: createDraft.description,
        folder: createDraft.folder.trim() || undefined,
        rule: createDraft.rule,
        filters: {
          ...(createDraft.filters || {}),
          dedupAlternateVersions: true,
          maxTracks: createDraft.maxTracks > 0 ? createDraft.maxTracks : null,
          maxTracksPerArtist: createDraft.maxPerArtist > 0 ? createDraft.maxPerArtist : null,
          minPopularity: createDraft.minPopularity > 0 ? createDraft.minPopularity : null,
          curationStrategy: createDraft.curationStrategy,
          dnaConsensusMode: createDraft.dnaConsensusMode,
          dnaConsensusQuery: createDraft.dnaConsensusMode !== 'off' ? dnaQuery : undefined,
          dnaConsensusTrackIds:
            createDraft.dnaConsensusMode !== 'off' && consensusTrackIds.length > 0
              ? consensusTrackIds
              : undefined,
          sortMode:
            createDraft.maxTracks > 0 && createDraft.maxTracks <= 40
              ? 'best_fit'
              : createDraft.filters?.sortMode || 'best_fit',
        },
        refreshCadence: createDraft.cadence,
        syncNow: Boolean(status?.spotifyConnected),
      });

      const hasGap =
        createDraft.maxTracks > 0 && createDraft.maxTracks > createDraft.availableMatches;
      const totalInject = hasGap
        ? createDraft.autoFillEnabled
          ? Math.min(30, createDraft.maxTracks - createDraft.availableMatches)
          : 0
        : createDraft.alsoInfuseCount;

      if (totalInject > 0 && status?.spotifyConnected) {
        try {
          const preview = await api.previewInjectSongs(created.playlist.id, {
            count: totalInject,
            query:
              createDraft.dnaConsensusMode !== 'off' && createDraft.dnaConsensusQuery.trim()
                ? createDraft.dnaConsensusQuery.trim()
                : derivePresetDnaQuery(createDraft.name.trim(), createDraft.description),
            stage1Source: createDraft.stage1Mode === 'dna' ? 'free' : createDraft.stage1Mode,
            stage2Verify: createDraft.stage2Mode === 'ai' ? 'ai_deep' : 'free',
          });
          const picked = preview.candidates
            .slice(0, totalInject)
            .map((c) => ({ title: c.title, artist: c.artist }));
          if (picked.length > 0) {
            await api.commitInjectSongs(created.playlist.id, picked);
          }
        } catch {
          // non-fatal if inject fails after creation
        }
      }

      setCreateDraft(null);
      await loadData();
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create playlist');
    } finally {
      setCreatingDraft(false);
    }
  };
  // Smart Discovery Infusion modal state
  const [infusePlaylist, setInfusePlaylist] = useState<ManagedPlaylist | null>(null);
  const [infuseCount, setInfuseCount] = useState(10);
  const [infuseQuery, setInfuseQuery] = useState('');
  const [infuseSource, setInfuseSource] = useState<'both' | 'ai' | 'dna'>('both');
  const [autoInfuseEnabled, setAutoInfuseEnabled] = useState(false);
  const [autoInfuseMinNewLikes, setAutoInfuseMinNewLikes] = useState(50);
  const [infuseBusy, setInfuseBusy] = useState(false);
  const [infuseNotice, setInfuseNotice] = useState<string | null>(null);

  const openInfuseModal = (pl: ManagedPlaylist) => {
    setInfusePlaylist(pl);
    setInfuseCount(pl.filters?.autoInfuseCount || 10);
    setInfuseQuery(pl.filters?.autoInfuseQuery || pl.name);
    setInfuseSource(
      pl.filters?.autoInfuseSource ||
        (status?.enrichmentSummary.aiProvider && status.enrichmentSummary.aiProvider !== 'none'
          ? 'both'
          : 'dna')
    );
    setAutoInfuseEnabled(Boolean(pl.filters?.autoInfuseEnabled));
    setAutoInfuseMinNewLikes(pl.filters?.autoInfuseMinNewLikes || 50);
    setInfuseNotice(null);
  };

  const handleInfuseNow = async () => {
    if (!infusePlaylist) return;
    setInfuseBusy(true);
    setInfuseNotice(null);
    setError(null);
    try {
      const res = await api.infusePlaylist(
        infusePlaylist.id,
        infuseCount,
        infuseQuery.trim(),
        infuseSource
      );
      setInfuseNotice(
        `Infused ${res.infusedCount} fresh track${res.infusedCount === 1 ? '' : 's'} into "${infusePlaylist.name}" on Spotify (source: ${res.sourceUsed || infuseSource})!`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Infusion failed');
    } finally {
      setInfuseBusy(false);
    }
  };

  const handleSaveAutoInfuse = async () => {
    if (!infusePlaylist) return;
    setInfuseBusy(true);
    setInfuseNotice(null);
    try {
      await api.updatePlaylist(infusePlaylist.id, {
        filters: {
          ...(infusePlaylist.filters || {}),
          autoInfuseEnabled,
          autoInfuseCount: infuseCount,
          autoInfuseMinNewLikes,
          autoInfuseQuery: infuseQuery.trim(),
          autoInfuseSource: infuseSource,
          autoInfuseLastLibraryCount:
            infusePlaylist.filters?.autoInfuseLastLibraryCount ?? status?.stats.totalTracks ?? 0,
        },
      });
      setInfuseNotice(
        autoInfuseEnabled
          ? `Auto-Infuse enabled: adds ${infuseCount} new discoveries every ${autoInfuseMinNewLikes} new Liked Songs.`
          : 'Auto-Infuse disabled.'
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Auto-Infuse settings');
    } finally {
      setInfuseBusy(false);
    }
  };

  // Track Overrides modal state
  const [overridePlaylist, setOverridePlaylist] = useState<ManagedPlaylist | null>(null);
  const [overrides, setOverrides] = useState<
    Array<{ trackId: string; action: 'pin' | 'exclude'; createdAt: string; track: LibraryTrack | null }>
  >([]);
  const [overrideQuery, setOverrideQuery] = useState('');
  const [overrideSearchResults, setOverrideSearchResults] = useState<LibraryTrack[]>([]);

  const openOverrides = async (pl: ManagedPlaylist) => {
    setOverridePlaylist(pl);
    setOverrideQuery('');
    setOverrideSearchResults([]);
    const res = await api.getPlaylistOverrides(pl.id);
    setOverrides(res.overrides);
  };

  useEffect(() => {
    if (!overridePlaylist || !overrideQuery.trim()) {
      setOverrideSearchResults([]);
      return;
    }
    const t = setTimeout(() => {
      api
        .getLibrary({ q: overrideQuery.trim(), limit: 8 })
        .then((res) => setOverrideSearchResults(res.items))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [overridePlaylist, overrideQuery]);

  const handleAddOverride = async (trackId: string, action: 'pin' | 'exclude') => {
    if (!overridePlaylist) return;
    await api.setPlaylistOverride(overridePlaylist.id, trackId, action);
    const res = await api.getPlaylistOverrides(overridePlaylist.id);
    setOverrides(res.overrides);
    await loadData();
  };

  const handleRemoveOverride = async (trackId: string) => {
    if (!overridePlaylist) return;
    await api.deletePlaylistOverride(overridePlaylist.id, trackId);
    const res = await api.getPlaylistOverrides(overridePlaylist.id);
    setOverrides(res.overrides);
    await loadData();
  };

  const loadData = async () => {
    try {
      const res = await api.getPlaylists({ maxTracks: 0, maxPerArtist: 3, minPopularity: 0 });
      setManaged(res.managed);
      setPresets(res.presets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load playlists');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  // Keep Simple Mode focused on classic Liked Songs Manager views & taxonomy tabs
  useEffect(() => {
    if (!isSimple) return;
    if (hubView !== 'hub') setHubView('hub');
    const simpleTabIds = new Set(TAXONOMY_TABS.map((t) => t.id));
    if (!simpleTabIds.has(activeTab)) {
      setActiveTab('mood');
    }
  }, [isSimple, hubView, activeTab]);

  const filteredPresets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const simpleSections = new Set(TAXONOMY_TABS.map((t) => t.id));
    return presets.filter((p) => {
      if (isSimple && !simpleSections.has(p.section)) return false;
      // When searching, search across ALL allowed sections so users can find any preset instantly
      if (q) {
        return p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
      }
      return p.section === activeTab;
    });
  }, [presets, activeTab, search, isSimple]);

  const handleCreatePreset = async (preset: PlaylistPreset) => {
    setError(null);
    setBusyId(preset.key);
    try {
      await api.createPlaylist({
        name: preset.name,
        description: preset.description,
        rule: preset.rule,
        filters: preset.filters,
        refreshCadence: preset.cadence,
        syncNow: Boolean(status?.spotifyConnected),
      });
      await loadData();
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create playlist');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncOne = async (id: string) => {
    setError(null);
    setBusyId(id);
    try {
      await api.syncPlaylist(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Playlist sync failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncAll = async () => {
    setError(null);
    setSyncingAll(true);
    try {
      await api.syncAllPlaylists();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync all failed');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleToggleEnabled = async (pl: ManagedPlaylist) => {
    await api.updatePlaylist(pl.id, { enabled: !pl.enabled });
    await loadData();
  };

  const handleToggleUnlike = async (pl: ManagedPlaylist) => {
    await api.updatePlaylist(pl.id, { unlikeSync: !pl.unlikeSync });
    await loadData();
  };

  const handleSetFolder = async (pl: ManagedPlaylist) => {
    const next = window.prompt(
      `Assign an in-app folder for "${pl.name}" (leave blank to unfile):`,
      pl.folder || ''
    );
    if (next === null) return;
    await api.updatePlaylist(pl.id, { folder: next.trim() });
    await loadData();
  };

  const folders = useMemo(() => {
    const set = new Set<string>();
    for (const p of managed) {
      if (p.folder?.trim()) set.add(p.folder.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [managed]);

  const visibleManaged = useMemo(() => {
    if (selectedFolder === '__all__') return managed;
    if (selectedFolder === '__unfiled__') return managed.filter((p) => !p.folder?.trim());
    return managed.filter((p) => (p.folder || '').trim() === selectedFolder);
  }, [managed, selectedFolder]);

  const handleConfirmDelete = async (alsoDeleteOnSpotify: boolean) => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await api.deletePlaylist(deleteTarget.id, alsoDeleteOnSpotify);
      if (alsoDeleteOnSpotify && res.spotifyErrors && res.spotifyErrors.length > 0) {
        setError(
          `Removed from Spotilike, but Spotify returned an error removing the playlist: ${res.spotifyErrors[0]}`
        );
      }
      setDeleteTarget(null);
      await loadData();
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete playlist');
    } finally {
      setDeleting(false);
    }
  };

  const handleGenerateAiConcepts = async () => {
    setError(null);
    setLoadingAiConcepts(true);
    try {
      const res = await api.generateAiConcepts(6);
      setAiConcepts(res.concepts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate AI playlist ideas');
    } finally {
      setLoadingAiConcepts(false);
    }
  };

  const handleGenerateFromPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setError(null);
    setLoadingAiPrompt(true);
    try {
      const res = await api.generateAiPromptPlaylist(aiPrompt.trim());
      setAiPromptResult(res.concept);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build playlist from prompt');
    } finally {
      setLoadingAiPrompt(false);
    }
  };

  const handleCreateAiConcept = async (concept: AiPlaylistConcept) => {
    setError(null);
    setBusyId(concept.name);
    try {
      await api.createPlaylist({
        name: concept.name,
        description: concept.description,
        rule: { category: 'combination', groups: concept.groups },
        filters: { dedupAlternateVersions: true, sortMode: 'interleave_artists' },
        refreshCadence: 'live',
        syncNow: Boolean(status?.spotifyConnected),
      });
      await loadData();
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create AI playlist');
    } finally {
      setBusyId(null);
    }
  };

  const hasAi = Boolean(
    status?.enrichmentSummary.aiProvider && status.enrichmentSummary.aiProvider !== 'none'
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {isSimple ? 'Managed Playlists' : 'Managed Playlists Hub'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {isSimple
              ? 'Automatically organize your Spotify Liked Songs into live-updating playlists by mood, genre, decade, and more.'
              : 'Create unlimited auto-updating Spotify playlists — zero caps, 10k auto-overflow, and optional True Unlike Sync.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isSimple && (
            <>
              <div className="flex h-9 items-center gap-1 rounded-xl border border-slate-800 bg-[#131822] p-1">
                <button
                  type="button"
                  onClick={() => setHubView('hub')}
                  className={`inline-flex h-7 items-center whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition cursor-pointer ${
                    hubView === 'hub'
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Hub &amp; Creator
                </button>
                <button
                  type="button"
                  onClick={() => setHubView('octagon')}
                  className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition cursor-pointer ${
                    hubView === 'octagon'
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Sonic Octagon
                </button>
                <button
                  type="button"
                  onClick={() => setHubView('inspector')}
                  className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition cursor-pointer ${
                    hubView === 'inspector'
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <ListMusic className="h-3.5 w-3.5" />
                  Inspector
                </button>
              </div>
              <Link
                to="/builder"
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Rule Builder
              </Link>
            </>
          )}
          {managed.length > 0 && status?.spotifyConnected && (
            <button
              type="button"
              onClick={handleSyncAll}
              disabled={syncingAll}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500 px-3.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
              {syncingAll ? 'Syncing...' : 'Sync All'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>{error}</div>
        </div>
      )}

      {hubView === 'octagon' ? (
        <SonicOctagonCreator
          mode="library"
          status={status}
          onCreated={async () => {
            await loadData();
            await refreshStatus();
          }}
        />
      ) : hubView === 'inspector' ? (
        <PlaylistInspector
          playlists={managed}
          initialPlaylistId={inspectorPlaylistId}
          onOpenInject={(pl) => setInjectTarget(pl)}
          onLibraryChanged={async () => {
            await loadData();
            await refreshStatus();
          }}
        />
      ) : (
        <>
      {/* Active Managed Playlists */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Active Managed Playlists ({visibleManaged.length}
            {selectedFolder !== '__all__' ? ` of ${managed.length}` : ''})
          </h2>

          {managed.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedFolder('__all__')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                  selectedFolder === '__all__'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'border border-slate-800 bg-[#131822] text-slate-300 hover:bg-slate-800'
                }`}
              >
                All ({managed.length})
              </button>
              {folders.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setSelectedFolder(f)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    selectedFolder === f
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'border border-slate-800 bg-[#131822] text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Folder className="h-3 w-3" />
                  {f}
                </button>
              ))}
              {folders.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedFolder('__unfiled__')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    selectedFolder === '__unfiled__'
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'border border-slate-800 bg-[#131822] text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  Unfiled
                </button>
              )}
            </div>
          )}
        </div>

        {!isSimple && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#131822]/70 px-3.5 py-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-2">
              <Folder className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-slate-200">Spotify Folder Tip:</strong> Drag any Spotilike
                playlist into a folder in Spotify Desktop — it keeps auto-updating in-place forever.
              </span>
            </span>
            <Link to="/settings" className="text-emerald-400 hover:underline font-medium shrink-0">
              Set Naming Prefix →
            </Link>
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-[#131822] p-8 text-center text-sm text-slate-500">
            Loading playlists...
          </div>
        ) : managed.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-[#131822]/50 p-8 text-center text-sm text-slate-400">
            No managed playlists yet. Pick any category below to create your first live-syncing
            playlist in 1 click!
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {visibleManaged.map((pl) => (
              <div
                key={pl.id}
                className={`rounded-2xl border bg-[#131822] p-5 transition ${
                  pl.enabled ? 'border-slate-800/90' : 'border-slate-800/50 opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-base font-semibold text-white">{pl.name}</h3>
                      <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[10px] font-medium uppercase text-slate-300">
                        {pl.refreshCadence}
                      </span>
                      {pl.folder && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                          <Folder className="h-2.5 w-2.5" />
                          {pl.folder}
                        </span>
                      )}
                      {pl.spotifyPlaylistIds.length > 1 && (
                        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                          +{pl.spotifyPlaylistIds.length - 1} overflow
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-400 truncate">{pl.description}</p>
                  </div>

                  {pl.spotifyUrl && (
                    <a
                      href={pl.spotifyUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Open in Spotify"
                      className="rounded-lg border border-slate-800 p-1.5 text-emerald-400 hover:bg-slate-800"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div>
                    <span className="font-semibold text-white">{pl.liveMatchCount}</span> matching
                    tracks
                    {pl.lastSyncedAt && (
                      <span className="ml-2 text-slate-500">
                        • synced {new Date(pl.lastSyncedAt + 'Z').toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>

                  {pl.rule.category !== 'latest' && pl.rule.category !== 'randomized' && (
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-slate-300">
                      <input
                        type="checkbox"
                        checked={pl.unlikeSync}
                        onChange={() => handleToggleUnlike(pl)}
                        className="h-3.5 w-3.5 accent-emerald-500"
                      />
                      Unlike Sync
                    </label>
                  )}
                </div>

                {pl.lastError && (
                  <div className="mt-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-300">
                    {pl.lastError}
                  </div>
                )}

                {isSimple ? (
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSyncOne(pl.id)}
                        disabled={busyId === pl.id || !status?.spotifyConnected}
                        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40 cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${busyId === pl.id ? 'animate-spin' : ''}`} />
                        Sync Now
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleEnabled(pl)}
                        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 cursor-pointer"
                      >
                        {pl.enabled ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        {pl.enabled ? 'Pause' : 'Resume'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(pl)}
                      title="Delete playlist"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#0B0E14] text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                <div className="mt-4 space-y-2 border-t border-slate-800/80 pt-3">
                  {/* Primary Actions Row — uniform h-8 single-line pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSyncOne(pl.id)}
                      disabled={busyId === pl.id || !status?.spotifyConnected}
                      className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${busyId === pl.id ? 'animate-spin' : ''}`} />
                      Sync Now
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectorPlaylistId(pl.id);
                        setHubView('inspector');
                      }}
                      title="Inspect Spotify tracklist, Sonic DNA, and add/remove songs"
                      className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20 cursor-pointer"
                    >
                      <ListMusic className="h-3.5 w-3.5" />
                      Tracks
                    </button>
                    <button
                      type="button"
                      onClick={() => setInjectTarget(pl)}
                      title="Inject verified new songs into this playlist (Free Cascade or AI Deep Verify + Preview)"
                      className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Inject Songs
                    </button>
                  </div>

                  {/* Secondary Utilities Row — consistent h-8 height & square icon buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleEnabled(pl)}
                        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 cursor-pointer"
                      >
                        {pl.enabled ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        {pl.enabled ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openOverrides(pl)}
                        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 cursor-pointer"
                      >
                        <Pin className="h-3.5 w-3.5 text-amber-400" />
                        Overrides{pl.overridesCount ? ` (${pl.overridesCount})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => openInfuseModal(pl)}
                        title="Configure Growth-Triggered Auto-Inject schedule"
                        className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition cursor-pointer ${
                          pl.filters?.autoInfuseEnabled
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                            : 'border-slate-800 bg-[#0B0E14] text-slate-300 hover:border-slate-700 hover:bg-slate-800'
                        }`}
                      >
                        <Dna className="h-3.5 w-3.5 text-emerald-400" />
                        {pl.filters?.autoInfuseEnabled ? 'Auto-Inject: On' : 'Auto-Inject'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCoverPlaylistId(pl.id)}
                        title="Design & upload cohesive Spotify cover art"
                        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 cursor-pointer"
                      >
                        <ImageIcon className="h-3.5 w-3.5 text-purple-400" />
                        Cover
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSetFolder(pl)}
                        title="Assign in-app folder"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#0B0E14] text-slate-400 transition hover:border-slate-700 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
                      >
                        <Folder className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(pl)}
                        title="Delete playlist (Spotilike only or Spotilike + Spotify)"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#0B0E14] text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
                )}
              </div>
            ))}
          </div>
        )}

        {isSimple && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/70 bg-[#131822]/60 px-4 py-3 text-xs text-slate-400">
            <span>
              Using <strong className="text-emerald-300">Simple Mode</strong> — clean 1-click
              auto-updating playlists. Want AI prompts, Sonic DNA sliders, or new song discovery?
            </span>
            <button
              type="button"
              onClick={() => setUiMode('advanced')}
              className="rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-300 hover:bg-violet-500/25 cursor-pointer"
            >
              Unlock Advanced Mode →
            </button>
          </div>
        )}
      </section>

      {/* Preset Category Browser */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Create New Automated Playlist
          </h2>
          {activeTab !== 'dna' && activeTab !== 'ai_suggested' && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter built-in presets..."
                title="Filters the 150+ built-in preset cards across all sections"
                className="w-60 rounded-xl border border-slate-800 bg-[#131822] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Category Tabs — Simple Mode shows classic 1-row Taxonomy; Advanced shows Studios + Curated + Library */}
        {isSimple ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {TAXONOMY_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id && !search.trim();
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setActiveTab(tab.id);
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'border border-slate-800 bg-[#131822] text-slate-300 hover:border-slate-700 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        ) : (
        <div className="space-y-2">
          <div className="flex items-start gap-3">
            <span className="w-16 shrink-0 pt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Studios
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {STUDIO_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id && !search.trim();
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setActiveTab(tab.id);
                    }}
                    className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'border border-slate-800 bg-[#131822] text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-16 shrink-0 pt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Curated
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {CURATED_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id && !search.trim();
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setActiveTab(tab.id);
                    }}
                    className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'border border-slate-800 bg-[#131822] text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-16 shrink-0 pt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Library
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {TAXONOMY_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id && !search.trim();
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setActiveTab(tab.id);
                    }}
                    className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'border border-slate-800 bg-[#131822] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        )}

        {/* Preset Cards, Playlist DNA, or AI Prompt Studio Tab */}
        {activeTab === 'dna' && !search.trim() ? (
          <PlaylistDnaPanel
            status={status}
            initialQuery={dnaInitialQuery}
            onLiveRuleCreated={async () => {
              await loadData();
              await refreshStatus();
            }}
          />
        ) : activeTab === 'ai_suggested' && !search.trim() ? (
          <div className="space-y-4">
            {/* Custom AI Prompt Box */}
            <form
              onSubmit={handleGenerateFromPrompt}
              className="rounded-2xl border border-emerald-500/25 bg-[#131822] p-5 space-y-3"
            >
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Wand2 className="h-4 w-4 text-emerald-400" />
                  Prompt-to-Playlist AI Studio
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Describe any vibe, time of day, place, or scenario — your connected AI will craft
                  a thematic playlist title and live auto-updating rule from your library.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g. Driving along the Amalfi Coast at sunset, or 90s rainy Tokyo arcade..."
                  className="flex-1 rounded-xl border border-slate-800 bg-[#0B0E14] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loadingAiPrompt || !aiPrompt.trim() || !hasAi}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  {loadingAiPrompt ? 'Crafting...' : hasAi ? 'Build with AI' : 'Configure AI in Settings'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500">Try:</span>
                {[
                  'Driving along the Amalfi Coast at sunset',
                  'Rainy Tokyo arcade at midnight',
                  'Heavy boxing gym warmup with zero slow songs',
                  'Cozy Sunday morning pancakes & jazz',
                ].map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => setAiPrompt(example)}
                    className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-500/40 hover:text-white cursor-pointer"
                  >
                    {example}
                  </button>
                ))}
              </div>

              {!hasAi && (
                <div className="text-[11px] text-amber-300">
                  Connect Gemini, Claude, OpenAI, or local Ollama in{' '}
                  <Link to="/settings" className="font-semibold underline">
                    Settings → Enrichment &amp; AI
                  </Link>{' '}
                  to enable AI playlist generation.
                </div>
              )}

              {aiPromptResult && (
                <div className="mt-3 flex flex-col justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        {aiPromptResult.vibe}
                      </span>
                      <span className="text-xs font-medium text-emerald-300">
                        {aiPromptResult.localMatchCount} matching tracks in your library
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-white">{aiPromptResult.name}</h4>
                    <p className="text-xs text-slate-400">{aiPromptResult.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === aiPromptResult.name}
                    onClick={() => openCreateModalForAiConcept(aiPromptResult)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create &amp; Tune
                  </button>
                </div>
              )}
            </form>

            {/* Auto-Brainstorm 6 AI Concepts */}
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-500/20 bg-[#131822] p-5 sm:flex-row sm:items-center">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  Auto-Brainstorm AI Playlists (From Your Library)
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Let your AI analyze your top genres, moods, decades, and artists to invent 6
                  bespoke playlist concepts automatically.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingAiConcepts || !hasAi}
                onClick={handleGenerateAiConcepts}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {loadingAiConcepts
                  ? 'Brainstorming...'
                  : hasAi
                  ? 'Brainstorm 6 Ideas'
                  : 'Configure AI in Settings'}
              </button>
            </div>

            {aiConcepts.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {aiConcepts.map((c) => (
                  <div
                    key={c.name}
                    className="flex flex-col justify-between rounded-2xl border border-amber-500/20 bg-[#131822] p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          {c.vibe}
                        </span>
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                          {c.localMatchCount} songs
                        </span>
                      </div>
                      <h4 className="mt-2 text-sm font-semibold text-white">{c.name}</h4>
                      <p className="mt-1 text-xs text-slate-400">{c.description}</p>
                    </div>
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        disabled={busyId === c.name}
                        onClick={() => openCreateModalForAiConcept(c)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Create
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPresets.map((preset) => (
              <div
                key={preset.key}
                className="flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-[#131822] p-4 transition hover:border-slate-700"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white">{preset.name}</h3>
                    <span
                      title={
                        preset.matchCount > 80 &&
                        ['yolo', 'routines', 'places', 'scenarios', 'vibes'].includes(preset.section)
                          ? `${preset.matchCount} broad library matches — fine-tune exact target size on Create`
                          : `${preset.matchCount} matching tracks in your library`
                      }
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        preset.matchCount > 0
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      {preset.matchCount > 80 &&
                      ['yolo', 'routines', 'places', 'scenarios', 'vibes'].includes(preset.section)
                        ? `50 curated · ${preset.matchCount} pool`
                        : `${preset.matchCount} songs`}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{preset.description}</p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <span className="text-[11px] uppercase tracking-wider text-slate-500">
                    {preset.cadence} sync
                  </span>
                  <button
                    type="button"
                    disabled={busyId === preset.key}
                    onClick={() =>
                      isSimple ? void handleCreatePreset(preset) : openCreateModalForPreset(preset)
                    }
                    className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-800 px-3 text-xs font-medium text-white transition hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {busyId === preset.key ? 'Creating...' : 'Create'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {isSimple && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/70 bg-[#131822]/60 px-4 py-3 text-xs text-slate-400">
            <span>
              Using <strong className="text-emerald-300">Simple Mode</strong> — clean 1-click
              auto-updating playlists. Want AI prompts, Sonic DNA sliders, or new song discovery?
            </span>
            <button
              type="button"
              onClick={() => setUiMode('advanced')}
              className="rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-300 hover:bg-violet-500/25 cursor-pointer"
            >
              Unlock Advanced Mode →
            </button>
          </div>
        )}
      </section>
        </>
      )}

      {/* Pin / Exclude Track Overrides Modal */}
      {overridePlaylist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-[#131822] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <Pin className="h-4 w-4 text-amber-400" />
                  Track Overrides — {overridePlaylist.name}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Force-include (Pin) or force-exclude specific tracks regardless of rule matches.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOverridePlaylist(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={overrideQuery}
                onChange={(e) => setOverrideQuery(e.target.value)}
                placeholder="Search your Liked Songs to pin or exclude..."
                className="w-full rounded-xl border border-slate-800 bg-[#0B0E14] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            {overrideSearchResults.length > 0 && (
              <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-slate-800 bg-[#0B0E14] p-2">
                {overrideSearchResults.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-800/60"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-white">{t.name}</div>
                      <div className="truncate text-[11px] text-slate-400">{t.primaryArtist}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAddOverride(t.id, 'pin')}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <Pin className="h-3 w-3" /> Pin
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAddOverride(t.id, 'exclude')}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Ban className="h-3 w-3" /> Exclude
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Active Overrides ({overrides.length})
              </div>
              {overrides.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                  No track overrides set on this playlist yet.
                </div>
              ) : (
                <div className="max-h-52 space-y-1.5 overflow-y-auto">
                  {overrides.map((o) => (
                    <div
                      key={o.trackId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#0B0E14] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-white">
                          {o.track ? o.track.name : o.trackId}
                        </div>
                        {o.track && (
                          <div className="truncate text-[11px] text-slate-400">
                            {o.track.primaryArtist}
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            o.action === 'pin'
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {o.action}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveOverride(o.trackId)}
                          className="rounded-lg p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {coverPlaylistId && (
        <CoverDesignerModal
          playlistId={coverPlaylistId}
          onClose={() => setCoverPlaylistId(null)}
        />
      )}

      {/* Create & Fine-Tune Playlist Modal (Track Count & Strictness Slider) */}
      {createDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-800 bg-[#131822] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <SlidersHorizontal className="h-4 w-4 text-emerald-400" />
                  Create &amp; Fine-Tune Playlist
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Dial the track count lower for stricter, higher-confidence best-fit selection
                  (multi-tag match + play count + studio officialness).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateDraft(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300">Playlist Name</label>
                  <input
                    type="text"
                    value={createDraft.name}
                    onChange={(e) => setCreateDraft({ ...createDraft, name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    In-App Folder (Optional)
                  </label>
                  <input
                    type="text"
                    value={createDraft.folder}
                    onChange={(e) => setCreateDraft({ ...createDraft, folder: e.target.value })}
                    placeholder="e.g. Curated, AI Curated"
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Track Count & Strictness Slider (Left = Ultra-Strict 15, Right = All Matches) */}
              {(() => {
                const sliderMax = Math.max(150, createDraft.availableMatches);
                const sliderVal =
                  createDraft.maxTracks === 0 ? sliderMax : Math.min(sliderMax, createDraft.maxTracks);
                const isAllMatches =
                  createDraft.maxTracks === 0 ||
                  (createDraft.availableMatches > 0 &&
                    createDraft.maxTracks >= createDraft.availableMatches &&
                    sliderVal >= sliderMax);
                return (
                  <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-200">
                        Target Size &amp; Selectivity
                      </span>
                      <span className="font-mono font-semibold text-emerald-400">
                        {isAllMatches
                          ? `All Matches (${createDraft.availableMatches})`
                          : `${createDraft.maxTracks} tracks`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={sliderMax}
                      step={5}
                      value={sliderVal}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setCreateDraft({
                          ...createDraft,
                          maxTracks: v >= sliderMax && createDraft.availableMatches >= 150 ? 0 : v,
                        });
                      }}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500">
                        Left = Stricter Elite Fits • Right = Wider Pool
                      </span>
                      <span
                        className={`font-semibold ${
                          !isAllMatches && createDraft.maxTracks <= 25
                            ? 'text-rose-400'
                            : !isAllMatches && createDraft.maxTracks <= 55
                            ? 'text-amber-300'
                            : 'text-emerald-400'
                        }`}
                      >
                        {isAllMatches
                          ? `Full Pool (All ${createDraft.availableMatches})`
                          : createDraft.maxTracks <= 25
                          ? 'Ultra-Strict (Top Elite Fits Only)'
                          : createDraft.maxTracks <= 55
                          ? 'Strict (High-Confidence Sweet Spot)'
                          : createDraft.maxTracks <= 110
                          ? 'Balanced'
                          : 'Wide Selection'}
                      </span>
                    </div>
                    {/* Quick Preset Chips */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {[
                        { label: '25 Elite', val: 25 },
                        { label: '50 Sweet Spot', val: 50 },
                        { label: '100 Wide', val: 100 },
                        {
                          label: `All (${createDraft.availableMatches})`,
                          val: 0,
                        },
                      ].map((chip) => {
                        const active =
                          chip.val === 0
                            ? isAllMatches
                            : !isAllMatches && createDraft.maxTracks === chip.val;
                        return (
                          <button
                            key={chip.label}
                            type="button"
                            onClick={() =>
                              setCreateDraft({ ...createDraft, maxTracks: chip.val })
                            }
                            className={`rounded-lg px-2 py-0.5 text-[10px] font-medium transition cursor-pointer ${
                              active
                                ? 'bg-emerald-500 text-slate-950 font-semibold'
                                : 'border border-slate-800 bg-[#131822] text-slate-400 hover:text-white'
                            }`}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                    {createDraft.maxTracks > 0 &&
                      createDraft.maxTracks > createDraft.availableMatches && (
                        <div
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${
                            !createDraft.autoFillEnabled
                              ? 'border-slate-700 bg-slate-800/60 text-slate-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          }`}
                        >
                          {!createDraft.autoFillEnabled ? (
                            <>
                              Your library has <strong>{createDraft.availableMatches}</strong>{' '}
                              matches — playlist will stay <strong>Liked Songs only</strong>.
                            </>
                          ) : (
                            <>
                              Your library has <strong>{createDraft.availableMatches}</strong>{' '}
                              matches — Spotilike will inject{' '}
                              <strong>
                                +
                                {Math.min(
                                  30,
                                  createDraft.maxTracks - createDraft.availableMatches
                                )}{' '}
                                new tracks
                              </strong>{' '}
                              using your Progressive Cascade settings below.
                            </>
                          )}
                        </div>
                      )}
                  </div>
                );
              })()}

              {/* Scientific Curation & Sequencing Strategy Selector */}
              <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">
                    Curation &amp; Sequencing Strategy
                  </span>
                  <span className="text-[10px] text-emerald-400 font-semibold">
                    MIR Science Engine
                  </span>
                </div>
                <select
                  value={createDraft.curationStrategy}
                  onChange={(e) =>
                    setCreateDraft({
                      ...createDraft,
                      curationStrategy: e.target.value as CurationStrategy,
                    })
                  }
                  className="w-full rounded-lg border border-slate-800 bg-[#131822] px-2.5 py-2 text-xs text-slate-200"
                >
                  <option value="hybrid">
                    All-In-One Hybrid (Recommended — Tags + MMR Diversity + Harmonic DJ Flow)
                  </option>
                  <option value="harmonic_dj">
                    DJ Harmonic &amp; BPM Flow (Camelot Wheel Key + Smooth Tempo Transitions)
                  </option>
                  <option value="mmr_diverse">
                    RecSys MMR Balanced Diversity (Prevents Sound/Artist Clustering)
                  </option>
                  <option value="iso_arc">
                    ISO Emotional Arc (Warmup → Peak Energy → Graceful Cooldown)
                  </option>
                  <option value="tags_strict">
                    Strict Tag &amp; Vibe Rank Only (Classic Best-Fit Order)
                  </option>
                </select>
              </div>

              {/* Public Playlist DNA Consensus Blending (Optional — 0 AI Tokens) */}
              <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Dna className="h-3.5 w-3.5 text-emerald-400" />
                    Public Playlist DNA Consensus
                  </span>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    0 AI Tokens • Crowd Wisdom
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Optionally blend real public playlists (Deezer, ListenBrainz, Spotify) into your
                  selection strategy to validate or expand matches from your Liked Songs.
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'off', label: 'Off (My Tags Only)' },
                      { id: 'boost', label: 'Boost Consensus' },
                      { id: 'amalgamate', label: 'Amalgamate (+Crowd)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setCreateDraft({ ...createDraft, dnaConsensusMode: opt.id })
                      }
                      className={`h-8 rounded-lg border px-2 text-[11px] font-medium transition cursor-pointer ${
                        createDraft.dnaConsensusMode === opt.id
                          ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300 font-semibold'
                          : 'border-slate-800 bg-[#131822] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {createDraft.dnaConsensusMode !== 'off' && (
                  <div className="space-y-2 border-t border-slate-800/80 pt-2.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={createDraft.dnaConsensusQuery}
                        onChange={(e) =>
                          setCreateDraft({
                            ...createDraft,
                            dnaConsensusQuery: e.target.value,
                            dnaConsensusTrackIds: [],
                            dnaPreviewStats: null,
                          })
                        }
                        placeholder="Public playlist theme to cross-check..."
                        className="h-8 flex-1 rounded-lg border border-slate-800 bg-[#131822] px-2.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={scanningDraftDna}
                        onClick={() => void handleScanDraftDna()}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${scanningDraftDna ? 'animate-spin' : ''}`}
                        />
                        {scanningDraftDna ? 'Scanning...' : 'Preview Consensus'}
                      </button>
                    </div>
                    {createDraft.dnaPreviewStats ? (
                      <div className="text-[11px] text-emerald-300">
                        ✓ Found <strong>{createDraft.dnaPreviewStats.matchedTracks}</strong>{' '}
                        consensus matches in your Liked Songs across{' '}
                        <strong>{createDraft.dnaPreviewStats.scannedPlaylists}</strong> public
                        playlists — ready to{' '}
                        {createDraft.dnaConsensusMode === 'amalgamate'
                          ? 'amalgamate & rank'
                          : 'boost to the top'}
                        .
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500">
                        Click Preview Consensus to inspect now, or Spotilike will auto-scan on
                        Create.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">Max Per Artist</span>
                    <span className="font-mono font-semibold text-sky-400">
                      {createDraft.maxPerArtist === 0
                        ? 'No Cap'
                        : `${createDraft.maxPerArtist} / artist`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={1}
                    value={createDraft.maxPerArtist}
                    onChange={(e) =>
                      setCreateDraft({ ...createDraft, maxPerArtist: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">Mainstream Floor</span>
                    <span className="font-mono font-semibold text-amber-400">
                      {createDraft.minPopularity === 0
                        ? 'All Cuts'
                        : createDraft.minPopularity <= 30
                        ? `Balanced (${createDraft.minPopularity}+)`
                        : createDraft.minPopularity <= 55
                        ? `Popular (${createDraft.minPopularity}+)`
                        : `Hits Only (${createDraft.minPopularity}+)`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={75}
                    step={5}
                    value={createDraft.minPopularity}
                    onChange={(e) =>
                      setCreateDraft({ ...createDraft, minPopularity: Number(e.target.value) })
                    }
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>
              </div>

              {(() => {
                const hasGap =
                  createDraft.maxTracks > 0 &&
                  createDraft.maxTracks > createDraft.availableMatches;
                const willInject = hasGap
                  ? createDraft.autoFillEnabled
                  : createDraft.alsoInfuseCount > 0;
                const aiCalls =
                  (createDraft.stage1Mode === 'ai' || createDraft.stage1Mode === 'both' ? 1 : 0) +
                  (createDraft.stage2Mode === 'ai' ? 1 : 0);

                return (
                  <div className="rounded-xl border border-slate-800 bg-[#0B0E14] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-200">
                        {hasGap
                          ? `Inject +${Math.min(30, createDraft.maxTracks - createDraft.availableMatches)} New Songs to Fill Gap`
                          : 'Inject Extra New Songs (Optional)'}
                      </label>
                      {willInject && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            aiCalls === 0
                              ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                              : 'border border-amber-500/30 bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {aiCalls === 0
                            ? '0 AI Tokens (100% Free)'
                            : `~${aiCalls} AI batch call${aiCalls > 1 ? 's' : ''}`}
                        </span>
                      )}
                    </div>

                    {hasGap ? (
                      <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={createDraft.autoFillEnabled}
                          onChange={(e) =>
                            setCreateDraft({ ...createDraft, autoFillEnabled: e.target.checked })
                          }
                          className="h-3.5 w-3.5 accent-emerald-500"
                        />
                        Auto-inject +{Math.min(30, createDraft.maxTracks - createDraft.availableMatches)}{' '}
                        new tracks (uncheck to keep {createDraft.availableMatches} Liked Songs only)
                      </label>
                    ) : (
                      <select
                        value={createDraft.alsoInfuseCount}
                        onChange={(e) =>
                          setCreateDraft({
                            ...createDraft,
                            alsoInfuseCount: Number(e.target.value),
                          })
                        }
                        className="w-full rounded-lg border border-slate-800 bg-[#131822] px-2.5 py-2 text-xs text-slate-200"
                      >
                        <option value={0}>None (My Liked Songs Only)</option>
                        <option value={5}>+5 verified new songs</option>
                        <option value={10}>+10 verified new songs</option>
                        <option value={15}>+15 verified new songs</option>
                        <option value={25}>+25 verified new songs</option>
                      </select>
                    )}

                    {/* Independent Per-Stage AI / No-AI Controls */}
                    {willInject && (
                      <div className="space-y-2.5 border-t border-slate-800/80 pt-2.5">
                        <div className="space-y-1">
                          <div className="text-[11px] font-medium text-slate-400">
                            Stage 1 — Candidate Harvest
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                { id: 'dna', label: 'Free DNA (0 tok)', needsAi: false },
                                { id: 'ai', label: 'AI Curator (1 call)', needsAi: true },
                                { id: 'both', label: 'Both (1 call)', needsAi: true },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={opt.needsAi && !hasAi}
                                onClick={() =>
                                  setCreateDraft({ ...createDraft, stage1Mode: opt.id })
                                }
                                className={`h-8 rounded-lg border px-2 text-[11px] font-medium transition cursor-pointer disabled:opacity-40 ${
                                  createDraft.stage1Mode === opt.id
                                    ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300 font-semibold'
                                    : 'border-slate-800 bg-[#131822] text-slate-300 hover:border-slate-700'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="text-[11px] font-medium text-slate-400">
                            Stage 2 — Sonic DNA Verification
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            {(
                              [
                                { id: 'free', label: 'Free BPM & Pop Cascade (0 tok)', needsAi: false },
                                { id: 'ai', label: 'AI Deep Verify (1 batch call)', needsAi: true },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={opt.needsAi && !hasAi}
                                onClick={() =>
                                  setCreateDraft({ ...createDraft, stage2Mode: opt.id })
                                }
                                className={`h-8 rounded-lg border px-2 text-[11px] font-medium transition cursor-pointer disabled:opacity-40 ${
                                  createDraft.stage2Mode === opt.id
                                    ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300 font-semibold'
                                    : 'border-slate-800 bg-[#131822] text-slate-300 hover:border-slate-700'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setCreateDraft(null)}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingDraft || !createDraft.name.trim()}
                onClick={() => void handleConfirmCreateDraft()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {creatingDraft ? 'Creating & Syncing...' : 'Create & Sync to Spotify'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (Spotilike Only vs Spotilike + Spotify) */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#131822] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Delete &ldquo;{deleteTarget.name}&rdquo;?
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Choose whether to just stop Spotilike from syncing it, or also remove the playlist
                  from your Spotify library.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete(true)}
                className="w-full rounded-xl bg-rose-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete from Spotilike AND Spotify'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete(false)}
                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
              >
                Remove from Spotilike Only (Keep on Spotify)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Progressive Cascade Inject New Songs Modal (v2.8.0) */}
      {injectTarget && (
        <InjectSongsModal
          playlist={injectTarget}
          status={status}
          onClose={() => setInjectTarget(null)}
          onInjected={async () => {
            await loadData();
            await refreshStatus();
          }}
        />
      )}

      {/* Smart Discovery Infusion & Auto-Infuse Modal */}
      {infusePlaylist && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#131822] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <Dna className="h-4 w-4 text-emerald-400" />
                  Infuse Discoveries: {infusePlaylist.name}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Curated playlists start with your own Liked Songs. Use Infusion to inject fresh
                  unowned crowd favorites on-demand — or automatically whenever your Liked Songs
                  library grows.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInfusePlaylist(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {infuseNotice && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                {infuseNotice}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Discovery Source
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'both', label: 'AI + DNA (Best)' },
                      { id: 'ai', label: 'AI Curator Only' },
                      { id: 'dna', label: 'Public DNA Only' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={opt.id === 'ai' && !hasAi}
                      onClick={() => setInfuseSource(opt.id)}
                      className={`rounded-xl border px-2.5 py-2 text-[11px] font-medium transition cursor-pointer disabled:opacity-40 ${
                        infuseSource === opt.id
                          ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300 font-semibold'
                          : 'border-slate-800 bg-[#0B0E14] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300">
                  Discovery Theme Query (Public Playlist DNA)
                </label>
                <input
                  type="text"
                  value={infuseQuery}
                  onChange={(e) => setInfuseQuery(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    New Songs Per Infusion
                  </label>
                  <select
                    value={infuseCount}
                    onChange={(e) => setInfuseCount(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-200"
                  >
                    <option value={5}>+5 new tracks</option>
                    <option value={10}>+10 new tracks</option>
                    <option value={15}>+15 new tracks</option>
                    <option value={25}>+25 new tracks</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    Auto-Infuse Growth Threshold
                  </label>
                  <select
                    value={autoInfuseMinNewLikes}
                    onChange={(e) => setAutoInfuseMinNewLikes(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-slate-200"
                  >
                    <option value={25}>Every 25 new Liked Songs</option>
                    <option value={50}>Every 50 new Liked Songs (Recommended)</option>
                    <option value={100}>Every 100 new Liked Songs</option>
                  </select>
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-[#0B0E14] p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoInfuseEnabled}
                  onChange={(e) => setAutoInfuseEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <div className="text-xs">
                  <div className="font-semibold text-white">
                    Enable Automatic Growth-Triggered Infusion
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    Automatically re-scans Playlist DNA and infuses +{infuseCount} fresh discoveries
                    once you&apos;ve added {autoInfuseMinNewLikes} new Liked Songs since the last
                    infusion.
                  </div>
                </div>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                disabled={infuseBusy}
                onClick={handleSaveAutoInfuse}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Save Auto-Infuse Settings
              </button>
              <button
                type="button"
                disabled={infuseBusy || !status?.spotifyConnected}
                onClick={handleInfuseNow}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
              >
                <Dna className="h-3.5 w-3.5" />
                {infuseBusy ? 'Infusing...' : `Infuse +${infuseCount} New Songs Now`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
