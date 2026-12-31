import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Globe, Music, Plus, Sparkles } from 'lucide-react';
import { api, type WorldRegionStat } from '../lib/api';

// Approximate [lon, lat] coordinates for every nationality demonym in Spotilike taxonomy
const NATIONALITY_COORDS: Record<string, { lon: number; lat: number; country: string }> = {
  American: { lon: -98.5, lat: 39.8, country: 'United States' },
  Canadian: { lon: -106.3, lat: 56.1, country: 'Canada' },
  Mexican: { lon: -102.5, lat: 23.6, country: 'Mexico' },
  'Puerto Rican': { lon: -66.5, lat: 18.2, country: 'Puerto Rico' },
  Jamaican: { lon: -77.3, lat: 18.1, country: 'Jamaica' },
  Colombian: { lon: -74.3, lat: 4.6, country: 'Colombia' },
  Brazilian: { lon: -51.9, lat: -14.2, country: 'Brazil' },
  Argentine: { lon: -63.6, lat: -38.4, country: 'Argentina' },
  Chilean: { lon: -71.5, lat: -35.7, country: 'Chile' },
  British: { lon: -2.0, lat: 54.0, country: 'United Kingdom' },
  Irish: { lon: -8.2, lat: 53.4, country: 'Ireland' },
  Icelandic: { lon: -19.0, lat: 64.9, country: 'Iceland' },
  French: { lon: 2.2, lat: 46.2, country: 'France' },
  Spanish: { lon: -3.7, lat: 40.5, country: 'Spain' },
  Portuguese: { lon: -8.2, lat: 39.4, country: 'Portugal' },
  German: { lon: 10.4, lat: 51.2, country: 'Germany' },
  Dutch: { lon: 5.3, lat: 52.1, country: 'Netherlands' },
  Belgian: { lon: 4.5, lat: 50.5, country: 'Belgium' },
  Swiss: { lon: 8.2, lat: 46.8, country: 'Switzerland' },
  Austrian: { lon: 14.5, lat: 47.5, country: 'Austria' },
  Italian: { lon: 12.6, lat: 41.9, country: 'Italy' },
  Swedish: { lon: 18.6, lat: 60.1, country: 'Sweden' },
  Norwegian: { lon: 8.5, lat: 60.5, country: 'Norway' },
  Danish: { lon: 9.5, lat: 56.2, country: 'Denmark' },
  Finnish: { lon: 25.7, lat: 61.9, country: 'Finland' },
  Polish: { lon: 19.1, lat: 51.9, country: 'Poland' },
  Czech: { lon: 15.5, lat: 49.8, country: 'Czechia' },
  Hungarian: { lon: 19.5, lat: 47.2, country: 'Hungary' },
  Greek: { lon: 21.8, lat: 39.1, country: 'Greece' },
  Ukrainian: { lon: 31.2, lat: 48.4, country: 'Ukraine' },
  Turkish: { lon: 35.2, lat: 38.9, country: 'Turkey' },
  Israeli: { lon: 34.8, lat: 31.0, country: 'Israel' },
  Nigerian: { lon: 8.7, lat: 9.1, country: 'Nigeria' },
  'South African': { lon: 22.9, lat: -30.6, country: 'South Africa' },
  Indian: { lon: 78.9, lat: 20.6, country: 'India' },
  Chinese: { lon: 104.2, lat: 35.9, country: 'China' },
  Taiwanese: { lon: 121.0, lat: 23.7, country: 'Taiwan' },
  Thai: { lon: 100.9, lat: 15.8, country: 'Thailand' },
  Indonesian: { lon: 113.9, lat: -0.8, country: 'Indonesia' },
  Japanese: { lon: 138.2, lat: 36.2, country: 'Japan' },
  Korean: { lon: 127.8, lat: 35.9, country: 'South Korea' },
  Australian: { lon: 133.8, lat: -25.3, country: 'Australia' },
  Kiwi: { lon: 174.9, lat: -40.9, country: 'New Zealand' },
};

// Simplified stylized continent polygons [lon, lat] for crisp neon cyber-atlas rendering
const CONTINENTS: Array<Array<[number, number]>> = [
  // North America
  [
    [-168, 65], [-140, 70], [-95, 68], [-62, 54], [-55, 46], [-72, 42], [-80, 26],
    [-88, 21], [-83, 10], [-78, 8], [-92, 15], [-105, 20], [-115, 32], [-125, 49], [-145, 60],
  ],
  // Greenland
  [[-52, 60], [-42, 65], [-20, 76], [-32, 82], [-58, 78], [-55, 68]],
  // South America
  [
    [-80, 9], [-62, 10], [-35, -6], [-38, -18], [-52, -34], [-68, -55], [-75, -45], [-72, -18], [-81, -5],
  ],
  // Europe
  [
    [-10, 36], [4, 37], [16, 38], [28, 37], [40, 46], [52, 58], [32, 70], [10, 68],
    [5, 59], [-5, 58], [-10, 52], [-4, 44],
  ],
  // Africa
  [
    [-17, 15], [-6, 35], [10, 37], [32, 31], [43, 12], [51, 11], [40, -10], [34, -26],
    [20, -35], [12, -18], [9, 4], [-8, 5],
  ],
  // Asia
  [
    [35, 36], [45, 42], [60, 55], [90, 72], [140, 70], [170, 65], [142, 50], [130, 35],
    [122, 30], [108, 16], [100, 6], [92, 22], [78, 8], [68, 24], [56, 24], [45, 13], [35, 29],
  ],
  // Japan
  [[130, 31], [136, 34], [141, 38], [145, 44], [140, 42], [135, 36]],
  // Australia
  [[114, -22], [129, -12], [142, -11], [153, -26], [148, -38], [135, -34], [115, -34]],
  // New Zealand
  [[167, -46], [173, -41], [178, -37], [174, -35], [169, -43]],
  // Indonesia / SE Asia islands
  [[96, 5], [105, -6], [120, -8], [130, -4], [118, 2], [104, 2]],
];

export function WorldSoundMap() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [regions, setRegions] = useState<WorldRegionStat[]>([]);
  const [totalWithOrigin, setTotalWithOrigin] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<WorldRegionStat | null>(null);
  const [hovered, setHovered] = useState<WorldRegionStat | null>(null);
  const [spawning, setSpawning] = useState(false);
  const [spawnedName, setSpawnedName] = useState<string | null>(null);

  useEffect(() => {
    api
      .getVisualWorld()
      .then((res) => {
        setRegions(res.regions);
        setTotalWithOrigin(res.totalWithOrigin);
        if (res.regions.length > 0) setSelected(res.regions[0]);
      })
      .finally(() => setLoading(false));
  }, []);

  const mappedRegions = useMemo(
    () =>
      regions
        .map((r) => {
          const meta = NATIONALITY_COORDS[r.nationality];
          if (!meta) return null;
          return { ...r, ...meta };
        })
        .filter((x): x is WorldRegionStat & { lon: number; lat: number; country: string } => Boolean(x)),
    [regions]
  );

  // Project lon/lat onto canvas coordinates
  const project = (lon: number, lat: number, w: number, h: number): [number, number] => {
    const x = ((lon + 180) / 360) * w;
    const y = ((90 - lat) / 165) * h * 0.94 + h * 0.03;
    return [x, y];
  };

  // 60 FPS Canvas renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      const t = (now - startTime) / 1000;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, rect.width);
      const h = Math.max(260, rect.height);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Background radial gradient
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.7);
      bg.addColorStop(0, '#0F172A');
      bg.addColorStop(1, '#070A10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Cyber lat/lon grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      for (let lon = -150; lon <= 150; lon += 30) {
        const [x] = project(lon, 0, w, h);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let lat = -60; lat <= 75; lat += 25) {
        const [, y] = project(0, lat, w, h);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Continents
      for (const poly of CONTINENTS) {
        ctx.beginPath();
        poly.forEach(([lon, lat], idx) => {
          const [x, y] = project(lon, lat, w, h);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
        ctx.fillStyle = 'rgba(30, 41, 59, 0.65)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Animated neon arcs from #1 hub to top 10 other regions
      const hub = mappedRegions[0];
      if (hub) {
        const [hx, hy] = project(hub.lon, hub.lat, w, h);
        const targets = mappedRegions.slice(1, 12);
        targets.forEach((target, idx) => {
          const [tx, ty] = project(target.lon, target.lat, w, h);
          const mx = (hx + tx) / 2;
          const my = Math.min(hy, ty) - Math.min(90, Math.hypot(tx - hx, ty - hy) * 0.22);

          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.quadraticCurveTo(mx, my, tx, ty);
          const isActive =
            selected?.nationality === target.nationality ||
            selected?.nationality === hub.nationality;
          ctx.strokeStyle = isActive
            ? 'rgba(52, 211, 153, 0.38)'
            : 'rgba(56, 189, 248, 0.15)';
          ctx.lineWidth = isActive ? 1.6 : 1;
          ctx.stroke();

          // Traveling neon pulse packet along the quadratic bezier
          const p = (t * 0.28 + idx * 0.17) % 1;
          const inv = 1 - p;
          const px = inv * inv * hx + 2 * inv * p * mx + p * p * tx;
          const py = inv * inv * hy + 2 * inv * p * my + p * p * ty;
          ctx.beginPath();
          ctx.arc(px, py, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = '#34D399';
          ctx.fill();
        });
      }

      // Glowing country nodes
      const maxCount = Math.max(1, mappedRegions[0]?.trackCount || 1);
      for (const r of mappedRegions) {
        const [x, y] = project(r.lon, r.lat, w, h);
        const ratio = Math.sqrt(r.trackCount / maxCount);
        const radius = 4.5 + ratio * 12;
        const isSel = selected?.nationality === r.nationality;
        const isHov = hovered?.nationality === r.nationality;

        // Pulsing sonar halo
        const pulse = (t * 1.1 + r.lon * 0.03) % 1;
        ctx.beginPath();
        ctx.arc(x, y, radius + pulse * (isSel ? 22 : 13), 0, Math.PI * 2);
        ctx.strokeStyle = isSel
          ? `rgba(52, 211, 153, ${(1 - pulse) * 0.65})`
          : `rgba(56, 189, 248, ${(1 - pulse) * 0.3})`;
        ctx.lineWidth = isSel ? 1.8 : 1;
        ctx.stroke();

        // Core glow
        const glow = ctx.createRadialGradient(x, y, 1, x, y, radius * 2.2);
        glow.addColorStop(0, isSel ? 'rgba(52, 211, 153, 0.95)' : 'rgba(56, 189, 248, 0.85)');
        glow.addColorStop(0.5, isSel ? 'rgba(16, 185, 129, 0.35)' : 'rgba(14, 165, 233, 0.2)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, radius * 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Crisp center dot
        ctx.beginPath();
        ctx.arc(x, y, isSel || isHov ? radius * 0.65 : radius * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? '#A7F3D0' : '#E0F2FE';
        ctx.fill();

        // Label for top 6 or hovered/selected
        if (isSel || isHov || r.trackCount >= maxCount * 0.12) {
          ctx.font = isSel ? '600 11px Inter, system-ui, sans-serif' : '500 10px Inter, system-ui, sans-serif';
          ctx.fillStyle = isSel ? '#6EE7B7' : 'rgba(226, 232, 240, 0.85)';
          ctx.textAlign = 'center';
          ctx.fillText(`${r.country} (${r.trackCount})`, x, y - radius - 5);
        }
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [mappedRegions, selected, hovered]);

  const handleCanvasPointer = (e: React.MouseEvent<HTMLCanvasElement>, isClick: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    let closest: (WorldRegionStat & { lon: number; lat: number; country: string }) | null = null;
    let bestDist = 26;
    for (const r of mappedRegions) {
      const [x, y] = project(r.lon, r.lat, rect.width, rect.height);
      const d = Math.hypot(mx - x, my - y);
      if (d < bestDist) {
        bestDist = d;
        closest = r;
      }
    }

    if (isClick && closest) {
      setSelected(closest);
      setSpawnedName(null);
    } else if (!isClick) {
      setHovered(closest);
    }
  };

  const handleSpawnCountryPlaylist = async (region: WorldRegionStat) => {
    setSpawning(true);
    setSpawnedName(null);
    try {
      const name = `${region.nationality} Soundscape`;
      await api.createPlaylist({
        name,
        description: `Auto-updating playlist of all ${region.nationality} artists from your Liked Songs.`,
        folder: 'World Atlas',
        rule: { category: 'nationality', value: region.nationality },
        filters: { dedupAlternateVersions: true, sortMode: 'best_fit' },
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
        Mapping artist origins across the globe...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Neon Atlas Canvas */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#070A10] lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-2.5 text-xs">
            <span className="flex items-center gap-2 font-semibold text-white">
              <Globe className="h-4 w-4 text-emerald-400" />
              Global Sound Atlas
            </span>
            <span className="text-slate-400">
              <strong className="text-emerald-300">{mappedRegions.length}</strong> countries •{' '}
              <strong className="text-white">{totalWithOrigin.toLocaleString()}</strong> geolocated
              tracks
            </span>
          </div>

          <canvas
            ref={canvasRef}
            onMouseMove={(e) => handleCanvasPointer(e, false)}
            onClick={(e) => handleCanvasPointer(e, true)}
            className="h-[430px] w-full cursor-pointer block"
          />

          <div className="border-t border-slate-800/80 bg-[#0B0E14]/90 px-4 py-2 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Click any glowing hotspot to inspect artists &amp; spawn a live country playlist.</span>
            {hovered && (
              <span className="font-semibold text-sky-300">
                {NATIONALITY_COORDS[hovered.nationality]?.country || hovered.nationality} •{' '}
                {hovered.trackCount} tracks ({hovered.pct}%)
              </span>
            )}
          </div>
        </div>

        {/* Selected Region Inspector */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#131822] p-5 space-y-4">
          {selected ? (
            <>
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                      Selected Origin
                    </div>
                    <h3 className="text-xl font-bold text-white">
                      {NATIONALITY_COORDS[selected.nationality]?.country || selected.nationality}
                    </h3>
                    <p className="text-xs text-slate-400">
                      {selected.trackCount} tracks ({selected.pct}% of library) •{' '}
                      {selected.artistCount} artists
                    </p>
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Top Artists
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.topArtists.map((a) => (
                      <span
                        key={a.name}
                        className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2.5 py-1 text-xs text-slate-200"
                      >
                        {a.name}{' '}
                        <span className="text-emerald-400 font-mono text-[10px]">({a.count})</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Sample Liked Tracks
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {selected.sampleTracks.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center gap-2.5 rounded-lg border border-slate-800/70 bg-[#0B0E14] p-1.5"
                      >
                        {t.albumImageUrl ? (
                          <img
                            src={t.albumImageUrl}
                            alt={t.name}
                            className="h-8 w-8 rounded object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 items-center justify-center rounded bg-slate-800 text-slate-500">
                            <Music className="h-3.5 w-3.5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-medium text-white">{t.name}</div>
                          <div className="truncate text-[10px] text-slate-400">
                            {t.artist}
                            {t.year ? ` • ${t.year}` : ''}
                          </div>
                        </div>
                      </div>
                    ))}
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
                  disabled={spawning}
                  onClick={() => void handleSpawnCountryPlaylist(selected)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  {spawning
                    ? 'Creating Playlist...'
                    : `Spawn Live ${selected.nationality} Playlist`}
                </button>
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400 space-y-2">
              <Sparkles className="h-8 w-8 text-slate-600" />
              <p>Run Enrichment or AI Deep Tagging in Settings to populate artist nationalities.</p>
            </div>
          )}
        </div>
      </div>

      {/* Quick Country Leaderboard Pills */}
      {mappedRegions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-800 bg-[#131822] p-3">
          {mappedRegions.slice(0, 20).map((r) => (
            <button
              key={r.nationality}
              type="button"
              onClick={() => {
                setSelected(r);
                setSpawnedName(null);
              }}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                selected?.nationality === r.nationality
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'border border-slate-800 bg-[#0B0E14] text-slate-300 hover:border-slate-700'
              }`}
            >
              {r.country} <span className="opacity-70">({r.trackCount})</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
