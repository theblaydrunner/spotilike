import { recordAiUsage } from '../db.js';
import { CORE_GENRES, CORE_MOODS } from './taxonomy.js';

export type AiProviderType = 'none' | 'gemini' | 'claude' | 'openai' | 'openai_compatible';

export interface AiProviderConfig {
  provider: AiProviderType;
  apiKey: string;
  model: string;
  baseUrl: string;
}

export interface AiTrackInput {
  id: string;
  name: string;
  artist: string;
  album: string;
  releaseYear: number | null;
}

export interface AiTrackTagOutput {
  id: string;
  genres: string[];
  subgenres: string[];
  moods: string[];
  vibes: string[];
  nationality: string | null;
  valence?: number | null;
  arousal?: number | null;
  bpm?: number | null;
  camelotKey?: string | null;
}

export function getDefaultModelForProvider(provider: AiProviderType): string {
  switch (provider) {
    case 'gemini':
      return 'gemini-3.5-flash-lite';
    case 'claude':
      return 'claude-haiku-4-5-20251001';
    case 'openai':
      return 'gpt-4o-mini';
    case 'openai_compatible':
      return 'llama3.2';
    default:
      return '';
  }
}

function buildTaggingPrompt(tracks: AiTrackInput[]): string {
  const trackList = tracks
    .map(
      (t) =>
        `- id: "${t.id}" | title: "${t.name}" | artist: "${t.artist}" | album: "${t.album}" | year: ${t.releaseYear ?? 'unknown'}`
    )
    .join('\n');

  return `You are an elite music curator and MIR (Music Information Retrieval) expert. Classify each specific track below accurately (judge the actual song, not just the artist's average genre — e.g. a quiet ballad by a rock artist has low arousal and Chill/Moody mood, NOT High Energy).
Return ONLY a valid JSON array (no markdown fences, no commentary) where each element has:
{
  "id": "<exact track id>",
  "genres": ["1 to 3 genres chosen primarily from: ${CORE_GENRES.join(', ')}"],
  "subgenres": ["1 to 3 specific subgenres e.g. Heartland Rock, Folk Rock, Baroque Pop, Thrash Metal, Synthwave, Boom Bap, Dream Pop"],
  "moods": ["1 to 2 accurate moods chosen ONLY from: ${CORE_MOODS.join(', ')}"],
  "vibes": ["2 to 4 bespoke, evocative vibe/scenario tags e.g. Late Night Drive, Rainy Window, Campfire, Heartbreak, Golden Hour, Road Trip, Workout PR, Nostalgic, Cinematic, Coffee Shop, Main Character, Protest Anthem, Slow Burn"],
  "nationality": "<artist nationality demonym e.g. American, British, Australian, Swedish, Japanese, or null if unsure>",
  "valence": <number -1.0 (dark/sad/angry) to +1.0 (warm/joyful/euphoric)>,
  "arousal": <number 0.0 (calm/ambient) to 1.0 (intense/explosive)>,
  "bpm": <estimated integer tempo in BPM e.g. 95, 124, 155>,
  "camelotKey": "<Camelot Wheel key 1A-12B e.g. 8A, 11B, or null if unsure>"
}

Tracks:
${trackList}`;
}

export function parseAiJsonArray(rawText: string): AiTrackTagOutput[] {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI response did not contain a valid JSON array.');
  }

  const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('Parsed AI output is not an array.');
  }

  return parsed
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id || ''),
      genres: Array.isArray(item.genres) ? item.genres.map(String) : [],
      subgenres: Array.isArray(item.subgenres) ? item.subgenres.map(String) : [],
      moods: Array.isArray(item.moods) ? item.moods.map(String) : [],
      vibes: Array.isArray(item.vibes) ? item.vibes.map(String) : [],
      nationality:
        typeof item.nationality === 'string' && item.nationality.trim() && item.nationality.toLowerCase() !== 'null'
          ? item.nationality.trim()
          : null,
      valence:
        typeof item.valence === 'number' && Number.isFinite(item.valence)
          ? Math.max(-1, Math.min(1, item.valence))
          : null,
      arousal:
        typeof item.arousal === 'number' && Number.isFinite(item.arousal)
          ? Math.max(0, Math.min(1, item.arousal))
          : null,
      bpm:
        typeof item.bpm === 'number' && Number.isFinite(item.bpm) && item.bpm >= 45 && item.bpm <= 220
          ? Math.round(item.bpm)
          : null,
      camelotKey:
        typeof item.camelotKey === 'string' && item.camelotKey.trim() && item.camelotKey.toLowerCase() !== 'null'
          ? item.camelotKey.trim().toUpperCase()
          : null,
    }))
    .filter((item) => item.id.length > 0);
}

export async function callAiPrompt(
  cfg: AiProviderConfig,
  prompt: string,
  temperature = 0.2
): Promise<string> {
  const model = cfg.model.trim() || getDefaultModelForProvider(cfg.provider);

  if (cfg.provider === 'gemini') {
    if (!cfg.apiKey) throw new Error('Gemini API key is required.');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini HTTP ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    recordAiUsage({
      calls: 1,
      inputTokens: data.usageMetadata?.promptTokenCount ?? Math.ceil(prompt.length / 4),
      outputTokens: data.usageMetadata?.candidatesTokenCount ?? Math.ceil(text.length / 4),
    });
    return text;
  }

  if (cfg.provider === 'claude') {
    if (!cfg.apiKey) throw new Error('Anthropic Claude API key is required.');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) {
      throw new Error(`Claude HTTP ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = data.content?.find((c) => c.type === 'text')?.text || '';
    recordAiUsage({
      calls: 1,
      inputTokens: data.usage?.input_tokens ?? Math.ceil(prompt.length / 4),
      outputTokens: data.usage?.output_tokens ?? Math.ceil(text.length / 4),
    });
    return text;
  }

  if (cfg.provider === 'openai' || cfg.provider === 'openai_compatible') {
    const base =
      cfg.provider === 'openai'
        ? 'https://api.openai.com/v1'
        : (cfg.baseUrl || 'http://127.0.0.1:11434/v1').replace(/\/+$/, '');
    if (cfg.provider === 'openai' && !cfg.apiKey) {
      throw new Error('OpenAI API key is required.');
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.apiKey) headers.Authorization = `Bearer ${cfg.apiKey}`;

    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature,
        messages: [
          { role: 'system', content: 'You output strict valid JSON only.' },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI-compatible HTTP ${res.status}: ${await res.text()}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = data.choices?.[0]?.message?.content || '';
    recordAiUsage({
      calls: 1,
      inputTokens: data.usage?.prompt_tokens ?? Math.ceil(prompt.length / 4),
      outputTokens: data.usage?.completion_tokens ?? Math.ceil(text.length / 4),
    });
    return text;
  }

  throw new Error('AI provider is disabled.');
}

export async function tagTracksWithAi(
  cfg: AiProviderConfig,
  tracks: AiTrackInput[]
): Promise<Map<string, AiTrackTagOutput>> {
  const result = new Map<string, AiTrackTagOutput>();
  if (cfg.provider === 'none' || tracks.length === 0) return result;

  const prompt = buildTaggingPrompt(tracks);
  const raw = await callAiPrompt(cfg, prompt, 0.2);
  const parsed = parseAiJsonArray(raw);
  for (const item of parsed) {
    result.set(item.id, item);
  }
  return result;
}

export async function testAiProvider(
  cfg: AiProviderConfig
): Promise<{ ok: boolean; message: string }> {
  if (cfg.provider === 'none') {
    return { ok: false, message: 'Select an AI provider first.' };
  }
  try {
    const sample: AiTrackInput[] = [
      {
        id: 'test-1',
        name: 'Master of Puppets',
        artist: 'Metallica',
        album: 'Master of Puppets',
        releaseYear: 1986,
      },
    ];
    const map = await tagTracksWithAi(cfg, sample);
    const tagged = map.get('test-1');
    if (!tagged) {
      return { ok: false, message: 'Provider responded, but did not return expected track JSON.' };
    }
    return {
      ok: true,
      message: `Connected! Sample tags: ${[...tagged.genres, ...tagged.moods].slice(0, 4).join(', ')}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'AI provider test failed.',
    };
  }
}
