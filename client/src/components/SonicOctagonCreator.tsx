import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  ExternalLink,
  Music,
  Plus,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  api,
  type AppStatus,
  type CurationStrategy,
  type MoodRadarPoint,
} from '../lib/api';

interface SonicOctagonCreatorProps {
  mode: 'library' | 'discover';
  status: AppStatus | null;
  onCreated?: () => Promise<void>;
  onStagedToDiscover?: () => void;
}

interface OctagonZone {
  id: string;
  label: string;
  shortLabel: string;
  angleDeg: number; // 0 = right, counter-clockwise in standard math, we map cleanly
  color: string;
  valence: number;
  arousal: number;
  bpm: number;
  vibeHint: string;
}

const OCTAGON_ZONES: OctagonZone[] = [
  {
    id: 'adrenaline',
    label: 'Adrenaline & Hype',
    shortLabel: 'Adrenaline',
    angleDeg: -90,
    color: '#F97316',
    valence: 0.05,
    arousal: 0.94,
    bpm: 148,
    vibeHint: 'High-octane workout, rock anthems, relentless drive',
  },
  {
    id: 'euphoric',
    label: 'Euphoric Anthems',
    shortLabel: 'Euphoric',
    angleDeg: -45,
    color: '#34D399',
    valence: 0.78,
    arousal: 0.84,
    bpm: 126,
    vibeHint: 'Hands-up festival energy, bright pop, pure joy',
  },
  {
    id: 'groovy',
    label: 'Groovy & Feel-Good',
    shortLabel: 'Feel-Good',
    angleDeg: 0,
    color: '#FACC15',
    valence: 0.82,
    arousal: 0.54,
    bpm: 114,
    vibeHint: 'Funk, disco, sunny cruise, infectious rhythm',
  },
  {
    id: 'warm',
    label: 'Warm & Cozy',
    shortLabel: 'Warm & Cozy',
    angleDeg: 45,
    color: '#38BDF8',
    valence: 0.62,
    arousal: 0.24,
    bpm: 88,
    vibeHint: 'Morning coffee, acoustic folk, gentle soul & jazz',
  },
  {
    id: 'ambient',
    label: 'Calm & Ambient',
    shortLabel: 'Ambient',
    angleDeg: 90,
    color: '#2DD4BF',
    valence: 0.0,
    arousal: 0.12,
    bpm: 76,
    vibeHint: 'Deep focus, weightless chill, late-night unwind',
  },
  {
    id: 'melancholic',
    label: 'Melancholic & Deep',
    shortLabel: 'Melancholic',
    angleDeg: 135,
    color: '#A78BFA',
    valence: -0.68,
    arousal: 0.22,
    bpm: 82,
    vibeHint: 'Rainy window, slow burn, bittersweet introspection',
  },
  {
    id: 'midnight',
    label: 'Midnight Moody',
    shortLabel: 'Midnight',
    angleDeg: 180,
    color: '#818CF8',
    valence: -0.62,
    arousal: 0.52,
    bpm: 100,
    vibeHint: 'Neon city drive, brooding synth, atmospheric grooves',
  },
  {
    id: 'dark_intense',
    label: 'Dark Intensity',
    shortLabel: 'Dark Force',
    angleDeg: -135,
    color: '#F43F5E',
    valence: -0.72,
    arousal: 0.88,
    bpm: 140,
    vibeHint: 'Heavy riffs, aggressive bass, boss-fight tension',
  },
];

interface SandParticle {
  x: number; // normalized [-1..1]
  y: number; // normalized [-1..1]
  vx: number;
  vy: number;
  size: number;
  baseColor: string;
  alpha: number;
}

export function SonicOctagonCreator({
  mode,
  status,
  onCreated,
  onStagedToDiscover,
}: SonicOctagonCreatorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<SandParticle[]>([]);
  const puckRef = useRef<{ x: number; y: number }>({ x: 0.35, y: -0.25 });

  const [puck, setPuck] = useState<{ x: number; y: number }>({ x: 0.35, y: -0.25 });
  const [dragging, setDragging] = useState(false);
  const [libraryPoints, setLibraryPoints] = useState<MoodRadarPoint[]>([]);

  // Shared familiar sliders
  const [playlistName, setPlaylistName] = useState('');
  const [targetCount, setTargetCount] = useState(40);
  const [maxPerArtist, setMaxPerArtist] = useState(3);
  const [minPopularity, setMinPopularity] = useState(0);
  const [strategy, setStrategy] = useState<CurationStrategy>('hybrid');
  const [infuseExtra, setInfuseExtra] = useState(0);

  const [busy, setBusy] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasAi = Boolean(
    status?.enrichmentSummary.aiProvider && status.enrichmentSummary.aiProvider !== 'none'
  );

  // Sync ref for 60 FPS canvas loop without recreating effect
  useEffect(() => {
    puckRef.current = puck;
  }, [puck]);

  // Load library sonic coordinates for live preview in library mode
  useEffect(() => {
    if (mode === 'library') {
      api
        .getVisualMoodRadar()
        .then((res) => setLibraryPoints(res.points))
        .catch(() => {});
    }
  }, [mode]);

  // Compute interpolated Sonic DNA from puck position (x, y in unit octagon)
  const sonicTarget = useMemo(() => {
    const distFromCenter = Math.min(1, Math.hypot(puck.x, puck.y));
    // Map unit circle (x right = +valence, y up = +arousal) cleanly
    const valence = Math.max(-1, Math.min(1, Math.round(puck.x * 0.95 * 100) / 100));
    const arousal = Math.max(0.05, Math.min(0.98, Math.round((0.5 - puck.y * 0.46) * 100) / 100));
    const bpm = Math.round(74 + arousal * 82);

    // Find closest 2 octagon zones for rich naming & description
    const ranked = OCTAGON_ZONES.map((z) => {
      const rad = (z.angleDeg * Math.PI) / 180;
      const zx = Math.cos(rad);
      const zy = Math.sin(rad);
      return { z, d: Math.hypot(puck.x - zx, puck.y - zy) };
    }).sort((a, b) => a.d - b.d);

    const primary = ranked[0].z;
    const secondary = ranked[1].z;
    const isCenter = distFromCenter < 0.22;
    const isBlend = !isCenter && ranked[1].d - ranked[0].d < 0.28;

    const autoLabel = isCenter
      ? 'Balanced Sonic Core'
      : isBlend
      ? `${primary.shortLabel} × ${secondary.shortLabel}`
      : primary.label;

    return {
      valence,
      arousal,
      bpm,
      primary,
      secondary,
      autoLabel,
      distFromCenter,
      radius: isCenter ? 0.45 : Math.max(0.24, 0.42 - distFromCenter * 0.14),
    };
  }, [puck]);

  // Live matched library tracks in library mode
  const matchedLibrary = useMemo(() => {
    if (mode !== 'library') return [];
    return libraryPoints
      .map((p) => {
        const dv = (p.valence - sonicTarget.valence) / 2;
        const da = p.arousal - sonicTarget.arousal;
        return { p, dist: Math.hypot(dv, da) };
      })
      .filter((x) => x.dist <= sonicTarget.radius)
      .sort((a, b) => a.dist - b.dist);
  }, [mode, libraryPoints, sonicTarget]);

  // Initialize 280 magnetic sand particles once
  useEffect(() => {
    const particles: SandParticle[] = [];
    for (let i = 0; i < 280; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.9;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      // Assign color from nearest zone
      const deg = (Math.atan2(y, x) * 180) / Math.PI;
      let bestZone = OCTAGON_ZONES[0];
      let bestDiff = 999;
      for (const z of OCTAGON_ZONES) {
        const diff = Math.abs((((deg - z.angleDeg) % 360) + 540) % 360 - 180);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestZone = z;
        }
      }
      particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 0.002,
        vy: (Math.random() - 0.5) * 0.002,
        size: 1.2 + Math.random() * 1.9,
        baseColor: bestZone.color,
        alpha: 0.35 + Math.random() * 0.55,
      });
    }
    particlesRef.current = particles;
  }, []);

  // 60 FPS Magnetic Sand + Glowing Octagon Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, rect.width);
      const h = Math.max(280, rect.height);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      const cx = w / 2;
      const cy = h / 2;
      const octR = Math.min(w, h) * 0.39;
      const pk = puckRef.current;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep ambient backdrop
      const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, octR * 1.45);
      bg.addColorStop(0, '#111827');
      bg.addColorStop(1, '#070A10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Draw 8 glowing sector wedges inside the octagon
      OCTAGON_ZONES.forEach((z, idx) => {
        const a1 = ((z.angleDeg - 22.5) * Math.PI) / 180;
        const a2 = ((z.angleDeg + 22.5) * Math.PI) / 180;
        const x1 = cx + Math.cos(a1) * octR;
        const y1 = cy + Math.sin(a1) * octR;
        const x2 = cx + Math.cos(a2) * octR;
        const y2 = cy + Math.sin(a2) * octR;

        const rad = (z.angleDeg * Math.PI) / 180;
        const zx = Math.cos(rad);
        const zy = Math.sin(rad);
        const proximity = Math.max(0, 1 - Math.hypot(pk.x - zx, pk.y - zy) / 1.15);

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        ctx.fillStyle = z.color;
        ctx.globalAlpha = 0.04 + proximity * 0.16;
        ctx.fill();
        ctx.globalAlpha = 1;

        // Subtle spoke divider
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Outer octagon edge
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = proximity > 0.35 ? z.color : 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = proximity > 0.35 ? 2.2 : 1.2;
        ctx.stroke();

        // Zone label outside vertex
        const lx = cx + Math.cos(rad) * (octR + 24);
        const ly = cy + Math.sin(rad) * (octR + 18);
        ctx.font =
          proximity > 0.4
            ? '700 11px Inter, system-ui, sans-serif'
            : '500 10px Inter, system-ui, sans-serif';
        ctx.fillStyle = proximity > 0.4 ? z.color : 'rgba(203, 213, 225, 0.72)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(z.shortLabel, lx, ly);

        // Keep idx referenced cleanly
        void idx;
      });

      // Inner concentric guide octagon
      [0.35, 0.68].forEach((scale) => {
        ctx.beginPath();
        OCTAGON_ZONES.forEach((z, idx) => {
          const a = ((z.angleDeg - 22.5) * Math.PI) / 180;
          const x = cx + Math.cos(a) * octR * scale;
          const y = cy + Math.sin(a) * octR * scale;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      // Update & render Magnetic Sand Particles
      for (const p of particlesRef.current) {
        const dx = pk.x - p.x;
        const dy = pk.y - p.y;
        const dist = Math.hypot(dx, dy) + 0.001;

        // Gentle magnetic pull toward puck + soft orbital swirl so sand feels alive & silky
        if (dist < 0.75) {
          const pull = (0.75 - dist) * 0.0022;
          p.vx += (dx / dist) * pull - (dy / dist) * 0.00055;
          p.vy += (dy / dist) * pull + (dx / dist) * 0.00055;
        } else {
          // Gentle ambient drift back toward home octagon
          p.vx += (Math.sin(t + p.y * 4) * 0.00018);
          p.vy += (Math.cos(t + p.x * 4) * 0.00018);
        }

        // Damping
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.x += p.vx;
        p.y += p.vy;

        // Keep sand softly bounded inside the octagon radius
        const pr = Math.hypot(p.x, p.y);
        if (pr > 0.92) {
          p.x = (p.x / pr) * 0.92;
          p.y = (p.y / pr) * 0.92;
          p.vx *= -0.4;
          p.vy *= -0.4;
        }

        const sx = cx + p.x * octR;
        const sy = cy + p.y * octR;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.baseColor;
        ctx.globalAlpha = dist < 0.35 ? Math.min(1, p.alpha + 0.35) : p.alpha * 0.75;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draggable Glowing Puck
      const px = cx + pk.x * octR;
      const py = cy + pk.y * octR;

      // Magnetic aura ring
      const aura = ctx.createRadialGradient(px, py, 4, px, py, 46);
      aura.addColorStop(0, 'rgba(52, 211, 153, 0.55)');
      aura.addColorStop(0.5, 'rgba(52, 211, 153, 0.14)');
      aura.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(px, py, 46, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing ring
      const ringR = 14 + Math.sin(t * 3.5) * 2.5;
      ctx.beginPath();
      ctx.arc(px, py, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(167, 243, 208, 0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Crisp inner core
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const updatePuckFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const octR = Math.min(rect.width, rect.height) * 0.39;
    let nx = (clientX - rect.left - cx) / octR;
    let ny = (clientY - rect.top - cy) / octR;
    const r = Math.hypot(nx, ny);
    if (r > 0.92) {
      nx = (nx / r) * 0.92;
      ny = (ny / r) * 0.92;
    }
    setPuck({ x: nx, y: ny });
    setResultMsg(null);
    setResultUrl(null);
    setError(null);
  };

  const handleAction = async (createSpotifyForDiscover = false) => {
    setBusy(true);
    setError(null);
    setResultMsg(null);
    setResultUrl(null);
    const finalName = playlistName.trim() || `${sonicTarget.autoLabel}`;

    try {
      if (mode === 'library') {
        const vMin = Math.max(-1, Math.round((sonicTarget.valence - sonicTarget.radius * 2) * 100) / 100);
        const vMax = Math.min(1, Math.round((sonicTarget.valence + sonicTarget.radius * 2) * 100) / 100);
        const aMin = Math.max(0, Math.round((sonicTarget.arousal - sonicTarget.radius) * 100) / 100);
        const aMax = Math.min(1, Math.round((sonicTarget.arousal + sonicTarget.radius) * 100) / 100);

        const created = await api.createPlaylist({
          name: finalName,
          description: `Sonic Octagon (${sonicTarget.autoLabel} • ~${sonicTarget.bpm} BPM) — ${sonicTarget.primary.vibeHint}`,
          folder: 'Sonic Octagon',
          rule: {
            category: 'combination',
            groups: [
              {
                conditions: [
                  { field: 'min_valence', value: String(vMin) },
                  { field: 'max_valence', value: String(vMax) },
                  { field: 'min_arousal', value: String(aMin) },
                  { field: 'max_arousal', value: String(aMax) },
                ],
              },
            ],
          },
          filters: {
            dedupAlternateVersions: true,
            maxTracks: targetCount,
            maxTracksPerArtist: maxPerArtist > 0 ? maxPerArtist : null,
            minPopularity: minPopularity > 0 ? minPopularity : null,
            curationStrategy: strategy,
            sortMode: 'best_fit',
          },
          refreshCadence: 'live',
          syncNow: Boolean(status?.spotifyConnected),
        });

        const gap = Math.max(0, targetCount - matchedLibrary.length);
        const totalInfuse = Math.min(30, infuseExtra + (gap > 0 ? gap : 0));
        if (totalInfuse > 0 && status?.spotifyConnected) {
          try {
            await api.infusePlaylist(
              created.playlist.id,
              totalInfuse,
              sonicTarget.autoLabel,
              hasAi ? 'both' : 'dna'
            );
          } catch {
            // non-fatal
          }
        }

        setResultMsg(
          `Created & synced "${finalName}" (${matchedLibrary.length} library matches${
            totalInfuse > 0 ? ` + up to ${totalInfuse} fresh AI/DNA infusions` : ''
          })!`
        );
        if (onCreated) await onCreated();
      } else {
        // Purely new unowned discovery songs!
        const res = await api.runOctagonDiscover({
          label: sonicTarget.autoLabel,
          valence: sonicTarget.valence,
          arousal: sonicTarget.arousal,
          targetBpm: sonicTarget.bpm,
          count: targetCount,
          maxPerArtist,
          minPopularity,
          createSpotifyPlaylist: createSpotifyForDiscover,
          playlistName: finalName,
        });
        if (res.mode === 'playlist') {
          setResultMsg(`Created all-new Spotify playlist "${finalName}" with ${res.count} brand-new tracks!`);
          setResultUrl(res.spotifyUrl || null);
        } else {
          setResultMsg(`Staged ${res.count} brand-new "${sonicTarget.autoLabel}" tracks into Discover!`);
          if (onStagedToDiscover) onStagedToDiscover();
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build Sonic Octagon playlist');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left: 60 FPS Magnetic Sand Sonic Octagon */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#070A10] lg:col-span-6 flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3 text-xs">
          <span className="flex items-center gap-2 font-semibold text-white">
            <Compass className="h-4 w-4 text-emerald-400" />
            Sonic Octagon {mode === 'library' ? '(My Likes + Optional Infuse)' : '(100% New Songs)'}
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: `${sonicTarget.primary.color}22`,
              color: sonicTarget.primary.color,
            }}
          >
            {sonicTarget.autoLabel}
          </span>
        </div>

        <canvas
          ref={canvasRef}
          onMouseDown={(e) => {
            setDragging(true);
            updatePuckFromPointer(e.clientX, e.clientY);
          }}
          onMouseMove={(e) => {
            if (dragging) updatePuckFromPointer(e.clientX, e.clientY);
          }}
          onMouseUp={() => setDragging(false)}
          onMouseLeave={() => setDragging(false)}
          onTouchStart={(e) => {
            if (e.touches[0]) {
              setDragging(true);
              updatePuckFromPointer(e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          onTouchMove={(e) => {
            if (dragging && e.touches[0]) {
              updatePuckFromPointer(e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          onTouchEnd={() => setDragging(false)}
          className="h-[420px] w-full cursor-grab active:cursor-grabbing block touch-none"
        />

        <div className="border-t border-slate-800/80 bg-[#0B0E14] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>Drag the glowing puck anywhere inside the octagon to blend sonic zones.</span>
          <span className="font-mono text-emerald-300">
            V {sonicTarget.valence} · A {sonicTarget.arousal} · ~{sonicTarget.bpm} BPM
          </span>
        </div>
      </div>

      {/* Right: Sliders, Strategy & Live Preview */}
      <div className="rounded-2xl border border-slate-800 bg-[#131822] p-5 lg:col-span-6 flex flex-col justify-between space-y-4">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-white">{sonicTarget.autoLabel}</h3>
              <p className="text-xs text-slate-400">{sonicTarget.primary.vibeHint}</p>
            </div>
            {mode === 'library' && (
              <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                {matchedLibrary.length} library matches
              </span>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-400">
              Custom Playlist Name (optional)
            </label>
            <input
              type="text"
              value={playlistName}
              onChange={(e) => setPlaylistName(e.target.value)}
              placeholder={sonicTarget.autoLabel}
              className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Familiar 3 Sliders */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0B0E14] p-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">Target Song Count</span>
                <span className="font-mono font-semibold text-emerald-400">
                  {targetCount} tracks
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={mode === 'discover' ? 60 : 120}
                step={5}
                value={targetCount}
                onChange={(e) => setTargetCount(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">Max Per Artist</span>
                  <span className="font-mono font-semibold text-sky-400">
                    {maxPerArtist === 0 ? 'No Cap' : `${maxPerArtist} / artist`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={1}
                  value={maxPerArtist}
                  onChange={(e) => setMaxPerArtist(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">Mainstream Floor</span>
                  <span className="font-mono font-semibold text-amber-400">
                    {minPopularity === 0
                      ? 'All Cuts'
                      : minPopularity <= 35
                      ? `Balanced (${minPopularity}+)`
                      : minPopularity <= 60
                      ? `Popular (${minPopularity}+)`
                      : `Hits Only (${minPopularity}+)`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={75}
                  step={5}
                  value={minPopularity}
                  onChange={(e) => setMinPopularity(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {mode === 'library' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-400">
                  Curation Strategy
                </label>
                <select
                  value={strategy}
                  onChange={(e) => setStrategy(e.target.value as CurationStrategy)}
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-2.5 py-2 text-xs text-slate-200"
                >
                  <option value="hybrid">All-In-One Hybrid (Recommended)</option>
                  <option value="harmonic_dj">DJ Harmonic &amp; BPM Flow</option>
                  <option value="mmr_diverse">RecSys MMR Diversity</option>
                  <option value="iso_arc">ISO Emotional Arc</option>
                  <option value="tags_strict">Strict Rank Only</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-400">
                  Optional New Song Infusion
                </label>
                <select
                  value={infuseExtra}
                  onChange={(e) => setInfuseExtra(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-800 bg-[#0B0E14] px-2.5 py-2 text-xs text-slate-200"
                >
                  <option value={0}>My Liked Songs Only</option>
                  <option value={10}>+10 fresh {hasAi ? 'AI/DNA' : 'DNA'} songs</option>
                  <option value={20}>+20 fresh {hasAi ? 'AI/DNA' : 'DNA'} songs</option>
                  <option value={30}>+30 fresh {hasAi ? 'AI/DNA' : 'DNA'} songs</option>
                </select>
              </div>
            </div>
          )}

          {/* Live Sample Tracks Preview (Library mode) */}
          {mode === 'library' && matchedLibrary.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Closest Matches in Your Library
              </div>
              <div className="grid grid-cols-2 gap-1.5 max-h-32 overflow-y-auto pr-1">
                {matchedLibrary.slice(0, 6).map(({ p }) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-800/70 bg-[#0B0E14] p-1.5"
                  >
                    {p.albumImageUrl ? (
                      <img
                        src={p.albumImageUrl}
                        alt={p.name}
                        className="h-7 w-7 rounded object-cover"
                      />
                    ) : (
                      <Music className="h-4 w-4 text-slate-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-medium text-white">{p.name}</div>
                      <div className="truncate text-[9px] text-slate-400">
                        {p.artist} · {p.bpm} BPM
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Status + Action Buttons */}
        <div className="space-y-2 pt-2 border-t border-slate-800">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
          {resultMsg && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              <span className="flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                {resultMsg}
              </span>
              {resultUrl && (
                <a
                  href={resultUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-300 underline shrink-0"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          {mode === 'library' ? (
            <button
              type="button"
              disabled={busy || matchedLibrary.length === 0}
              onClick={() => void handleAction(false)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {busy ? 'Creating & Syncing...' : `Create & Sync "${playlistName.trim() || sonicTarget.autoLabel}"`}
            </button>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAction(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {busy ? 'Discovering...' : 'Stage in Discover Queue'}
              </button>
              <button
                type="button"
                disabled={busy || !status?.spotifyConnected}
                onClick={() => void handleAction(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
              >
                <Wand2 className="h-3.5 w-3.5" />
                {busy ? 'Creating...' : 'Create All-New Playlist'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
