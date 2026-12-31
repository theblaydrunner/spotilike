import { useState } from 'react';
import { Info } from 'lucide-react';

const LEGEND_ITEMS = [
  {
    label: 'Core Genre',
    example: 'Rock',
    cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  },
  {
    label: 'Subgenre',
    example: 'Heartland Rock',
    cls: 'border-teal-500/30 bg-teal-500/10 text-teal-300',
  },
  {
    label: 'Mood',
    example: 'Moody',
    cls: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  },
  {
    label: 'Bespoke Vibe',
    example: 'Late Night Drive',
    cls: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
  },
  {
    label: 'Sonic DNA',
    example: '124 BPM · 8A',
    cls: 'border-purple-500/30 bg-purple-500/10 text-purple-300 font-mono',
  },
  {
    label: 'Era / Origin',
    example: '1980s · British',
    cls: 'border-slate-700 bg-slate-800/80 text-slate-300',
  },
];

export function TagLegend() {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#131822] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-slate-700 hover:text-white cursor-pointer"
      >
        <Info className="h-3.5 w-3.5 text-emerald-400" />
        Tag Legend
      </button>

      {open && (
        <div className="absolute right-0 top-9 z-40 w-72 rounded-2xl border border-slate-700/80 bg-[#131822] p-3.5 shadow-2xl space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Color-Coded Tag Key</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-slate-500 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="space-y-1.5">
            {LEGEND_ITEMS.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-300">{item.label}</span>
                <span className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${item.cls}`}>
                  {item.example}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
