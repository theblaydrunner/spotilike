import type { TrackRecord } from '../db.js';
import { CORE_GENRES, CORE_MOODS, COUNTRY_TO_NATIONALITY } from '../enrichment/taxonomy.js';
import {
  evaluatePlaylistRule,
  evaluatePlaylistWithCuration,
  getSeasonForMonth,
  type ComboRuleGroup,
  type PlaylistCategory,
  type PlaylistRule,
} from './engine.js';
import type { PlaylistCurationFilters } from './filters.js';

export type PresetSection =
  | 'yolo'
  | 'routines'
  | 'places'
  | 'scenarios'
  | 'vibes'
  | 'living'
  | 'mood'
  | 'genre'
  | 'decade'
  | 'nationality'
  | 'liked_at'
  | 'latest'
  | 'randomized'
  | 'misc';

export interface CuratedTuningOptions {
  maxTracks?: number | null;
  maxTracksPerArtist?: number | null;
  minPopularity?: number | null;
}

export interface PlaylistPreset {
  key: string;
  name: string;
  description: string;
  section: PresetSection;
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

function orGroups(
  items: Array<{ field: 'genre' | 'mood' | 'decade' | 'min_plays'; value: string }>
): PlaylistRule {
  const groups: ComboRuleGroup[] = items.map((i) => ({
    conditions: [{ field: i.field, value: i.value }],
  }));
  return { category: 'combination', groups };
}

const CURATED_SECTIONS = new Set<PresetSection>([
  'yolo',
  'routines',
  'places',
  'scenarios',
  'vibes',
]);

export function buildPresetCatalog(
  allTracks: TrackRecord[],
  now = new Date(),
  tuning?: CuratedTuningOptions
): PlaylistPreset[] {
  const presets: PlaylistPreset[] = [];
  const defaultCap = tuning?.maxTracks === undefined ? 60 : tuning.maxTracks;
  const defaultArtistCap =
    tuning?.maxTracksPerArtist === undefined ? 3 : tuning.maxTracksPerArtist;
  const defaultPopFloor =
    tuning?.minPopularity === undefined ? 20 : tuning.minPopularity;

  const add = (
    key: string,
    section: PresetSection,
    name: string,
    description: string,
    rule: PlaylistRule,
    cadence: 'live' | 'daily' | 'weekly' | 'dayparting' = 'live',
    filters?: PlaylistCurationFilters
  ) => {
    const isCurated = CURATED_SECTIONS.has(section);
    const mergedFilters: PlaylistCurationFilters | undefined = isCurated
      ? {
          dedupAlternateVersions: true,
          ...filters,
          maxTracks:
            filters?.maxTracks !== undefined ? filters.maxTracks : defaultCap,
          maxTracksPerArtist:
            filters?.maxTracksPerArtist !== undefined
              ? filters.maxTracksPerArtist
              : defaultArtistCap,
          minPopularity:
            filters?.minPopularity !== undefined
              ? filters.minPopularity
              : section === 'yolo' && key === 'yolo:underground'
              ? 0
              : defaultPopFloor,
        }
      : filters;

    const matchCount = mergedFilters
      ? evaluatePlaylistWithCuration(rule, allTracks, { filters: mergedFilters, now }).tracks.length
      : evaluatePlaylistRule(rule, allTracks, now).length;

    presets.push({
      key,
      section,
      name,
      description,
      category: rule.category,
      rule,
      filters: mergedFilters,
      cadence,
      matchCount,
    });
  };

  // =========================================================================
  // 0. YOLO & CONCEPTUAL (Wild, Hyper-Specific & Fun)
  // =========================================================================
  add(
    'yolo:money',
    'yolo',
    '$$$',
    'Songs about money, cash, gold, diamonds, riches, and getting paid',
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            {
              field: 'title_regex',
              value:
                '\\b(money|cash|dollar|dollars|rich|million|billion|gold|diamond|diamonds|bank|paid|wealth|gucci|luxury|bling|bread|bands|racks|fortune|coin|coins|price|expensive|ceo|boss)\\b|\\$',
            },
          ],
        },
      ],
    },
    'live',
    { sortMode: 'popularity_desc' }
  );
  add(
    'yolo:100mph',
    'yolo',
    '100 MPH',
    'Fast cars, highways, racing, midnight drives, and pure adrenaline titles',
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            {
              field: 'title_regex',
              value:
                '\\b(drive|driving|car|cars|fast|speed|highway|freeway|race|racing|ride|riding|turbo|nitro|wheels|road|drift|gas|engine|motor|ferrari|porsche|cadillac|mustang|lambo|benz)\\b',
            },
          ],
        },
      ],
    },
    'live',
    { sortMode: 'energy_ramp' }
  );
  add(
    'yolo:heartbreak_hotel',
    'yolo',
    'Heartbreak Hotel',
    'Breakups, tears, goodbyes, and emotional damage straight from the title',
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            {
              field: 'title_regex',
              value:
                '\\b(heartbreak|broken|cry|crying|tears|goodbye|alone|lonely|miss you|hurt|pain|sorry|leave|leaving|gone|ghost|ex|cryin|bleed|scar|scars)\\b',
            },
          ],
        },
      ],
    },
    'live',
    { sortMode: 'interleave_artists' }
  );
  add(
    'yolo:color_theory',
    'yolo',
    'Color Theory',
    'Every track in your library that names a color in the title',
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            {
              field: 'title_regex',
              value:
                '\\b(black|white|red|blue|gold|golden|silver|purple|green|pink|yellow|orange|violet|crimson|scarlet|indigo|neon|grey|gray|emerald|amber|cyan)\\b',
            },
          ],
        },
      ],
    },
    'live',
    { sortMode: 'interleave_artists' }
  );
  add(
    'yolo:after_midnight',
    'yolo',
    'After Midnight',
    'Songs mentioning midnight, the moon, stars, shadows, dreams, or 3AM',
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            {
              field: 'title_regex',
              value:
                '\\b(night|nights|midnight|moon|moonlight|star|stars|starlight|dark|darkness|shadow|shadows|dream|dreams|dreaming|sleep|insomnia|3am|2am|after hours|twilight|eclipse)\\b',
            },
          ],
        },
      ],
    },
    'live',
    { sortMode: 'energy_bell' }
  );
  add(
    'yolo:fire_and_fury',
    'yolo',
    'Fire & Fury',
    'Flames, storms, thunder, blood, war, and chaos in the title',
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            {
              field: 'title_regex',
              value:
                '\\b(fire|flame|flames|burn|burning|hell|devil|demon|war|blood|rage|fury|riot|storm|thunder|lightning|ashes|inferno|wrath|chaos|destroy|savage)\\b',
            },
          ],
        },
      ],
    },
    'live',
    { sortMode: 'energy_ramp' }
  );
  add(
    'yolo:world_tour',
    'yolo',
    'World Tour',
    'Songs naming cities, countries, states, and iconic destinations',
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            {
              field: 'title_regex',
              value:
                '\\b(tokyo|paris|london|new york|california|miami|vegas|hollywood|rome|berlin|seoul|sydney|melbourne|chicago|atlanta|brooklyn|texas|africa|america|mexico|ibiza|havana|venice|kyoto|amsterdam|heaven)\\b',
            },
          ],
        },
      ],
    },
    'live',
    { sortMode: 'interleave_artists' }
  );
  add(
    'yolo:numbers_game',
    'yolo',
    'Numbers Game',
    'Tracks featuring digits or number words in the title (1999, 24K, Seven, 99...)',
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            {
              field: 'title_regex',
              value:
                '(^|\\s)(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|hundred|thousand|million)(\\s|$)',
            },
          ],
        },
      ],
    },
    'live',
    { sortMode: 'interleave_artists' }
  );
  add(
    'yolo:one_word_wonders',
    'yolo',
    'One-Word Wonders',
    'Iconic, punchy tracks whose entire title is a single word',
    {
      category: 'combination',
      groups: [
        {
          conditions: [{ field: 'title_regex', value: "^[A-Za-z0-9'!-]+$" }],
        },
      ],
    },
    'live',
    { sortMode: 'popularity_desc' }
  );
  add(
    'yolo:question_marks',
    'yolo',
    'Question Marks',
    'Every song in your library asking a question in the title',
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            {
              field: 'title_regex',
              value: '\\?|^\\s*(why|who|what|where|how|do you|can you|are you|will you|did you)\\b',
            },
          ],
        },
      ],
    },
    'live',
    { sortMode: 'interleave_artists' }
  );
  add(
    'yolo:six_minute_epics',
    'yolo',
    'The 6-Minute Epics',
    'Long-form masterpieces over 6 minutes — zero radio edits, pure journey',
    {
      category: 'combination',
      groups: [{ conditions: [{ field: 'min_duration_sec', value: '360' }] }],
    },
    'live',
    { sortMode: 'popularity_desc' }
  );
  add(
    'yolo:under_230_bangers',
    'yolo',
    'Under 2:30 Bangers',
    'Short, punchy 1:30–2:30 adrenaline hits with zero wasted seconds',
    {
      category: 'combination',
      groups: [
        {
          conditions: [
            { field: 'min_duration_sec', value: '90' },
            { field: 'max_duration_sec', value: '150' },
          ],
        },
      ],
    },
    'live',
    { excludeSkits: true, sortMode: 'energy_ramp' }
  );
  add(
    'yolo:underground',
    'yolo',
    'Deep Underground Vault',
    'Your most obscure hidden gems (Spotify popularity ≤ 35) that nobody else knows',
    {
      category: 'combination',
      groups: [{ conditions: [{ field: 'max_popularity', value: '35' }] }],
    },
    'live',
    { minPopularity: 0, sortMode: 'smart_shuffle' }
  );
  add(
    'yolo:mainstream_anthems',
    'yolo',
    'Certified Mainstream Anthems',
    'Undeniable heavy-hitter classics & chart toppers (Spotify popularity ≥ 75)',
    {
      category: 'combination',
      groups: [{ conditions: [{ field: 'min_popularity', value: '75' }] }],
    },
    'live',
    { minPopularity: 75, sortMode: 'popularity_desc' }
  );

  // =========================================================================
  // 1. ROUTINES & TIMES (Daily Rituals)
  // =========================================================================
  add(
    'routine:breakfast',
    'routines',
    'Espresso & Sunrise',
    'Warm breakfast & morning coffee soundtrack — Acoustic, Folk, Soul, Jazz, and gentle Indie',
    orGroups([
      { field: 'genre', value: 'Acoustic' },
      { field: 'genre', value: 'Folk' },
      { field: 'genre', value: 'Jazz' },
      { field: 'genre', value: 'Soul' },
      { field: 'mood', value: 'Chill' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, sortMode: 'interleave_artists' }
  );
  add(
    'routine:getting_ready',
    'routines',
    'Mirror & Fits',
    'Getting-ready confidence boost — Upbeat Pop, Disco, Funk, RnB, and Party grooves',
    orGroups([
      { field: 'mood', value: 'Upbeat' },
      { field: 'mood', value: 'Party' },
      { field: 'genre', value: 'Disco' },
      { field: 'genre', value: 'Funk' },
      { field: 'genre', value: 'Pop' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_ramp' }
  );
  add(
    'routine:morning_commute',
    'routines',
    'Morning Commute',
    'Wake-up transit & drive-in mix — Indie, Rock, Hip Hop, Pop, and Upbeat energy',
    orGroups([
      { field: 'mood', value: 'Upbeat' },
      { field: 'genre', value: 'Indie' },
      { field: 'genre', value: 'Rock' },
      { field: 'genre', value: 'Hip Hop' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_bell' }
  );
  add(
    'routine:deep_work',
    'routines',
    'Deep Work Flow',
    'Distraction-free focus & coding — Ambient, Classical, Jazz, Electronic, and Chill cuts',
    orGroups([
      { field: 'genre', value: 'Ambient' },
      { field: 'genre', value: 'Classical' },
      { field: 'genre', value: 'Jazz' },
      { field: 'genre', value: 'Electronic' },
      { field: 'mood', value: 'Chill' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, sortMode: 'smart_shuffle' }
  );
  add(
    'routine:brain_reset',
    'routines',
    'The 5-Minute Brain Reset',
    'Post-work decompression to draw a clean line between work mode and evening mode',
    orGroups([
      { field: 'mood', value: 'Chill' },
      { field: 'genre', value: 'Soul' },
      { field: 'genre', value: 'RnB' },
      { field: 'genre', value: 'Acoustic' },
      { field: 'genre', value: 'Ambient' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'interleave_artists' }
  );
  add(
    'routine:kitchen_prep',
    'routines',
    'Dinner & Kitchen Prep',
    'Cooking & pouring wine — Funk, Soul, Jazz, Disco, Latin, and 70s/80s grooves',
    orGroups([
      { field: 'genre', value: 'Funk' },
      { field: 'genre', value: 'Soul' },
      { field: 'genre', value: 'Jazz' },
      { field: 'genre', value: 'Disco' },
      { field: 'genre', value: 'Latin' },
      { field: 'decade', value: '1970s' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'interleave_artists' }
  );
  add(
    'routine:golden_hour',
    'routines',
    'Golden Hour Wind-Down',
    'Late-afternoon 5–7 PM glow — Indie, RnB, Soul, Reggae, and warm Chill tracks',
    orGroups([
      { field: 'genre', value: 'RnB' },
      { field: 'genre', value: 'Soul' },
      { field: 'genre', value: 'Reggae' },
      { field: 'genre', value: 'Indie' },
      { field: 'mood', value: 'Chill' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'interleave_artists' }
  );
  add(
    'routine:night_drive',
    'routines',
    '2AM Night Drive',
    'Empty highways & orange streetlights — Moody Electronic, RnB, Hip Hop, and late-night Indie',
    orGroups([
      { field: 'mood', value: 'Moody' },
      { field: 'genre', value: 'Electronic' },
      { field: 'genre', value: 'RnB' },
      { field: 'genre', value: 'Beats' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, sortMode: 'energy_bell' }
  );
  add(
    'routine:insomnia',
    'routines',
    '3AM Insomnia',
    'Quiet late-night overthinking — slow-burn Acoustic, Ambient, Classical, and Moody cuts',
    orGroups([
      { field: 'genre', value: 'Ambient' },
      { field: 'genre', value: 'Acoustic' },
      { field: 'genre', value: 'Classical' },
      { field: 'mood', value: 'Moody' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, excludeRemix: true, sortMode: 'smart_shuffle' }
  );
  add(
    'routine:rainy_sunday',
    'routines',
    'Rainy Sunday in Bed',
    'Zero-plans morning — comforting Folk, Acoustic, Indie, Soul, and soft Jazz',
    orGroups([
      { field: 'genre', value: 'Folk' },
      { field: 'genre', value: 'Acoustic' },
      { field: 'genre', value: 'Indie' },
      { field: 'genre', value: 'Soul' },
      { field: 'genre', value: 'Jazz' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, sortMode: 'interleave_artists' }
  );

  // =========================================================================
  // 2. PLACES & DESTINATIONS (Scene-Setting)
  // =========================================================================
  add(
    'place:beach',
    'places',
    'Salt & Sun',
    'Beach day & coastal breeze — Reggae, Dancehall, Latin, Disco, Funk, and Upbeat Pop',
    orGroups([
      { field: 'genre', value: 'Reggae' },
      { field: 'genre', value: 'Dancehall' },
      { field: 'genre', value: 'Latin' },
      { field: 'genre', value: 'Disco' },
      { field: 'genre', value: 'Funk' },
      { field: 'mood', value: 'Upbeat' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'interleave_artists' }
  );
  add(
    'place:road_trip',
    'places',
    'Open Highway',
    'Cross-country road trip sing-alongs — Rock, Country, Indie, and timeless 70s–2000s anthems',
    orGroups([
      { field: 'genre', value: 'Rock' },
      { field: 'genre', value: 'Country' },
      { field: 'genre', value: 'Indie' },
      { field: 'decade', value: '1980s' },
      { field: 'decade', value: '1990s' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'interleave_artists' }
  );
  add(
    'place:window_seat',
    'places',
    'Window Seat',
    'Flights, terminals & cloud-watching — Ambient, Electronic, RnB, Indie, and Chill tracks',
    orGroups([
      { field: 'genre', value: 'Ambient' },
      { field: 'genre', value: 'Electronic' },
      { field: 'genre', value: 'RnB' },
      { field: 'mood', value: 'Chill' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, sortMode: 'smart_shuffle' }
  );
  add(
    'place:rainy_cafe',
    'places',
    'Rainy Café',
    'Corner table, espresso & reading — Jazz, Acoustic, Folk, Classical, and Soul',
    orGroups([
      { field: 'genre', value: 'Jazz' },
      { field: 'genre', value: 'Acoustic' },
      { field: 'genre', value: 'Folk' },
      { field: 'genre', value: 'Classical' },
      { field: 'genre', value: 'Soul' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, sortMode: 'interleave_artists' }
  );
  add(
    'place:rooftop_sunset',
    'places',
    'Rooftop Sunset',
    'Skyline cocktails & golden light — House, Disco, Funk, RnB, and smooth Electronic',
    orGroups([
      { field: 'genre', value: 'House' },
      { field: 'genre', value: 'Disco' },
      { field: 'genre', value: 'Funk' },
      { field: 'genre', value: 'RnB' },
      { field: 'genre', value: 'Electronic' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'energy_bell' }
  );
  add(
    'place:neon_city',
    'places',
    'Neon City Walk',
    'Midnight urban stroll under neon signs — Electronic, Hip Hop, Trap, Drum and Bass, and Beats',
    orGroups([
      { field: 'genre', value: 'Electronic' },
      { field: 'genre', value: 'Hip Hop' },
      { field: 'genre', value: 'Trap' },
      { field: 'genre', value: 'Drum and Bass' },
      { field: 'mood', value: 'Beats' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'interleave_artists' }
  );
  add(
    'place:cabin_woods',
    'places',
    'Cabin in the Woods',
    'Fireplace, pines & flannel — Folk, Acoustic, Country, Bluegrass, and Indie',
    orGroups([
      { field: 'genre', value: 'Folk' },
      { field: 'genre', value: 'Acoustic' },
      { field: 'genre', value: 'Country' },
      { field: 'genre', value: 'Bluegrass' },
      { field: 'genre', value: 'Indie' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeRemix: true, sortMode: 'interleave_artists' }
  );
  add(
    'place:poolside',
    'places',
    'Poolside Lounge',
    'Warm afternoon sunbeds — House, Dancehall, Reggae, Latin, Pop, and breezy grooves',
    orGroups([
      { field: 'genre', value: 'House' },
      { field: 'genre', value: 'Dancehall' },
      { field: 'genre', value: 'Reggae' },
      { field: 'genre', value: 'Latin' },
      { field: 'genre', value: 'Pop' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'interleave_artists' }
  );
  add(
    'place:graffiti_alley',
    'places',
    'Graffiti Alley at 2AM',
    'Raw concrete & underground bass — Industrial, Punk, Grunge, Metal, Trap, and Techno',
    orGroups([
      { field: 'genre', value: 'Industrial' },
      { field: 'genre', value: 'Punk' },
      { field: 'genre', value: 'Grunge' },
      { field: 'genre', value: 'Metal' },
      { field: 'genre', value: 'Trap' },
      { field: 'genre', value: 'Techno' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'energy_ramp' }
  );
  add(
    'place:edge_of_town_diner',
    'places',
    'The Diner at the Edge of Town',
    'Jukebox nostalgia — 1950s, 1960s, 1970s, Blues, Soul, and classic Country',
    orGroups([
      { field: 'decade', value: '1950s' },
      { field: 'decade', value: '1960s' },
      { field: 'decade', value: '1970s' },
      { field: 'genre', value: 'Blues' },
      { field: 'genre', value: 'Soul' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'interleave_artists' }
  );

  // =========================================================================
  // 3. ACTIVITIES & SCENARIOS
  // =========================================================================
  add(
    'scenario:pr_attempt',
    'scenarios',
    'PR Attempt',
    'Heavy lifting & max effort — High Energy Metal, Punk, Rap, Industrial, and Drum and Bass',
    orGroups([
      { field: 'mood', value: 'High Energy' },
      { field: 'genre', value: 'Metal' },
      { field: 'genre', value: 'Punk' },
      { field: 'genre', value: 'Rap' },
      { field: 'genre', value: 'Industrial' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_ramp' }
  );
  add(
    'scenario:runners_high',
    'scenarios',
    "Runner's High",
    'Cardio & tempo lock-in — Electronic, House, Drum and Bass, Techno, Trance, and High Energy',
    orGroups([
      { field: 'genre', value: 'Drum and Bass' },
      { field: 'genre', value: 'House' },
      { field: 'genre', value: 'Techno' },
      { field: 'genre', value: 'Trance' },
      { field: 'genre', value: 'Electronic' },
      { field: 'mood', value: 'High Energy' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_ramp' }
  );
  add(
    'scenario:house_party',
    'scenarios',
    'House Party Warmup',
    'Pre-game & guests arriving — Party, Disco, Funk, Hip Hop, House, and crowd-pleasing Pop',
    orGroups([
      { field: 'mood', value: 'Party' },
      { field: 'genre', value: 'Disco' },
      { field: 'genre', value: 'Funk' },
      { field: 'genre', value: 'Hip Hop' },
      { field: 'genre', value: 'House' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_ramp' }
  );
  add(
    'scenario:afterparty',
    'scenarios',
    'Afterparty',
    'Post-midnight lounge & deep grooves — House, Techno, Electronic, RnB, and Beats',
    orGroups([
      { field: 'genre', value: 'House' },
      { field: 'genre', value: 'Techno' },
      { field: 'genre', value: 'Electronic' },
      { field: 'genre', value: 'RnB' },
      { field: 'mood', value: 'Beats' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'energy_bell' }
  );
  add(
    'scenario:boss_fight',
    'scenarios',
    'Boss Fight & Gaming',
    'High-adrenaline gaming sessions — Metal, Electronic, Drum and Bass, Industrial, and Trap',
    orGroups([
      { field: 'genre', value: 'Metal' },
      { field: 'genre', value: 'Drum and Bass' },
      { field: 'genre', value: 'Industrial' },
      { field: 'genre', value: 'Trap' },
      { field: 'mood', value: 'High Energy' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_ramp' }
  );
  add(
    'scenario:sunday_cleaning',
    'scenarios',
    'Sunday Cleaning',
    'Chore power-hour sing-alongs — Upbeat Pop, Funk, Disco, 80s, 90s, and feel-good Rock',
    orGroups([
      { field: 'mood', value: 'Upbeat' },
      { field: 'genre', value: 'Funk' },
      { field: 'genre', value: 'Disco' },
      { field: 'genre', value: 'Pop' },
      { field: 'decade', value: '1980s' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'interleave_artists' }
  );
  add(
    'scenario:date_night',
    'scenarios',
    'Date Night',
    'Dim lights & smooth grooves — RnB, Soul, Jazz, Indie, and intimate Chill cuts',
    orGroups([
      { field: 'genre', value: 'RnB' },
      { field: 'genre', value: 'Soul' },
      { field: 'genre', value: 'Jazz' },
      { field: 'mood', value: 'Chill' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, sortMode: 'interleave_artists' }
  );
  add(
    'scenario:confidence_strut',
    'scenarios',
    'Walk Like You Own the Room',
    'Unapologetic confidence strut — Hip Hop, Rap, Funk, Rock, and swagger-heavy Beats',
    orGroups([
      { field: 'genre', value: 'Hip Hop' },
      { field: 'genre', value: 'Rap' },
      { field: 'genre', value: 'Funk' },
      { field: 'mood', value: 'Beats' },
      { field: 'mood', value: 'High Energy' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_ramp' }
  );
  add(
    'scenario:creative_sprint',
    'scenarios',
    'Creative Sprint',
    'Design, writing & deep flow — Electronic, Indie, Ambient, Jazz, and rhythmic Beats',
    orGroups([
      { field: 'genre', value: 'Electronic' },
      { field: 'genre', value: 'Indie' },
      { field: 'genre', value: 'Ambient' },
      { field: 'genre', value: 'Jazz' },
      { field: 'mood', value: 'Beats' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'smart_shuffle' }
  );
  add(
    'scenario:hosting_dinner',
    'scenarios',
    'Hosting Dinner',
    'Effortless background warmth — Jazz, Soul, Acoustic, Folk, and Chill (max 2 per artist)',
    orGroups([
      { field: 'genre', value: 'Jazz' },
      { field: 'genre', value: 'Soul' },
      { field: 'genre', value: 'Acoustic' },
      { field: 'genre', value: 'Folk' },
      { field: 'mood', value: 'Chill' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, maxTracksPerArtist: 2, sortMode: 'interleave_artists' }
  );

  // =========================================================================
  // 4. VIBES & AESTHETICS (Conceptual / Cinematic / Unique)
  // =========================================================================
  add(
    'vibe:main_character',
    'vibes',
    'Main Character Energy',
    'Staring out the train window like a movie montage — euphoric Indie, Pop, Rock, and Upbeat anthems',
    orGroups([
      { field: 'genre', value: 'Indie' },
      { field: 'genre', value: 'Pop' },
      { field: 'genre', value: 'Rock' },
      { field: 'mood', value: 'Upbeat' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'energy_bell' }
  );
  add(
    'vibe:villain_arc',
    'vibes',
    'Villain Arc',
    'Dark, sharp, anti-hero energy — Metal, Industrial, Trap, Grunge, Punk, and Moody Rap',
    orGroups([
      { field: 'genre', value: 'Metal' },
      { field: 'genre', value: 'Industrial' },
      { field: 'genre', value: 'Trap' },
      { field: 'genre', value: 'Grunge' },
      { field: 'genre', value: 'Punk' },
      { field: 'mood', value: 'Moody' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_ramp' }
  );
  add(
    'vibe:end_credits',
    'vibes',
    'End Credits Scene',
    'Sweeping cinematic builds that sound like movie credits rolling — Indie, Classical, Ambient, Emo, and Rock',
    orGroups([
      { field: 'genre', value: 'Indie' },
      { field: 'genre', value: 'Classical' },
      { field: 'genre', value: 'Ambient' },
      { field: 'genre', value: 'Emo' },
      { field: 'mood', value: 'Moody' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'energy_bell' }
  );
  add(
    'vibe:dark_academia',
    'vibes',
    'Dark Academia Library',
    'Leather-bound books, rain & candlelit study — Classical, Baroque, Acoustic, Folk, and Jazz',
    orGroups([
      { field: 'genre', value: 'Classical' },
      { field: 'genre', value: 'Baroque' },
      { field: 'genre', value: 'Acoustic' },
      { field: 'genre', value: 'Folk' },
      { field: 'genre', value: 'Jazz' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, sortMode: 'interleave_artists' }
  );
  add(
    'vibe:nostalgia_overdose',
    'vibes',
    'Nostalgia Overdose',
    'Pure throwback vault — your favorite 1980s, 1990s, and 2000s tracks across every genre',
    orGroups([
      { field: 'decade', value: '1980s' },
      { field: 'decade', value: '1990s' },
      { field: 'decade', value: '2000s' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'interleave_artists' }
  );
  add(
    'vibe:rain_windshield',
    'vibes',
    'Rain on the Windshield',
    'Overcast skies & quiet reflection — Moody RnB, Indie, Acoustic, Ambient, and Soul',
    orGroups([
      { field: 'mood', value: 'Moody' },
      { field: 'genre', value: 'RnB' },
      { field: 'genre', value: 'Acoustic' },
      { field: 'genre', value: 'Ambient' },
      { field: 'genre', value: 'Soul' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, sortMode: 'smart_shuffle' }
  );
  add(
    'vibe:velvet_smoke',
    'vibes',
    'Velvet & Smoke',
    'Late-night lounge elegance — Jazz, Blues, Soul, RnB, and smooth Funk',
    orGroups([
      { field: 'genre', value: 'Jazz' },
      { field: 'genre', value: 'Blues' },
      { field: 'genre', value: 'Soul' },
      { field: 'genre', value: 'RnB' },
      { field: 'genre', value: 'Funk' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeLive: true, sortMode: 'interleave_artists' }
  );
  add(
    'vibe:midnight_cyberpunk',
    'vibes',
    'Midnight Cyberpunk',
    'Neon rain & synth circuits — Electronic, Techno, Industrial, Drum and Bass, and Trance',
    orGroups([
      { field: 'genre', value: 'Electronic' },
      { field: 'genre', value: 'Techno' },
      { field: 'genre', value: 'Industrial' },
      { field: 'genre', value: 'Drum and Bass' },
      { field: 'genre', value: 'Trance' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'energy_ramp' }
  );
  add(
    'vibe:euphoric_anthems',
    'vibes',
    'Euphoric Anthems',
    'Hands-in-the-air festival energy — Party, Upbeat, House, Trance, and Pop anthems',
    orGroups([
      { field: 'mood', value: 'Party' },
      { field: 'mood', value: 'Upbeat' },
      { field: 'genre', value: 'House' },
      { field: 'genre', value: 'Trance' },
    ]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'energy_ramp' }
  );
  add(
    'vibe:acoustic_campfire',
    'vibes',
    'Acoustic Campfire',
    'Unplugged wood & strings — Acoustic, Folk, Country, and Bluegrass (no remixes)',
    orGroups([
      { field: 'genre', value: 'Acoustic' },
      { field: 'genre', value: 'Folk' },
      { field: 'genre', value: 'Country' },
      { field: 'genre', value: 'Bluegrass' },
    ]),
    'live',
    { dedupAlternateVersions: true, excludeRemix: true, sortMode: 'interleave_artists' }
  );
  add(
    'vibe:heavy_rotation',
    'vibes',
    'No-Skip Heavy Rotation',
    'Your most-replayed personal classics (3+ recorded plays, ranked by play count)',
    orGroups([{ field: 'min_plays', value: '3' }]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'plays_desc' }
  );
  add(
    'vibe:modern_pulse',
    'vibes',
    'Sonic Time Capsule (2020s)',
    'Modern 2020s cuts from your library — fresh sound, zero filler',
    orGroups([{ field: 'decade', value: '2020s' }]),
    'live',
    { dedupAlternateVersions: true, sortMode: 'smart_shuffle' }
  );

  // =========================================================================
  // 5. CORE TAXONOMY & UTILITIES (Clean Names — No Redundant "Likes")
  // =========================================================================

  // Moods
  for (const mood of CORE_MOODS) {
    add(`mood:${mood}`, 'mood', mood, `All tracks tagged with the ${mood} mood`, {
      category: 'mood',
      value: mood,
    });
  }

  // Genres
  for (const genre of CORE_GENRES) {
    add(`genre:${genre}`, 'genre', genre, `All tracks in ${genre}`, {
      category: 'genre',
      value: genre,
    });
  }

  // Decades
  for (const dec of DECADES) {
    add(`decade:${dec}`, 'decade', dec, `Tracks released in the ${dec}`, {
      category: 'decade',
      value: dec,
    });
  }

  // Nationalities (deduplicated demonyms)
  const nationalities = Array.from(new Set(Object.values(COUNTRY_TO_NATIONALITY))).sort();
  for (const nat of nationalities) {
    add(`nationality:${nat}`, 'nationality', `${nat} Artists`, `Tracks by ${nat} artists`, {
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
    'liked_at',
    'This Month (Rolling)',
    'Always shows songs added in the current calendar month',
    { category: 'liked_at', granularity: 'rolling_month' }
  );
  add(
    `liked_at:month:${curYear}-${curMonth}`,
    'liked_at',
    `${curMonthName} ${curYear}`,
    `Songs added during ${curMonthName} ${curYear}`,
    { category: 'liked_at', granularity: 'month', year: curYear, month: curMonth }
  );
  const northSeason = getSeasonForMonth(curMonth, 'north');
  const southSeason = getSeasonForMonth(curMonth, 'south');
  add(
    `liked_at:season_north:${curYear}-${northSeason}`,
    'liked_at',
    `${northSeason} ${curYear} (North)`,
    `Songs added during Northern Hemisphere ${northSeason} ${curYear}`,
    { category: 'liked_at', granularity: 'season_north', year: curYear, season: northSeason }
  );
  add(
    `liked_at:season_south:${curYear}-${southSeason}`,
    'liked_at',
    `${southSeason} ${curYear} (South)`,
    `Songs added during Southern Hemisphere ${southSeason} ${curYear}`,
    { category: 'liked_at', granularity: 'season_south', year: curYear, season: southSeason }
  );
  add(
    `liked_at:year:${curYear}`,
    'liked_at',
    `Added in ${curYear}`,
    `Every song added during ${curYear}`,
    { category: 'liked_at', granularity: 'year', year: curYear }
  );

  // Latest N sliding windows
  for (const n of [50, 100, 200, 500]) {
    add(
      `latest:${n}`,
      'latest',
      `Latest ${n}`,
      `Sliding window of your ${n} most recently added tracks`,
      { category: 'latest', count: n }
    );
  }

  // Randomized
  add(
    'randomized:50:daily',
    'randomized',
    'Daily Shuffle 50',
    'Fresh shuffle of 50 tracks refreshed every day',
    { category: 'randomized', count: 50, cadence: 'daily' },
    'daily'
  );
  add(
    'randomized:200:weekly',
    'randomized',
    'Weekly Shuffle 200',
    'Fresh shuffle of 200 tracks refreshed every week',
    { category: 'randomized', count: 200, cadence: 'weekly' },
    'weekly'
  );

  // Everything & Partitions
  add(
    'everything:all',
    'misc',
    'Everything (Complete Library)',
    'Shareable mirror of your entire library with 10k auto-overflow',
    { category: 'everything' }
  );
  for (const size of [50, 100, 200]) {
    add(
      `partition:${size}:1`,
      'misc',
      `Partition #1 (${size} Tracks)`,
      `First chronological block of ${size} tracks`,
      { category: 'partition', size, partitionIndex: 1 }
    );
  }

  // Living Playlists & Anti-Fatigue Flow
  add(
    'living:dayparting',
    'living',
    'Spotilike Now (4x/Day Daylist)',
    'Auto-shifts 4x daily (Morning, Midday Focus, Gym/Commute, Late Night) from your library',
    { category: 'dayparting', count: 40 },
    'dayparting',
    { dedupAlternateVersions: true, sortMode: 'smart_shuffle' }
  );
  add(
    'living:exile_return',
    'living',
    'Exile & Return (Forgotten Gems)',
    'Songs added > 6 months ago with 0 plays in 90 days — rotates out once you listen',
    { category: 'exile_return', likedMinDaysAgo: 180, unplayedDays: 90, count: 40 },
    'daily',
    { dedupAlternateVersions: true, sortMode: 'smart_shuffle' }
  );
  add(
    'living:unplayed_vault',
    'living',
    'The Unplayed Vault',
    'Weekly rotating 30 tracks added > 30 days ago with 0 recorded plays',
    { category: 'unplayed_vault', likedMinDaysAgo: 30, count: 30 },
    'weekly',
    { dedupAlternateVersions: true, sortMode: 'smart_shuffle' }
  );
  add(
    'living:smart_shuffle_daily',
    'living',
    'Anti-Fatigue True Shuffle (50 Daily)',
    'Weighted against recently played songs + interleaved artists — press Play with Shuffle OFF',
    { category: 'randomized', count: 50, cadence: 'daily' },
    'daily',
    { dedupAlternateVersions: true, sortMode: 'smart_shuffle' }
  );
  add(
    'living:energy_ramp',
    'living',
    'Gym Warm-Up → Peak (Energy Ramp)',
    '40 tracks sequenced smoothly from warm-up groove to peak intensity',
    { category: 'randomized', count: 40, cadence: 'daily' },
    'daily',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_ramp' }
  );
  add(
    'living:energy_bell',
    'living',
    'Commute Arc (Warm-Up → Peak → Cool-Down)',
    '40 tracks sequenced along a smooth bell-curve energy arc',
    { category: 'randomized', count: 40, cadence: 'daily' },
    'daily',
    { dedupAlternateVersions: true, excludeSkits: true, sortMode: 'energy_bell' }
  );

  return presets;
}
