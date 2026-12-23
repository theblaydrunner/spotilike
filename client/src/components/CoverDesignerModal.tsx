import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { api, type CoverPalette, type PlaylistCoverData } from '../lib/api';

type CoverTemplate = 'collage' | 'minimal' | 'vinyl';

interface CoverDesignerModalProps {
  playlistId: string;
  onClose: () => void;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

export function CoverDesignerModal({ playlistId, onClose }: CoverDesignerModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [data, setData] = useState<PlaylistCoverData | null>(null);
  const [loading, setLoading] = useState(true);
  const [template, setTemplate] = useState<CoverTemplate>('collage');
  const [palette, setPalette] = useState<CoverPalette | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .getPlaylistCoverData(playlistId)
      .then((res) => {
        setData(res.cover);
        setPalette(res.cover.defaultPalette);
        setTitle(res.cover.name);
        setSubtitle(res.cover.subtitle);
        if (res.cover.collageImages.length === 0) {
          setTemplate('minimal');
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load cover data'))
      .finally(() => setLoading(false));
  }, [playlistId]);

  useEffect(() => {
    if (!data || !palette || !canvasRef.current) return;
    let cancelled = false;

    const render = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const W = 600;
      const H = 600;
      canvas.width = W;
      canvas.height = H;

      // Base dark gradient
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, palette.bgStart);
      bgGrad.addColorStop(1, palette.bgEnd);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Ambient accent glow
      const glow = ctx.createRadialGradient(W * 0.8, H * 0.18, 20, W * 0.8, H * 0.18, 380);
      glow.addColorStop(0, `${palette.accent}55`);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      if (template === 'collage' && data.collageImages.length > 0) {
        const imgs = await Promise.all(
          data.collageImages.slice(0, 4).map((src) => loadImage(src).catch(() => null))
        );
        if (cancelled) return;
        const valid = imgs.filter((i): i is HTMLImageElement => Boolean(i));
        if (valid.length > 0) {
          const pad = 28;
          const gap = 14;
          const tile = (W - pad * 2 - gap) / 2;
          for (let idx = 0; idx < 4; idx++) {
            const img = valid[idx % valid.length];
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const x = pad + col * (tile + gap);
            const y = pad + row * (tile + gap);
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(x, y, tile, tile, 18);
            ctx.clip();
            ctx.drawImage(img, x, y, tile, tile);
            ctx.restore();
          }

          // Dark scrim for typography legibility
          const scrim = ctx.createLinearGradient(0, H * 0.35, 0, H);
          scrim.addColorStop(0, 'rgba(9, 13, 20, 0.08)');
          scrim.addColorStop(0.55, 'rgba(9, 13, 20, 0.72)');
          scrim.addColorStop(1, 'rgba(9, 13, 20, 0.96)');
          ctx.fillStyle = scrim;
          ctx.fillRect(0, 0, W, H);
        }
      } else if (template === 'vinyl') {
        // Concentric vinyl grooves
        ctx.save();
        ctx.translate(W * 0.72, H * 0.32);
        for (let r = 70; r <= 230; r += 16) {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.strokeStyle = `${palette.accent}28`;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, 56, 0, Math.PI * 2);
        ctx.fillStyle = palette.accent;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fillStyle = palette.bgEnd;
        ctx.fill();
        ctx.restore();
      } else {
        // Minimal geometric accent bars
        ctx.fillStyle = `${palette.accent}22`;
        for (let i = 0; i < 6; i++) {
          const barH = 70 + ((i * 53) % 180);
          ctx.beginPath();
          ctx.roundRect(380 + i * 32, 60, 18, barH, 9);
          ctx.fill();
        }
      }

      // Top-left brand pill
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = `${palette.accent}88`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(40, 40, 166, 38, 19);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(62, 59, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 15px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText('SPOTILIKE', 80, 65);
      ctx.restore();

      // Accent rule line
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.roundRect(40, H - 188, 64, 6, 3);
      ctx.fill();

      // Title
      ctx.fillStyle = palette.text;
      ctx.font = '800 46px system-ui, -apple-system, Segoe UI, sans-serif';
      const lines = wrapTextLines(ctx, title || data.name, W - 80, 2);
      let yCursor = H - 128;
      for (const line of lines) {
        ctx.fillText(line, 40, yCursor);
        yCursor += 52;
      }

      // Subtitle
      ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
      ctx.font = '500 20px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.fillText((subtitle || '').slice(0, 52), 40, H - 36);
    };

    void render();
    return () => {
      cancelled = true;
    };
  }, [data, palette, template, title, subtitle]);

  const exportJpegUnderLimit = (): string => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error('Canvas not ready');
    for (const q of [0.9, 0.82, 0.72, 0.6]) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
      const bytes = Math.ceil((base64.length * 3) / 4);
      if (bytes <= 240 * 1024) {
        return dataUrl;
      }
    }
    return canvas.toDataURL('image/jpeg', 0.55);
  };

  const handleDownload = () => {
    try {
      const url = exportJpegUnderLimit();
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(title || 'spotilike-cover').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;
      a.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    }
  };

  const handleUpload = async () => {
    setError(null);
    setNotice(null);
    setUploading(true);
    try {
      const dataUrl = exportJpegUnderLimit();
      const res = await api.uploadPlaylistCover(playlistId, dataUrl);
      setNotice(
        `Uploaded custom cover to ${res.uploadedCount} Spotify playlist${res.uploadedCount === 1 ? '' : 's'}! It may take a few seconds to refresh in the Spotify app.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload cover to Spotify');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-800 bg-[#131822] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">Designer Cover Art Studio</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-6 p-5 md:grid-cols-[280px_1fr]">
          <div className="flex flex-col items-center gap-3">
            <div className="relative aspect-square w-full max-w-[280px] overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-lg">
              {loading ? (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Loading album artwork...
                </div>
              ) : (
                <canvas ref={canvasRef} className="h-full w-full object-contain" />
              )}
            </div>
            <span className="text-[11px] text-slate-500">
              600×600 JPEG • auto-optimized under Spotify&apos;s 256 KB limit
            </span>
          </div>

          <div className="space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <div>{error}</div>
              </div>
            )}
            {notice && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <div>{notice}</div>
              </div>
            )}

            {data && !data.canUploadToSpotify && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                Direct Spotify cover upload requires the <code className="font-mono">ugc-image-upload</code> scope.
                You can download the JPEG now, or{' '}
                <Link to="/settings" className="font-semibold underline">
                  reconnect Spotify in Settings
                </Link>{' '}
                once to enable 1-click push.
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Layout Style</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'collage', label: '2×2 Collage' },
                    { id: 'minimal', label: 'Minimalist' },
                    { id: 'vinyl', label: 'Vinyl Glow' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplate(t.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                      template === t.id
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {data && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">Color Palette</label>
                <div className="flex flex-wrap gap-2">
                  {data.palettes.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPalette(p)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition cursor-pointer ${
                        palette?.id === p.id
                          ? 'border-white/50 bg-slate-800 text-white'
                          : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: p.accent }}
                      />
                      {p.label.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Cover Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Subtitle</label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleDownload}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download JPEG
              </button>
              <button
                type="button"
                onClick={handleUpload}
                disabled={loading || uploading || !data || data.spotifyPlaylistIds.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
              >
                {uploading ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                {uploading ? 'Uploading...' : 'Push Cover to Spotify'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
