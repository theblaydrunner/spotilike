import type { TrackRecord } from '../db.js';
import {
  callAiPrompt,
  type AiProviderConfig,
} from '../enrichment/llm.js';
import type { ComboRuleGroup } from '../rules/engine.js';

export interface AiTrackSuggestion {
  title: string;
  artist: string;
  reason: string;
}

export interface AiPlaylistConcept {
  name: string;
  description: string;
  vibe: string;
  groups: ComboRuleGroup[];
  sampleNewTracks: Array<{ title: string; artist: string }>;
}

async function callRawAiJson(cfg: AiProviderConfig, prompt: string): Promise<string> {
  return callAiPrompt(cfg, prompt, 0.6);
}

function extractJsonArray<T>(raw: string): T[] {
  const clean = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const s = clean.indexOf('[');
  const e = clean.lastIndexOf(']');
  if (s === -1 || e === -1 || e <= s) return [];
  const parsed = JSON.parse(clean.slice(s, e + 1));
  return Array.isArray(parsed) ? (parsed as T[]) : [];
}

export async function suggestTracksWithAi(
  cfg: AiProviderConfig,
  seedTracks: TrackRecord[],
  count = 20,
  minPopularity = 50,
  themeContext?: { name?: string; description?: string }
): Promise<AiTrackSuggestion[]> {
  if (cfg.provider === 'none') return [];

  const parseArr = (j: string): string[] => {
    try {
      const a = JSON.parse(j || '[]');
      return Array.isArray(a) ? a.map(String) : [];
    } catch {
      return [];
    }
  };

  const seeds = seedTracks
    .slice(0, 25)
    .map((t) => {
      const tags = [
        ...parseArr(t.genres_json).slice(0, 2),
        ...parseArr(t.subgenres_json).slice(0, 2),
        ...parseArr(t.moods_json).slice(0, 1),
        ...parseArr(t.vibes_json).slice(0, 2),
      ].filter(Boolean);
      const tagStr = tags.length > 0 ? ` [${tags.join(', ')}]` : '';
      return `"${t.name}" by ${t.primary_artist} (${t.decade || 'unknown'})${tagStr}`;
    })
    .join('\n');

  const popularityNote =
    minPopularity >= 65
      ? 'Stick strictly to well-known, iconic, mainstream songs — nothing obscure.'
      : minPopularity >= 35
      ? 'Mix well-known favorites with respected fan favorites.'
      : 'Include deeper cuts and underrated gems alongside strong matches.';

  const themeBlock = themeContext?.name
    ? `\nPlaylist Theme: "${themeContext.name}"${themeContext.description ? ` — ${themeContext.description}` : ''}\nMatch BOTH the playlist theme AND the exact subgenres, moods, and bespoke vibes of the seed tracks below.`
    : '';

  const prompt = `You are an elite music curator. Based on these seed tracks and their AI-enriched genres, subgenres, moods, and bespoke vibes from a user's Spotify playlist, recommend ${count} DIFFERENT official studio tracks they might love that are NOT already listed below.${themeBlock}
${popularityNote}
Return ONLY a JSON array of objects:
[{"title": "Song Title", "artist": "Primary Artist", "reason": "Short 5-word vibe match"}]

Seed tracks:
${seeds}`;

  const raw = await callRawAiJson(cfg, prompt);
  return extractJsonArray<AiTrackSuggestion>(raw).filter((x) => x.title && x.artist);
}

export async function generateAiPlaylistConcepts(
  cfg: AiProviderConfig,
  allTracks: TrackRecord[],
  conceptCount = 6
): Promise<AiPlaylistConcept[]> {
  if (cfg.provider === 'none') {
    throw new Error('Configure an AI provider (Gemini, Claude, OpenAI, or Ollama) in Settings first.');
  }

  // Summarize user's top genres, subgenres, moods, bespoke vibes, decades & sample artists
  const genreCounts = new Map<string, number>();
  const subgenreCounts = new Map<string, number>();
  const moodCounts = new Map<string, number>();
  const vibeCounts = new Map<string, number>();
  const decadeCounts = new Map<string, number>();
  const artistCounts = new Map<string, number>();

  for (const t of allTracks) {
    if (t.decade) decadeCounts.set(t.decade, (decadeCounts.get(t.decade) || 0) + 1);
    artistCounts.set(t.primary_artist, (artistCounts.get(t.primary_artist) || 0) + 1);
    for (const g of JSON.parse(t.genres_json || '[]') as string[]) {
      genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
    }
    for (const sg of JSON.parse(t.subgenres_json || '[]') as string[]) {
      subgenreCounts.set(sg, (subgenreCounts.get(sg) || 0) + 1);
    }
    for (const m of JSON.parse(t.moods_json || '[]') as string[]) {
      moodCounts.set(m, (moodCounts.get(m) || 0) + 1);
    }
    for (const v of JSON.parse(t.vibes_json || '[]') as string[]) {
      vibeCounts.set(v, (vibeCounts.get(v) || 0) + 1);
    }
  }

  const top = (m: Map<string, number>, n: number) =>
    Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k, v]) => `${k} (${v})`)
      .join(', ');

  const prompt = `You are a creative Spotify playlist curator. Analyze this user's Liked Songs profile and invent ${conceptCount} unique, memorable playlist ideas with evocative names and ready-to-use Spotilike rule groups.

User library (${allTracks.length} liked songs):
- Top Genres: ${top(genreCounts, 15) || 'Not yet enriched'}
- Top Subgenres: ${top(subgenreCounts, 20) || 'None yet'}
- Top Moods: ${top(moodCounts, 8) || 'Not yet enriched'}
- Top Bespoke AI Vibes: ${top(vibeCounts, 25) || 'None yet'}
- Top Decades: ${top(decadeCounts, 8) || 'Various'}
- Top Artists: ${top(artistCounts, 20) || 'Various'}

Return ONLY a JSON array of ${conceptCount} objects with this exact shape:
[
  {
    "name": "Creative Catchy Playlist Name",
    "description": "1-sentence description of the mood & era",
    "vibe": "Short 2-3 word vibe label",
    "groups": [
      {
        "conditions": [
          {"field": "genre" | "mood" | "vibe" | "decade" | "nationality" | "artist", "value": "<exact value from user's top tags/vibes/decades/artists>"}
        ]
      }
    ],
    "sampleNewTracks": [
      {"title": "Well-known unowned song fitting this playlist", "artist": "Artist Name"}
    ]
  }
]`;

  const raw = await callRawAiJson(cfg, prompt);
  return extractJsonArray<AiPlaylistConcept>(raw).filter(
    (c) => c.name && Array.isArray(c.groups) && c.groups.length > 0
  );
}

export async function generatePlaylistFromPrompt(
  cfg: AiProviderConfig,
  allTracks: TrackRecord[],
  userPrompt: string
): Promise<AiPlaylistConcept> {
  if (cfg.provider === 'none') {
    throw new Error('Configure an AI provider (Gemini, Claude, OpenAI, or Ollama) in Settings → Enrichment & AI first.');
  }

  const genreCounts = new Map<string, number>();
  const subgenreCounts = new Map<string, number>();
  const moodCounts = new Map<string, number>();
  const vibeCounts = new Map<string, number>();
  const decadeCounts = new Map<string, number>();
  const artistCounts = new Map<string, number>();

  for (const t of allTracks) {
    if (t.decade) decadeCounts.set(t.decade, (decadeCounts.get(t.decade) || 0) + 1);
    artistCounts.set(t.primary_artist, (artistCounts.get(t.primary_artist) || 0) + 1);
    for (const g of JSON.parse(t.genres_json || '[]') as string[]) {
      genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
    }
    for (const sg of JSON.parse(t.subgenres_json || '[]') as string[]) {
      subgenreCounts.set(sg, (subgenreCounts.get(sg) || 0) + 1);
    }
    for (const m of JSON.parse(t.moods_json || '[]') as string[]) {
      moodCounts.set(m, (moodCounts.get(m) || 0) + 1);
    }
    for (const v of JSON.parse(t.vibes_json || '[]') as string[]) {
      vibeCounts.set(v, (vibeCounts.get(v) || 0) + 1);
    }
  }

  const top = (m: Map<string, number>, n: number) =>
    Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k, v]) => `${k} (${v})`)
      .join(', ');

  const prompt = `You are an elite Spotify playlist curator. The user wants a custom live-updating playlist based on this prompt:
"${userPrompt.trim()}"

Build a playlist rule that matches songs from THIS user's actual library (${allTracks.length} tracks):
- Available Genres: ${top(genreCounts, 20) || 'Rock, Pop, Electronic, Hip Hop, Indie'}
- Available Subgenres: ${top(subgenreCounts, 25) || 'None yet'}
- Available Moods: ${top(moodCounts, 8) || 'Chill, Upbeat, Moody, High Energy, Party, Beats'}
- Available Bespoke AI Vibes: ${top(vibeCounts, 30) || 'None yet'}
- Available Decades: ${top(decadeCounts, 8) || '1980s, 1990s, 2000s, 2010s, 2020s'}
- Top Artists: ${top(artistCounts, 30) || 'Various'}

Use OR-of-AND rule groups so the playlist has strong, cohesive matches from their library (use exact genre/subgenre/mood/vibe/decade/artist names from the lists above; you may use field "vibe" for bespoke vibes and "genre" for genres or subgenres).
Return ONLY a JSON array containing 1 object with this exact shape:
[
  {
    "name": "Evocative Thematic Playlist Name (no 'Likes' suffix)",
    "description": "1-sentence cinematic description of the vibe",
    "vibe": "2-3 word vibe tag",
    "groups": [
      {
        "conditions": [
          {"field": "genre" | "mood" | "decade" | "nationality" | "artist", "value": "<exact value from lists above>"}
        ]
      }
    ],
    "sampleNewTracks": [
      {"title": "Iconic unowned track fitting this prompt", "artist": "Artist Name"}
    ]
  }
]`;

  const raw = await callRawAiJson(cfg, prompt);
  const parsed = extractJsonArray<AiPlaylistConcept>(raw).filter(
    (c) => c.name && Array.isArray(c.groups) && c.groups.length > 0
  );
  if (parsed.length === 0) {
    throw new Error('AI did not return a valid playlist rule. Try a slightly clearer prompt.');
  }
  return parsed[0];
}
