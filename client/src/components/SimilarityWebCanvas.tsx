import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Pause, Play, ZoomIn, ZoomOut } from 'lucide-react';
import type { ExploreWebEdge, ExploreWebNode } from '../lib/api';

interface SimilarityWebCanvasProps {
  nodes: ExploreWebNode[];
  edges: ExploreWebEdge[];
  selectedNodeId: string | null;
  onSelectNode: (node: ExploreWebNode) => void;
  onDiveNode: (node: ExploreWebNode) => void;
  height?: number;
}

interface PlacedNode extends ExploreWebNode {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  r: number;
  phase: number;
}

const EDGE_COLOR: Record<ExploreWebEdge['kind'], string> = {
  similar_artist: '#34d399', // emerald
  same_artist_album: '#fbbf24', // amber
  cross_artist_album: '#a78bfa', // violet
  artist_album: '#38bdf8', // sky
  similar_track: '#60a5fa', // blue
};

const NODE_RING: Record<ExploreWebNode['kind'], string> = {
  artist: '#34d399',
  album: '#a78bfa',
  track: '#38bdf8',
  mood: '#f59e0b',
};

export function SimilarityWebCanvas({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
  onDiveNode,
  height = 540,
}: SimilarityWebCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<{ node: PlacedNode; sx: number; sy: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [expanded, setExpanded] = useState(false);

  const placedRef = useRef<PlacedNode[]>([]);
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Compute radial concentric layout whenever nodes change
  useEffect(() => {
    panRef.current = { x: 0, y: 0 };
    const placed: PlacedNode[] = [];
    const center = nodes.find((n) => n.isCenter) || nodes[0];
    const artists = nodes.filter((n) => !n.isCenter && n.kind === 'artist');
    const albums = nodes.filter((n) => !n.isCenter && n.kind === 'album');
    const tracks = nodes.filter((n) => !n.isCenter && n.kind === 'track');

    if (center) {
      placed.push({ ...center, x: 0, y: 0, baseX: 0, baseY: 0, r: 34, phase: 0 });
    }

    // Ring 1: Similar Artists (radius ~145)
    artists.forEach((n, i) => {
      const ang = (i / Math.max(1, artists.length)) * Math.PI * 2 - Math.PI / 2;
      const dist = 148 + (i % 2) * 18;
      const x = Math.cos(ang) * dist;
      const y = Math.sin(ang) * dist;
      placed.push({ ...n, x, y, baseX: x, baseY: y, r: 24, phase: i * 0.9 });
    });

    // Ring 2: Same-Artist & Cross-Artist Albums (radius ~255)
    albums.forEach((n, i) => {
      const ang = ((i + 0.5) / Math.max(1, albums.length)) * Math.PI * 2 - Math.PI / 2;
      const dist = n.relationKind === 'same_artist' ? 215 : 265 + (i % 2) * 20;
      const x = Math.cos(ang) * dist;
      const y = Math.sin(ang) * dist;
      placed.push({ ...n, x, y, baseX: x, baseY: y, r: 22, phase: i * 1.1 + 2 });
    });

    // Ring 3: Similar Tracks (outer satellites, radius ~310)
    tracks.forEach((n, i) => {
      const ang = ((i + 0.25) / Math.max(1, tracks.length)) * Math.PI * 2;
      const dist = 315;
      const x = Math.cos(ang) * dist;
      const y = Math.sin(ang) * dist;
      placed.push({ ...n, x, y, baseX: x, baseY: y, r: 17, phase: i * 1.4 + 4 });
    });

    placedRef.current = placed;

    // Preload node images
    for (const n of nodes) {
      if (n.imageUrl && !imagesRef.current.has(n.imageUrl)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = n.imageUrl;
        imagesRef.current.set(n.imageUrl, img);
      }
    }
  }, [nodes]);

  // Animated render loop with electric plasma arcs & travelling pulses
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(320, rect.width);
      const H = Math.max(320, rect.height);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      if (!paused) t += 0.018;

      // Subtle cosmic radial background
      const bg = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, Math.max(W, H) * 0.65);
      bg.addColorStop(0, '#111a28');
      bg.addColorStop(0.55, '#0b0f18');
      bg.addColorStop(1, '#070a10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const cx = W / 2 + panRef.current.x;
      const cy = H / 2 + panRef.current.y;

      // Gentle ambient float on non-center nodes
      const placed = placedRef.current;
      const byId = new Map<string, PlacedNode>();
      for (const p of placed) {
        if (!p.isCenter) {
          p.x = p.baseX + Math.cos(t * 0.8 + p.phase) * 4.5;
          p.y = p.baseY + Math.sin(t * 0.7 + p.phase) * 4.5;
        }
        byId.set(p.id, p);
      }

      // Concentric radar rings + expanding electric pulse wave
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(zoom, zoom);

      for (const r of [148, 250, 325]) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Expanding pulse ring from center
      const waveR = ((t * 52) % 340);
      const waveAlpha = Math.max(0, 0.22 * (1 - waveR / 340));
      ctx.beginPath();
      ctx.arc(0, 0, waveR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(52, 211, 153, ${waveAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const focusId = hovered?.node.id || selectedNodeId;

      // Draw Electric Web Edges + travelling energy sparks
      for (let ei = 0; ei < edges.length; ei++) {
        const edge = edges[ei];
        const a = byId.get(edge.source);
        const b = byId.get(edge.target);
        if (!a || !b) continue;

        const isHighlighted = !focusId || edge.source === focusId || edge.target === focusId;
        const col = EDGE_COLOR[edge.kind] || '#34d399';
        const alpha = isHighlighted ? 0.52 : 0.1;

        // Slight electric curve with subtle jagged midpoint shimmer
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const jitter = Math.sin(t * 2.5 + ei * 1.7) * (isHighlighted ? 9 : 3);
        const qx = mx + nx * jitter;
        const qy = my + ny * jitter;

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(qx, qy, b.x, b.y);
        ctx.strokeStyle = col;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = isHighlighted ? 1.8 : 0.9;
        ctx.stroke();

        // Travelling electric spark orb along highlighted edges
        if (isHighlighted) {
          const prog = (t * 0.45 + ei * 0.19) % 1;
          const inv = 1 - prog;
          const px = inv * inv * a.x + 2 * inv * prog * qx + prog * prog * b.x;
          const py = inv * inv * a.y + 2 * inv * prog * qy + prog * prog * b.y;
          ctx.beginPath();
          ctx.arc(px, py, 2.4, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.95;
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Draw Nodes (with circular artwork + glowing neon ring + crisp label)
      for (const p of placed) {
        const isSel = p.id === selectedNodeId;
        const isHov = hovered?.node.id === p.id;
        const ring =
          p.kind === 'album' && p.relationKind === 'same_artist'
            ? '#fbbf24'
            : NODE_RING[p.kind] || '#34d399';

        // Outer neon halo
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + (isSel || isHov ? 6 : 3), 0, Math.PI * 2);
        ctx.fillStyle = ring;
        ctx.globalAlpha = isSel || isHov ? 0.35 : p.isCenter ? 0.25 : 0.12;
        ctx.fill();
        ctx.restore();

        // Node circle fill + artwork clip
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = '#131822';
        ctx.fill();
        ctx.clip();

        const img = p.imageUrl ? imagesRef.current.get(p.imageUrl) : null;
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
        } else {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
          ctx.fillStyle = ring;
          ctx.font = `700 ${Math.round(p.r * 0.65)}px Inter, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(p.label.slice(0, 2).toUpperCase(), p.x, p.y);
        }
        ctx.restore();

        // Crisp border ring
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.strokeStyle = isSel || isHov ? '#ffffff' : ring;
        ctx.lineWidth = p.isCenter || isSel || isHov ? 2.5 : 1.7;
        ctx.stroke();

        // Label below node
        const shortLabel = p.label.length > 20 ? `${p.label.slice(0, 19)}…` : p.label;
        ctx.font = `${p.isCenter || isSel ? '600 12px' : '500 10.5px'} Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = isSel || isHov || p.isCenter ? '#ffffff' : '#cbd5e1';
        ctx.fillText(shortLabel, p.x, p.y + p.r + 5);

        if (!p.isCenter && p.kind === 'album') {
          const shortSub = p.sublabel.length > 18 ? `${p.sublabel.slice(0, 17)}…` : p.sublabel;
          ctx.font = '400 9px Inter, system-ui, sans-serif';
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(shortSub, p.x, p.y + p.r + 18);
        }
      }

      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [edges, hovered, paused, selectedNodeId, zoom]);

  const hitTest = (clientX: number, clientY: number): PlacedNode | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const wx = (clientX - rect.left - rect.width / 2 - panRef.current.x) / zoom;
    const wy = (clientY - rect.top - rect.height / 2 - panRef.current.y) / zoom;
    for (let i = placedRef.current.length - 1; i >= 0; i--) {
      const p = placedRef.current[i];
      if (Math.hypot(wx - p.x, wy - p.y) <= p.r + 6) return p;
    }
    return null;
  };

  return (
    <div
      ref={containerRef}
      className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#070a10]"
      style={{ height: expanded ? 680 : height }}
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        onMouseDown={(e) => {
          const hit = hitTest(e.clientX, e.clientY);
          if (hit) {
            onSelectNode(hit);
            return;
          }
          dragRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            origX: panRef.current.x,
            origY: panRef.current.y,
          };
        }}
        onMouseMove={(e) => {
          if (dragRef.current.active) {
            panRef.current = {
              x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
              y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
            };
            return;
          }
          const hit = hitTest(e.clientX, e.clientY);
          if (hit && canvasRef.current) {
            const rect = canvasRef.current.getBoundingClientRect();
            setHovered({ node: hit, sx: e.clientX - rect.left, sy: e.clientY - rect.top });
            canvasRef.current.style.cursor = 'pointer';
          } else {
            setHovered(null);
            if (canvasRef.current) canvasRef.current.style.cursor = 'grab';
          }
        }}
        onMouseUp={() => {
          dragRef.current.active = false;
        }}
        onMouseLeave={() => {
          dragRef.current.active = false;
          setHovered(null);
        }}
        onDoubleClick={(e) => {
          const hit = hitTest(e.clientX, e.clientY);
          if (hit && !hit.isCenter) {
            onDiveNode(hit);
          }
        }}
      />

      {/* Top-Left Legend */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-800/90 bg-[#0B0E14]/85 px-3 py-1.5 text-[10px] text-slate-300 backdrop-blur">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-400" /> Similar Artist
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-400" /> Same-Artist Album
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-violet-400" /> Cross-Artist Album
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-sky-400" /> Track
        </span>
      </div>

      {/* Top-Right Controls */}
      <div className="absolute right-3 top-3 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}
          title="Zoom In"
          className="rounded-lg border border-slate-800 bg-[#0B0E14]/85 p-1.5 text-slate-300 hover:text-white cursor-pointer"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.15).toFixed(2)))}
          title="Zoom Out"
          className="rounded-lg border border-slate-800 bg-[#0B0E14]/85 p-1.5 text-slate-300 hover:text-white cursor-pointer"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          title={paused ? 'Resume Pulse' : 'Pause Pulse'}
          className="rounded-lg border border-slate-800 bg-[#0B0E14]/85 p-1.5 text-slate-300 hover:text-white cursor-pointer"
        >
          {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          title={expanded ? 'Compact Height' : 'Expand Height'}
          className="rounded-lg border border-slate-800 bg-[#0B0E14]/85 p-1.5 text-slate-300 hover:text-white cursor-pointer"
        >
          {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Bottom Tip */}
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-slate-800/80 bg-[#0B0E14]/80 px-2.5 py-1 text-[10px] text-slate-400 backdrop-blur">
        Click any node to inspect • <strong className="text-slate-200">Double-click</strong> any
        artist, album, or song to chain the web
      </div>

      {/* Floating Hover Tooltip */}
      {hovered && (
        <div
          className="pointer-events-none absolute z-20 max-w-xs rounded-xl border border-slate-700/90 bg-[#0F141E]/95 p-3 shadow-2xl backdrop-blur"
          style={{
            left: Math.min(hovered.sx + 14, (containerRef.current?.clientWidth || 500) - 260),
            top: Math.max(12, hovered.sy - 20),
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white">{hovered.node.label}</span>
            <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
              {hovered.node.similarity}%
            </span>
          </div>
          <div className="text-[11px] text-slate-400">{hovered.node.sublabel}</div>
          <p className="mt-1.5 text-[11px] leading-snug text-slate-200">
            {hovered.node.justification}
          </p>
        </div>
      )}
    </div>
  );
}
