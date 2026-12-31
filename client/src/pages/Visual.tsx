import { useState } from 'react';
import { Brain as BrainIcon, Compass, Disc3, Globe, Sparkles } from 'lucide-react';
import { Brain } from './Brain';
import { MoodRadar2D } from '../components/MoodRadar2D';
import { VinylCrateWall } from '../components/VinylCrateWall';
import { WorldSoundMap } from '../components/WorldSoundMap';

type VisualTab = 'brain' | 'mood_radar' | 'world' | 'vinyl';

export function Visual() {
  const [tab, setTab] = useState<VisualTab>('brain');

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-white">
            <Sparkles className="h-6 w-6 text-emerald-400" />
            Visual Studio
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Explore your library as a neural constellation, Russell&apos;s 2D Mood Radar, a neon
            world sound atlas, or a color-sorted vinyl crate.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-800 bg-[#131822] p-1.5 self-start sm:self-auto">
          {(
            [
              { id: 'brain', label: 'Sonic Brain', icon: BrainIcon },
              { id: 'mood_radar', label: '2D Mood Radar', icon: Compass },
              { id: 'world', label: 'World Sound Map', icon: Globe },
              { id: 'vinyl', label: 'Vinyl Crate & Wall', icon: Disc3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                  tab === item.id
                    ? 'bg-emerald-500 text-slate-950 font-semibold shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'brain' && <Brain />}
      {tab === 'mood_radar' && <MoodRadar2D />}
      {tab === 'world' && <WorldSoundMap />}
      {tab === 'vinyl' && <VinylCrateWall />}
    </div>
  );
}
