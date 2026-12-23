import type { TrackRecord } from '../db.js';
import { CORE_GENRES, CORE_MOODS, COUNTRY_TO_NATIONALITY } from '../enrichment/taxonomy.js';
import {
  evaluatePlaylistRule,
  getSeasonForMonth,
  type PlaylistCategory,
  type PlaylistRule,
} from './engine.js';
import type { PlaylistCurationFilters } from './filters.js';

export interface PlaylistPreset {
  key: string;
  name: string;
  description: string;
  category: PlaylistCategory;
  rule: PlaylistRule;
  filters?: PlaylistCurationFilters;
  cadence: 'live' | 'daily' | 'weekly' | 'dayparting';
  matchCount: number;
}

const DECADES = ['2020s', '2010s', '2000s', '1990s', '1980s', '1970s', '1960s', '1950s', '1940s'];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function buildPresetCatalog(allTracks: TrackRecord[], now = new Date()): PlaylistPreset[] {
  const presets: PlaylistPreset[] = [];
  const add = (
    key: string,
    name: string,
    description: string,
    rule: PlaylistRule,
    cadence: 'live' | 'daily' | 'weekly' | 'dayparting' = 'live',
    filters?: PlaylistCurationFilters
  ) => {
    const matchCount = evaluatePlaylistRule(rule, allTracks, now).length;
    presets.push({
      key,
      name,
      description,
      category: rule.category,
      rule,
      filters,
      cadence,
      matchCount,
    });
  };

  // Moods
  for (const mood of CORE_MOODS) {
    add(`mood:${mood}`, `${mood} Likes`, `Liked songs tagged as ${mood}`, {
      category: 'mood',
      value: mood,
    });
  }

  // Genres
  for (const genre of CORE_GENRES) {
    add(`genre:${genre}`, `${genre} Likes`, `Liked songs in ${genre}`, {
      category: 'genre',
      value: genre,
    });
  }

  // Decades
  for (const dec of DECADES) {
    add(`decade:${dec}`, `${dec} Likes`, `Liked songs released in the ${dec}`, {
      category: 'decade',
      value: dec,
    });
  }

  // Nationalities (deduplicated demonyms)
  const nationalities = Array.from(new Set(Object.values(COUNTRY_TO_NATIONALITY))).sort();
  for (const nat of nationalities) {
    add(`nationality:${nat}`, `${nat} Artists`, `Liked songs by ${nat} artists`, {
      category: 'nationality',
      value: nat,
    });
  }

  // Liked At
  const curYear = now.getUTCFullYear();
  const curMonth = now.getUTCMonth() + 1;
  const curMonthName = MONTH_NAMES[curMonth - 1];
  add(
    'liked_at:rolling_month',
    'Liked This Month (Rolling)',
    'Always shows songs you liked in the current calendar month',
    { category: 'liked_at', granularity: 'rolling_month' }
  );
  add(
    `liked_at:month:${curYear}-${curMonth}`,
    `Liked in ${curMonthName} ${curYear}`,
    `Songs liked during ${curMonthName} ${curYear}`,
    { category: 'liked_at', granularity: 'month', year: curYear, month: curMonth }
  );
  const northSeason = getSeasonForMonth(curMonth, 'north');
  const southSeason = getSeasonForMonth(curMonth, 'south');
  add(
    `liked_at:season_north:${curYear}-${northSeason}`,
    `${northSeason} ${curYear} (North)`,
    `Songs liked during Northern Hemisphere ${northSeason} ${curYear}`,
    { category: 'liked_at', granularity: 'season_north', year: curYear, season: northSeason }
  );
  add(
    `liked_at:season_south:${curYear}-${southSeason}`,
    `${southSeason} ${curYear} (South)`,
    `Songs liked during Southern Hemisphere ${southSeason} ${curYear}`,
    { category: 'liked_at', granularity: 'season_south', year: curYear, season: southSeason }
  );
  add(
    `liked_at:year:${curYear}`,
    `Liked in ${curYear}`,
    `Every song you liked in ${curYear}`,
    { category: 'liked_at', granularity: 'year', year: curYear }
  );

  // Latest N sliding windows
  for (const n of [50, 100, 200, 500]) {
    add(
      `latest:${n}`,
      `Latest ${n} Liked Songs`,
      `Sliding window of your ${n} most recently liked tracks`,
      { category: 'latest', count: n }
    );
  }

  // Randomized
  add(
    'randomized:50:daily',
    '50 Random Likes (Daily)',
    'Fresh shuffle of 50 liked songs refreshed every day',
    { category: 'randomized', count: 50, cadence: 'daily' },
    'daily'
  );
  add(
    'randomized:200:weekly',
    '200 Random Likes (Weekly)',
    'Fresh shuffle of 200 liked songs refreshed every week',
    { category: 'randomized', count: 200, cadence: 'weekly' },
    'weekly'
  );

  // Everything & Partitions
  add(
    'everything:all',
    'All Liked Songs (Everything)',
    'Shareable mirror of your entire Liked Songs library with 10k auto-overflow',
    { category: 'everything' }
  );
  for (const size of [50, 100, 200]) {
    add(
      `partition:${size}:1`,
      `Liked Partition #1 (${size} songs)`,
      `First chronological block of ${size} liked songs`,
      { category: 'partition', size, partitionIndex: 1 }
    );
  }

  // Living Playlists & Anti-Fatigue Flow (v1.2.0)
  add(
    'living:dayparting',
    'Spotilike Now (4x/Day Daylist)',
    'Auto-shifts 4x daily (Morning, Midday Focus, Gym/Commute, Late Night) from your Liked Songs',
    { category: 'dayparting', count: 40 },
    'dayparting',
    { dedupAlternateVersions: true, sortMode: 'smart_shuffle' }
  );
  add(
    'living:exile_return',
    'Exile & Return (Forgotten Gems)',
    'Songs liked > 6 months ago with 0 plays in 90 days — rotates out once you listen',
    { category: 'exile_return', likedMinDaysAgo: 180, unplayedDays: 90, count: 40 },
    'daily',
    { dedupAlternateVersions: true, sortMode: 'smart_shuffle' }
  );
  add(
    'living:unplayed_vault',
    'The Unplayed Vault',
    'Weekly rotating 30 tracks you hearted > 30 days ago and have 0 recorded plays on',
    { category: 'unplayed_vault', likedMinDaysAgo: 30, count: 30 },
    'weekly',
    { dedupAlternateVersions: true, sortMode: 'smart_shuffle' }
  );
  add(
    'living:smart_shuffle_daily',
    'Anti-Fatigue True Shuffle (50 Daily)',
    'Weighted against recently played songs + interleaved artists — press Play with Shuffle OFF',
    { category: 'randomized', count: 50, cadence: 'daily' },
    'daily',
    { dedupAlternateVersions: true, sortMode: 'smart_shuffle' }
  );
  add(
    'living:energy_ramp',
    'Gym Warm-Up → Peak (Energy Ramp)',
    '40 liked songs sequenced smoothly from warm-up groove to peak intensity',
    { category: 'randomized', count: 40, cadence: 'daily' },
    'daily',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_ramp' }
  );
  add(
    'living:energy_bell',
    'Commute Arc (Warm-Up → Peak → Cool-Down)',
    '40 liked songs sequenced along a smooth bell-curve energy arc',
    { category: 'randomized', count: 40, cadence: 'daily' },
    'daily',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_bell' }
  );

  return presets;
}
