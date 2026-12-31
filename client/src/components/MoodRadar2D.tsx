import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Compass, Music, Plus, Sparkles } from 'lucide-react';
import { api, type MoodRadarPoint } from '../lib/api';

const QUADRANT_ZONES = [
  { label: 'Euphoric & Hype', v: 0.55, a: 0.8, color: '#34D399' },
  { label: 'Warm & Peaceful', v: 0.5, a: 0.25, color: '#38BDF8' },
  { label: 'Melancholic & Atmospheric', v: -0.5, a: 0.25, color: '#A78BFA' },
  { label: 'Intense & Brooding', v: -0.5, a: 0.82, color: '#F43F5E' },
];

function getPointColor(v: number, a: number): string {
  if (v >= 0 && a >= 0.5) return '#34D399'; // Euphoric / Party / Upbeat
  if (v >= 0 && a < 0.5) return '#38BDF8'; // Warm / Chill
  if (v < 0 && a < 0.5) return '#A78BFA'; // Moody / Atmospheric
  return '#F43F5E'; // Intense / Dark High Energy
}

export function MoodRadar2D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [points, setPoints] = useState<MoodRadarPoint[]>([]);
  const [loading, setLoading] = useState(true);

  // Target probe coordinates in Russell's Circumplex space
  const [probe, setProbe] = useState<{ v: number; a: number; radius: number }>({
    v: 0.35,
    a: 0.3,
    radius: 0.32,
  });
  const [hovered, setHovered] = useState<MoodRadarPoint | null>(null);
  const [dragging, setDragging] = useState(false);
  const [spawning, setSpawning] = useState(false);
  const [spawnedName, setSpawnedName] = useState<string | null>(null);

  useEffect(() => {
    api
      .getVisualMoodRadar()
      .then((res) => setPoints(res.points))
      .finally(() => setLoading(false));
  }, []);

  // Compute tracks inside the probe circle
  const matchedTracks = useMemo(() => {
    return points
      .map((p) => {
        const dv = (p.valence - probe.v) / 2; // normalized to [-1..1] span
        const da = p.arousal - probe.a;
        const dist = Math.hypot(dv, da);
        return { p, dist };
      })
      .filter((x) => x.dist <= probe.radius)
      .sort((a, b) => a.dist - b.dist);
  }, [points, probe]);

  const zoneLabel = useMemo(() => {
    if (probe.v >= 0.15 && probe.a >= 0.55) return 'Euphoric & Hype';
    if (probe.v >= 0.15 && probe.a < 0.55) return 'Warm & Peaceful';
    if (probe.v < -0.15 && probe.a < 0.55) return 'Melancholic & Atmospheric';
    if (probe.v < -0.15 && probe.a >= 0.55) return 'Intense & Brooding';
    return probe.a >= 0.55 ? 'High-Energy Drive' : 'Balanced & Mellow';
  }, [probe.v, probe.a]);

  // Coordinate transforms (Valence [-1..1] -> X, Arousal [0..1] -> Y inverted)
  const pad = 34;
  const toCanvas = (v: number, a: number, w: number, h: number): [number, number] => {
    const x = pad + ((v + 1) / 2) * (w - pad * 2);
    const y = pad + (1 - a) * (h - pad * 2);
    return [x, y];
  };
  const fromCanvas = (x: number, y: number, w: number, h: number): { v: number; a: number } => {
    const v = Math.max(-1, Math.min(1, ((x - pad) / (w - pad * 2)) * 2 - 1));
    const a = Math.max(0, Math.min(1, 1 - (y - pad) / (h - pad * 2)));
    return { v: Math.round(v * 100) / 100, a: Math.round(a * 100) / 100 };
  };

  // 60 FPS Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const start = performance.now();

    const render = (now: number) => {
      const t = (now - start) / 1000;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(320, rect.width);
      const h = Math.max(320, rect.height);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Dark radial backdrop
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, w * 0.65);
      bg.addColorStop(0, '#101827');
      bg.addColorStop(1, '#070A10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle concentric rings + crosshairs
      const [cx, cy] = toCanvas(0, 0.5, w, h);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      [0.18, 0.34, 0.48].forEach((rFrac) => {
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(w, h) * rFrac, 0, Math.PI * 2);
        ctx.stroke();
      });

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.beginPath();
      ctx.moveTo(pad, cy);
      ctx.lineTo(w - pad, cy);
      ctx.moveTo(cx, pad);
      ctx.lineTo(cx, h - pad);
      ctx.stroke();

      // Axis labels
      ctx.font = '600 10px Inter, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      ctx.textAlign = 'center';
      ctx.fillText('HIGH AROUSAL (INTENSE / FAST)', cx, 18);
      ctx.fillText('LOW AROUSAL (CALM / AMBIENT)', cx, h - 10);
      ctx.textAlign = 'left';
      ctx.fillText('DARK / MOODY', pad + 4, cy - 6);
      ctx.textAlign = 'right';
      ctx.fillText('WARM / EUPHORIC', w - pad - 4, cy - 6);

      // Plot every song dot
      const matchedSet = new Set(matchedTracks.map((m) => m.p.id));
      for (const p of points) {
        const [x, y] = toCanvas(p.valence, p.arousal, w, h);
        const inZone = matchedSet.has(p.id);
        const isHov = hovered?.id === p.id;
        ctx.beginPath();
        ctx.arc(x, y, isHov ? 6 : inZone ? 3.4 : 2.1, 0, Math.PI * 2);
        ctx.fillStyle = getPointColor(p.valence, p.arousal);
        ctx.globalAlpha = isHov ? 1 : inZone ? 0.92 : 0.25;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Probe selection circle with gentle breathing glow
      const [px, py] = toCanvas(probe.v, probe.a, w, h);
      const rx = probe.radius * (w - pad * 2);
      const ry = probe.radius * (h - pad * 2);
      const pulse = 1 + Math.sin(t * 2.5) * 0.02;

      ctx.beginPath();
      ctx.ellipse(px, py, rx * pulse, ry * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(52, 211, 153, 0.09)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Probe center crosshair
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#34D399';
      ctx.fill();

      ctx.restore();
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [points, matchedTracks, probe, hovered]);

  const updateProbeFromEvent = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const coords = fromCanvas(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
    setProbe((prev) => ({ ...prev, v: coords.v, a: coords.a }));
    setSpawnedName(null);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dragging) {
      updateProbeFromEvent(e);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let best: MoodRadarPoint | null = null;
    let bestDist = 14;
    for (const p of points) {
      const [x, y] = toCanvas(p.valence, p.arousal, rect.width, rect.height);
      const d = Math.hypot(mx - x, my - y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    setHovered(best);
  };

  const handleSpawnZonePlaylist = async () => {
    setSpawning(true);
    setSpawnedName(null);
    try {
      const vMin = Math.max(-1, Math.round((probe.v - probe.radius * 2) * 100) / 100);
      const vMax = Math.min(1, Math.round((probe.v + probe.radius * 2) * 100) / 100);
      const aMin = Math.max(0, Math.round((probe.a - probe.radius) * 100) / 100);
      const aMax = Math.min(1, Math.round((probe.a + probe.radius) * 100) / 100);
      const name = `${zoneLabel} Radar`;
      await api.createPlaylist({
        name,
        description: `Russell Circumplex Mood Zone (Valence ${vMin}..${vMax}, Arousal ${aMin}..${aMax}) — sequenced with Hybrid MMR + Harmonic DJ Flow.`,
        folder: 'Mood Radar',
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
          maxTracks: Math.min(60, Math.max(25, matchedTracks.length)),
          maxTracksPerArtist: 3,
          curationStrategy: 'hybrid',
          sortMode: 'best_fit',
        },
        refreshCadence: 'live',
        syncNow: true,
      });
      setSpawnedName(name);
    } finally {
      setSpawning(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[520px] items-center justify-center rounded-2xl border border-slate-800 bg-[#131822] text-sm text-slate-400">
        Plotting your library on Russell&apos;s Circumplex Mood Plane...
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* 2D Circumplex Canvas */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-[#070A10] lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-2.5 text-xs">
          <span className="flex items-center gap-2 font-semibold text-white">
            <Compass className="h-4 w-4 text-emerald-400" />
            Russell&apos;s 2D Mood Radar (Valence × Arousal)
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400">Zone Radius:</span>
            <input
              type="range"
              min={0.12}
              max={0.5}
              step={0.02}
              value={probe.radius}
              onChange={(e) => setProbe((p) => ({ ...p, radius: Number(e.target.value) }))}
              className="w-24 accent-emerald-500 cursor-pointer"
            />
          </div>
        </div>

        <canvas
          ref={canvasRef}
          onMouseDown={(e) => {
            setDragging(true);
            updateProbeFromEvent(e);
          }}
          onMouseMove={handleMouseMove}
          onMouseUp={() => setDragging(false)}
          onMouseLeave={() => setDragging(false)}
          className="h-[440px] w-full cursor-crosshair block"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 bg-[#0B0E14] px-4 py-2 text-[11px] text-slate-400">
          <span>Click or drag anywhere on the radar to pull songs from that exact mood zone.</span>
          {hovered && (
            <span className="font-medium text-emerald-300 truncate max-w-sm">
              {hovered.name} — {hovered.artist} ({hovered.bpm} BPM · {hovered.camelotKey})
            </span>
          )}
        </div>
      </div>

      {/* Zone Inspector & Spawner */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-4">
        <div className="space-y-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Active Mood Zone
            </div>
            <h3 className="text-xl font-bold text-white">{zoneLabel}</h3>
            <p className="text-xs text-slate-400">
              <strong className="text-white">{matchedTracks.length}</strong> matching tracks •
              Valence <span className="font-mono text-emerald-300">{probe.v}</span> · Arousal{' '}
              <span className="font-mono text-sky-300">{probe.a}</span>
            </p>
          </div>

          {/* Quick Quadrant Presets */}
          <div className="grid grid-cols-2 gap-1.5">
            {QUADRANT_ZONES.map((z) => (
              <button
                key={z.label}
                type="button"
                onClick={() => setProbe((p) => ({ ...p, v: z.v, a: z.a }))}
                className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-300 hover:border-emerald-500/40 cursor-pointer"
              >
                <span
                  className="mr-1.5 inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: z.color }}
                />
                {z.label}
              </button>
            ))}
          </div>

          {/* Closest Songs in Zone */}
          <div>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Closest Tracks in This Zone
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {matchedTracks.slice(0, 12).map(({ p }) => (
                <div
                  key={p.id}
                  className="flex items-center gap-2.5 rounded-lg border border-slate-800/70 bg-[#0B0E14] p-1.5"
                >
                  {p.albumImageUrl ? (
                    <img
                      src={p.albumImageUrl}
                      alt={p.name}
                      className="h-8 w-8 rounded object-cover"
                    />
                  ) : (
                    <div className="flex h-8 w-8 items-center justify-center rounded bg-slate-800 text-slate-500">
                      <Music className="h-3.5 w-3.5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-white">{p.name}</div>
                    <div className="truncate text-[10px] text-slate-400">
                      {p.artist} • {p.bpm} BPM · {p.camelotKey}
                    </div>
                  </div>
                </div>
              ))}
              {matchedTracks.length === 0 && (
                <div className="py-6 text-center text-xs text-slate-500">
                  Drag the probe or widen the radius to capture tracks.
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800 space-y-2">
          {spawnedName && (
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              Created &amp; synced &ldquo;{spawnedName}&rdquo;!
            </div>
          )}
          <button
            type="button"
            disabled={spawning || matchedTracks.length === 0}
            onClick={() => void handleSpawnZonePlaylist()}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {spawning ? 'Creating...' : `Spawn Live "${zoneLabel}" Playlist`}
          </button>
          <p className="text-[10px] text-slate-500 flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-amber-400 shrink-0" />
            Uses Hybrid MMR + Harmonic DJ Flow automatically.
          </p>
        </div>
      </div>
    </div>
  );
}
