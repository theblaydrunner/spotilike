import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Brain as BrainIcon,
  CheckCircle2,
  ExternalLink,
  Music,
  Plus,
  Radar as RadarIcon,
  RotateCcw,
  Search,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  api,
  type BrainEdge,
  type BrainFocus,
  type BrainNode,
  type SonicBrainGraph,
} from '../lib/api';

type VisualMode = 'neural' | 'radar';

interface SimNode extends BrainNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radarAngle: number;
  radarRing: number;
  pingAlpha: number;
}

interface PulseParticle {
  edgeIdx: number;
  t: number;
  speed: number;
  reverse: boolean;
}

export function Brain() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [graph, setGraph] = useState<SonicBrainGraph | null>(null);
  const [loading, setLoading] = useState(true);
  const [visualMode, setVisualMode] = useState<VisualMode>('neural');
  const [focus, setFocus] = useState<BrainFocus>('all');
  const [maxArtists, setMaxArtists] = useState<number>(80);
  const [search, setSearch] = useState('');
  const [selectedNode, setSelectedNode] = useState<BrainNode | null>(null);
  const [spawning, setSpawning] = useState(false);
  const [spawnNotice, setSpawnNotice] = useState<string | null>(null);

  // Mutable simulation refs for smooth 60 FPS animation without React re-renders
  const simNodesRef = useRef<SimNode[]>([]);
  const edgesRef = useRef<BrainEdge[]>([]);
  const nodeIndexRef = useRef<Map<string, number>>(new Map());
  const adjacencyRef = useRef<Map<string, Set<string>>>(new Map());
  const pulsesRef = useRef<PulseParticle[]>([]);
  const cameraRef = useRef({ x: 0, y: 0, zoom: 1 });
  const hoveredIdRef = useRef<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const visualModeRef = useRef<VisualMode>('neural');
  const searchRef = useRef<string>('');
  const dragStateRef = useRef<{
    type: 'none' | 'pan' | 'node';
    nodeIdx: number;
    startX: number;
    startY: number;
    camStartX: number;
    camStartY: number;
    moved: boolean;
  }>({
    type: 'none',
    nodeIdx: -1,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
    moved: false,
  });

  useEffect(() => {
    visualModeRef.current = visualMode;
  }, [visualMode]);

  useEffect(() => {
    selectedIdRef.current = selectedNode?.id || null;
  }, [selectedNode]);

  useEffect(() => {
    searchRef.current = search.trim().toLowerCase();
  }, [search]);

  useEffect(() => {
    setLoading(true);
    api
      .getBrainGraph({ maxArtists, focus })
      .then((res) => {
        setGraph(res.graph);
        // Initialize simulation coordinates
        const hubs = res.graph.nodes.filter((n) => n.kind !== 'artist');
        const artists = res.graph.nodes.filter((n) => n.kind === 'artist');

        const simNodes: SimNode[] = [];
        hubs.forEach((n, idx) => {
          const angle = (idx / Math.max(1, hubs.length)) * Math.PI * 2;
          const dist = 120 + (idx % 3) * 38;
          simNodes.push({
            ...n,
            x: Math.cos(angle) * dist,
            y: Math.sin(angle) * dist,
            vx: 0,
            vy: 0,
            radarAngle: angle,
            radarRing: 110 + (idx % 2) * 55,
            pingAlpha: 0,
          });
        });

        artists.forEach((n, idx) => {
          const angle = (idx / Math.max(1, artists.length)) * Math.PI * 2 + 0.25;
          const ringTier = idx < artists.length * 0.35 ? 215 : idx < artists.length * 0.7 ? 295 : 370;
          const dist = ringTier + ((idx * 17) % 36) - 18;
          simNodes.push({
            ...n,
            x: Math.cos(angle) * dist,
            y: Math.sin(angle) * dist,
            vx: 0,
            vy: 0,
            radarAngle: angle,
            radarRing: ringTier,
            pingAlpha: 0,
          });
        });

        const indexMap = new Map<string, number>();
        simNodes.forEach((n, i) => indexMap.set(n.id, i));

        const adj = new Map<string, Set<string>>();
        for (const e of res.graph.edges) {
          if (!adj.has(e.source)) adj.set(e.source, new Set());
          if (!adj.has(e.target)) adj.set(e.target, new Set());
          adj.get(e.source)!.add(e.target);
          adj.get(e.target)!.add(e.source);
        }

        // Seed animated synaptic pulses
        const pulses: PulseParticle[] = [];
        const pulseCount = Math.min(90, Math.max(24, Math.floor(res.graph.edges.length * 0.45)));
        for (let i = 0; i < pulseCount; i++) {
          pulses.push({
            edgeIdx: Math.floor(Math.random() * Math.max(1, res.graph.edges.length)),
            t: Math.random(),
            speed: 0.005 + Math.random() * 0.009,
            reverse: Math.random() > 0.5,
          });
        }

        simNodesRef.current = simNodes;
        edgesRef.current = res.graph.edges;
        nodeIndexRef.current = indexMap;
        adjacencyRef.current = adj;
        pulsesRef.current = pulses;
        cameraRef.current = { x: 0, y: 0, zoom: 0.92 };
        setSelectedNode((prev) =>
          prev && indexMap.has(prev.id) ? res.graph.nodes[indexMap.get(prev.id)!] : null
        );
      })
      .finally(() => setLoading(false));
  }, [maxArtists, focus]);

  // 60 FPS Canvas Simulation & Render Loop
  useEffect(() => {
    let rafId = 0;
    let radarSweepAngle = 0;
    let frame = 0;

    const tick = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = container.getBoundingClientRect();
        const width = Math.max(320, Math.floor(rect.width));
        const height = Math.max(420, Math.floor(rect.height));

        if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
          canvas.width = Math.floor(width * dpr);
          canvas.height = Math.floor(height * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          frame += 1;
          const nodes = simNodesRef.current;
          const edges = edgesRef.current;
          const indexMap = nodeIndexRef.current;
          const adj = adjacencyRef.current;
          const cam = cameraRef.current;
          const mode = visualModeRef.current;

          // --- 1. Physics Step ---
          if (mode === 'neural') {
            // Soft spring-repulsion layout
            const repulsion = 2600;
            for (let i = 0; i < nodes.length; i++) {
              const a = nodes[i];
              // Mild gravity to center
              a.vx += -a.x * 0.00055;
              a.vy += -a.y * 0.00055;

              for (let j = i + 1; j < nodes.length; j++) {
                const b = nodes[j];
                let dx = b.x - a.x;
                let dy = b.y - a.y;
                const distSq = dx * dx + dy * dy + 25;
                if (distSq > 220000) continue;
                const dist = Math.sqrt(distSq);
                const minGap = a.radius + b.radius + 26;
                const force =
                  dist < minGap
                    ? (repulsion * 1.9) / distSq
                    : repulsion / distSq;
                const fx = (dx / dist) * force;
                const fy = (dy / dist) * force;
                a.vx -= fx;
                a.vy -= fy;
                b.vx += fx;
                b.vy += fy;
              }
            }

            // Edge springs
            for (const e of edges) {
              const ia = indexMap.get(e.source);
              const ib = indexMap.get(e.target);
              if (ia === undefined || ib === undefined) continue;
              const a = nodes[ia];
              const b = nodes[ib];
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dist = Math.sqrt(dx * dx + dy * dy) || 1;
              const targetLen = e.kind === 'hub' ? 145 : 105;
              const k = e.kind === 'hub' ? 0.0065 : 0.0035;
              const force = (dist - targetLen) * k;
              const fx = (dx / dist) * force;
              const fy = (dy / dist) * force;
              a.vx += fx;
              a.vy += fy;
              b.vx -= fx;
              b.vy -= fy;
            }

            for (let i = 0; i < nodes.length; i++) {
              if (dragStateRef.current.type === 'node' && dragStateRef.current.nodeIdx === i) {
                nodes[i].vx = 0;
                nodes[i].vy = 0;
                continue;
              }
              nodes[i].vx *= 0.86;
              nodes[i].vy *= 0.86;
              nodes[i].x += Math.max(-14, Math.min(14, nodes[i].vx));
              nodes[i].y += Math.max(-14, Math.min(14, nodes[i].vy));
              nodes[i].pingAlpha *= 0.94;
            }
          } else {
            // Sonic Radar Sweep mode: smoothly glide nodes onto concentric radar rings
            radarSweepAngle = (radarSweepAngle + 0.018) % (Math.PI * 2);
            for (let i = 0; i < nodes.length; i++) {
              const n = nodes[i];
              const tx = Math.cos(n.radarAngle) * n.radarRing;
              const ty = Math.sin(n.radarAngle) * n.radarRing;
              if (!(dragStateRef.current.type === 'node' && dragStateRef.current.nodeIdx === i)) {
                n.x += (tx - n.x) * 0.09;
                n.y += (ty - n.y) * 0.09;
              }
              // Trigger radar ping when sweep passes node angle
              const normNodeAngle = ((Math.atan2(n.y, n.x) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
              const diff = Math.abs(radarSweepAngle - normNodeAngle);
              if (diff < 0.09 || Math.abs(diff - Math.PI * 2) < 0.09) {
                n.pingAlpha = 1;
              } else {
                n.pingAlpha *= 0.965;
              }
            }
          }

          // --- 2. Render Background ---
          ctx.fillStyle = '#070a10';
          ctx.fillRect(0, 0, width, height);

          // Subtle cosmic radial gradient
          const bgGlow = ctx.createRadialGradient(
            width / 2,
            height / 2,
            20,
            width / 2,
            height / 2,
            Math.max(width, height) * 0.65
          );
          bgGlow.addColorStop(0, mode === 'radar' ? 'rgba(16, 185, 129, 0.08)' : 'rgba(56, 189, 248, 0.06)');
          bgGlow.addColorStop(1, 'rgba(7, 10, 16, 0)');
          ctx.fillStyle = bgGlow;
          ctx.fillRect(0, 0, width, height);

          ctx.save();
          ctx.translate(width / 2 + cam.x, height / 2 + cam.y);
          ctx.scale(cam.zoom, cam.zoom);

          // Radar rings & rotating sweep wedge
          if (mode === 'radar') {
            for (const r of [110, 185, 265, 355, 420]) {
              ctx.beginPath();
              ctx.arc(0, 0, r, 0, Math.PI * 2);
              ctx.strokeStyle = 'rgba(16, 185, 129, 0.14)';
              ctx.lineWidth = 1;
              ctx.stroke();
            }
            // Crosshairs
            ctx.strokeStyle = 'rgba(16, 185, 129, 0.09)';
            ctx.beginPath();
            ctx.moveTo(-430, 0);
            ctx.lineTo(430, 0);
            ctx.moveTo(0, -430);
            ctx.lineTo(0, 430);
            ctx.stroke();

            // Sweep wedge trail
            const steps = 14;
            for (let s = 0; s < steps; s++) {
              const a0 = radarSweepAngle - (s + 1) * 0.04;
              const a1 = radarSweepAngle - s * 0.04;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.arc(0, 0, 425, a0, a1);
              ctx.closePath();
              ctx.fillStyle = `rgba(16, 185, 129, ${0.14 * (1 - s / steps)})`;
              ctx.fill();
            }
            // Leading laser line
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(radarSweepAngle) * 425, Math.sin(radarSweepAngle) * 425);
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          const focusId = hoveredIdRef.current || selectedIdRef.current;
          const focusNeighbors = focusId ? adj.get(focusId) || new Set<string>() : null;
          const q = searchRef.current;

          // --- 3. Render Edges ---
          for (const e of edges) {
            const ia = indexMap.get(e.source);
            const ib = indexMap.get(e.target);
            if (ia === undefined || ib === undefined) continue;
            const a = nodes[ia];
            const b = nodes[ib];

            const isHighlighted =
              Boolean(focusId) && (e.source === focusId || e.target === focusId);

            let alpha = e.kind === 'hub' ? 0.19 : 0.1;
            if (focusId) {
              alpha = isHighlighted ? 0.72 : 0.03;
            } else if (mode === 'radar') {
              alpha = 0.08 + Math.max(a.pingAlpha, b.pingAlpha) * 0.3;
            }

            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = isHighlighted
              ? a.kind !== 'artist'
                ? a.color
                : b.color
              : `rgba(148, 163, 184, ${alpha})`;
            ctx.lineWidth = isHighlighted ? 1.8 : 0.9;
            ctx.stroke();
          }

          // --- 4. Render Animated Synaptic Energy Pulses (Neural mode) ---
          if (mode === 'neural' && edges.length > 0) {
            for (const p of pulsesRef.current) {
              p.t += p.speed;
              if (p.t >= 1) {
                p.t = 0;
                p.edgeIdx = Math.floor(Math.random() * edges.length);
                p.reverse = Math.random() > 0.5;
              }
              const e = edges[p.edgeIdx];
              if (!e) continue;
              const ia = indexMap.get(e.source);
              const ib = indexMap.get(e.target);
              if (ia === undefined || ib === undefined) continue;
              const a = nodes[ia];
              const b = nodes[ib];
              const frac = p.reverse ? 1 - p.t : p.t;
              const px = a.x + (b.x - a.x) * frac;
              const py = a.y + (b.y - a.y) * frac;

              const isFocusEdge =
                !focusId || e.source === focusId || e.target === focusId;
              if (!isFocusEdge) continue;

              const color = a.kind !== 'artist' ? a.color : b.color;
              ctx.beginPath();
              ctx.arc(px, py, focusId ? 3.1 : 2.2, 0, Math.PI * 2);
              ctx.fillStyle = color;
              ctx.shadowColor = color;
              ctx.shadowBlur = 10;
              ctx.fill();
              ctx.shadowBlur = 0;
            }
          }

          // --- 5. Render Nodes ---
          for (const n of nodes) {
            const isSelf = n.id === focusId;
            const isNeighbor = Boolean(focusNeighbors && focusNeighbors.has(n.id));
            const matchesSearch = Boolean(
              q && (n.label.toLowerCase().includes(q) || n.tags.some((t) => t.toLowerCase().includes(q)))
            );

            let dimmed = false;
            if (focusId && !isSelf && !isNeighbor) dimmed = true;
            if (q && !matchesSearch) dimmed = true;

            const pulseBoost =
              mode === 'radar'
                ? n.pingAlpha * 0.85
                : isSelf || matchesSearch
                ? 0.65 + Math.sin(frame * 0.12) * 0.25
                : 0;

            const r = n.radius + (isSelf ? 3 : 0);

            // Outer halo glow
            if (!dimmed && (n.kind !== 'artist' || isSelf || matchesSearch || n.pingAlpha > 0.25)) {
              const haloR = r * (2.2 + pulseBoost);
              const grad = ctx.createRadialGradient(n.x, n.y, r * 0.4, n.x, n.y, haloR);
              grad.addColorStop(0, `${n.color}${Math.round((0.45 + pulseBoost * 0.35) * 255).toString(16).padStart(2, '0')}`);
              grad.addColorStop(1, 'transparent');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(n.x, n.y, haloR, 0, Math.PI * 2);
              ctx.fill();
            }

            // Core circle
            ctx.beginPath();
            ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
            ctx.fillStyle = dimmed ? 'rgba(30, 41, 59, 0.55)' : n.color;
            ctx.fill();

            ctx.lineWidth = isSelf || matchesSearch ? 2.5 : 1.2;
            ctx.strokeStyle = isSelf || matchesSearch ? '#ffffff' : 'rgba(15, 23, 42, 0.85)';
            ctx.stroke();

            // Label rendering (always show hubs, hovered/selected, search matches, or top artists)
            const showLabel =
              n.kind !== 'artist' ||
              isSelf ||
              isNeighbor ||
              matchesSearch ||
              (cam.zoom > 1.15 && n.radius >= 11) ||
              (mode === 'radar' && n.pingAlpha > 0.55);

            if (showLabel && !dimmed) {
              ctx.font =
                n.kind !== 'artist'
                  ? '700 12px system-ui, -apple-system, Segoe UI, sans-serif'
                  : '500 10.5px system-ui, -apple-system, Segoe UI, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillStyle = isSelf || matchesSearch ? '#ffffff' : 'rgba(226, 232, 240, 0.9)';
              ctx.fillText(n.label, n.x, n.y + r + 13);
            }
          }

          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Screen <-> World coordinate helpers
  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    return {
      x: (sx - rect.width / 2 - cam.x) / cam.zoom,
      y: (sy - rect.height / 2 - cam.y) / cam.zoom,
    };
  };

  const findNodeAt = (wx: number, wy: number): number => {
    const nodes = simNodesRef.current;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= (n.radius + 6) * (n.radius + 6)) {
        return i;
      }
    }
    return -1;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = screenToWorld(e.clientX, e.clientY);
    const idx = findNodeAt(x, y);
    if (idx >= 0) {
      dragStateRef.current = {
        type: 'node',
        nodeIdx: idx,
        startX: e.clientX,
        startY: e.clientY,
        camStartX: cameraRef.current.x,
        camStartY: cameraRef.current.y,
        moved: false,
      };
    } else {
      dragStateRef.current = {
        type: 'pan',
        nodeIdx: -1,
        startX: e.clientX,
        startY: e.clientY,
        camStartX: cameraRef.current.x,
        camStartY: cameraRef.current.y,
        moved: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (drag.type === 'pan') {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
      cameraRef.current.x = drag.camStartX + dx;
      cameraRef.current.y = drag.camStartY + dy;
      return;
    }
    if (drag.type === 'node' && drag.nodeIdx >= 0) {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
      const world = screenToWorld(e.clientX, e.clientY);
      const n = simNodesRef.current[drag.nodeIdx];
      if (n) {
        n.x = world.x;
        n.y = world.y;
      }
      return;
    }

    const { x, y } = screenToWorld(e.clientX, e.clientY);
    const idx = findNodeAt(x, y);
    hoveredIdRef.current = idx >= 0 ? simNodesRef.current[idx].id : null;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag.moved) {
      const { x, y } = screenToWorld(e.clientX, e.clientY);
      const idx = findNodeAt(x, y);
      if (idx >= 0) {
        setSelectedNode(simNodesRef.current[idx]);
        setSpawnNotice(null);
      } else {
        setSelectedNode(null);
      }
    }
    dragStateRef.current.type = 'none';
    dragStateRef.current.nodeIdx = -1;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    cameraRef.current.zoom = Math.min(2.6, Math.max(0.38, cameraRef.current.zoom * factor));
  };

  const connectedNodes = useMemo(() => {
    if (!selectedNode || !graph) return [];
    const neighbors = adjacencyRef.current.get(selectedNode.id);
    if (!neighbors) return [];
    return graph.nodes
      .filter((n) => neighbors.has(n.id))
      .sort((a, b) => b.trackCount - a.trackCount)
      .slice(0, 12);
  }, [selectedNode, graph]);

  const handleSpawnPlaylist = async () => {
    if (!selectedNode) return;
    setSpawning(true);
    setSpawnNotice(null);
    try {
      const res = await api.spawnBrainPlaylist(selectedNode.kind, selectedNode.label);
      setSpawnNotice(
        `Created live playlist "${res.playlist.name}" (${res.playlist.liveMatchCount} tracks) in folder "Sonic Brain"!`
      );
    } catch (err) {
      setSpawnNotice(err instanceof Error ? err.message : 'Failed to spawn playlist');
    } finally {
      setSpawning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
            <BrainIcon className="h-6 w-6 text-emerald-400" />
            Sonic Brain Visualizer
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Interactive 60 FPS constellation of your artists, genres, moods, and decades — click any
            node to explore or spawn a live playlist.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-[#131822] p-1">
          <button
            type="button"
            onClick={() => setVisualMode('neural')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              visualMode === 'neural'
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-slate-300'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            Electric Neural Brain
          </button>
          <button
            type="button"
            onClick={() => setVisualMode('radar')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              visualMode === 'radar'
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-slate-300'
            }`}
          >
            <RadarIcon className="h-3.5 w-3.5" />
            Sonic Radar Sweep
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-[#131822] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Spotlight artist, genre, mood..."
              className="w-56 rounded-xl border border-slate-800 bg-[#0B0E14] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-xl border border-slate-800 bg-[#0B0E14] p-0.5 text-[11px]">
            {(
              [
                { id: 'all', label: 'All Hubs' },
                { id: 'genre', label: 'Genres' },
                { id: 'mood', label: 'Moods' },
                { id: 'decade', label: 'Decades' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFocus(opt.id)}
                className={`rounded-lg px-2.5 py-1 font-medium transition cursor-pointer ${
                  focus === opt.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-400 pl-1">
            <span>Artists: {maxArtists}</span>
            <input
              type="range"
              min={30}
              max={150}
              step={10}
              value={maxArtists}
              onChange={(e) => setMaxArtists(Number(e.target.value))}
              className="w-24 accent-emerald-500"
            />
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              cameraRef.current.zoom = Math.min(2.6, cameraRef.current.zoom * 1.2);
            }}
            title="Zoom In"
            className="rounded-lg border border-slate-800 bg-[#0B0E14] p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              cameraRef.current.zoom = Math.max(0.38, cameraRef.current.zoom * 0.82);
            }}
            title="Zoom Out"
            className="rounded-lg border border-slate-800 bg-[#0B0E14] p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              cameraRef.current = { x: 0, y: 0, zoom: 0.92 };
            }}
            title="Reset View"
            className="rounded-lg border border-slate-800 bg-[#0B0E14] p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Canvas + Side Inspector */}
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div
          ref={containerRef}
          className="relative h-[600px] overflow-hidden rounded-2xl border border-slate-800 bg-[#070a10] shadow-2xl"
        >
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#070a10]/80 text-sm text-slate-400">
              Mapping neural constellation...
            </div>
          )}

          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              hoveredIdRef.current = null;
              dragStateRef.current.type = 'none';
            }}
            onWheel={handleWheel}
            className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
          />

          {/* Legend Overlay */}
          <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-800/80 bg-[#0B0E14]/85 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Genre
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-purple-500" />
              Mood
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Decade
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" />
              Artist
            </span>
            {graph && (
              <span className="text-slate-500">
                • {graph.stats.artistNodes + graph.stats.hubNodes} nodes • {graph.stats.edgeCount}{' '}
                synapses
              </span>
            )}
          </div>
        </div>

        {/* Node Inspector Sidebar */}
        <div className="flex flex-col rounded-2xl border border-slate-800 bg-[#131822] p-4 space-y-4">
          {selectedNode ? (
            <>
              <div className="flex items-start gap-3">
                {selectedNode.imageUrl ? (
                  <img
                    src={selectedNode.imageUrl}
                    alt={selectedNode.label}
                    className="h-12 w-12 shrink-0 rounded-xl object-cover border border-slate-700"
                  />
                ) : (
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-700"
                    style={{ backgroundColor: `${selectedNode.color}22`, color: selectedNode.color }}
                  >
                    <Sparkles className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <span
                    className="inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
                    style={{
                      backgroundColor: `${selectedNode.color}22`,
                      color: selectedNode.color,
                    }}
                  >
                    {selectedNode.kind}
                  </span>
                  <h2 className="mt-1 truncate text-base font-bold text-white">
                    {selectedNode.label}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {selectedNode.trackCount} liked tracks • {selectedNode.playCount} plays
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={spawning}
                onClick={handleSpawnPlaylist}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {spawning ? 'Spawning Playlist...' : 'Spawn Live Playlist from Cluster'}
              </button>

              {spawnNotice && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <div>{spawnNotice}</div>
                </div>
              )}

              {connectedNodes.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Connected Nodes ({connectedNodes.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {connectedNodes.map((cn) => (
                      <button
                        key={cn.id}
                        type="button"
                        onClick={() => {
                          setSelectedNode(cn);
                          setSpawnNotice(null);
                        }}
                        className="rounded-lg border border-slate-800 bg-[#0B0E14] px-2 py-1 text-[11px] text-slate-300 hover:border-slate-600 hover:text-white cursor-pointer"
                      >
                        {cn.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex-1 space-y-1.5 overflow-y-auto max-h-[260px] pr-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Top Tracks in Cluster
                </div>
                {selectedNode.sampleTracks.map((t) => (
                  <a
                    key={t.id}
                    href={t.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#0B0E14] px-2.5 py-2 hover:border-slate-700"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {t.albumImageUrl ? (
                        <img
                          src={t.albumImageUrl}
                          alt={t.albumName}
                          className="h-8 w-8 shrink-0 rounded object-cover"
                        />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-slate-800 text-slate-500">
                          <Music className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-white">{t.name}</div>
                        <div className="truncate text-[10px] text-slate-400">
                          {t.artist} • {t.playCount} plays
                        </div>
                      </div>
                    </div>
                    <ExternalLink className="h-3 w-3 shrink-0 text-slate-500" />
                  </a>
                ))}
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center space-y-3 py-12">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-[#0B0E14] text-emerald-400">
                <BrainIcon className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Explore Your Sonic Brain</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Hover any node to spotlight its neural web. Click any artist, genre, mood, or
                  decade to inspect tracks and spawn a live Spotify playlist in 1 click.
                </p>
              </div>
              <p className="text-[11px] text-slate-500">
                Tip: Drag nodes to tug the constellation, drag empty space to pan, and scroll to
                zoom.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
