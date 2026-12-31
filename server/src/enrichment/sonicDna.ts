import { getDb, type TrackRecord } from '../db.js';

export interface SonicDnaVector {
  valence: number; // -1.0 (dark/sad/angry) to +1.0 (happy/warm/euphoric)
  arousal: number; // 0.0 (calm/ambient) to 1.0 (intense/explosive)
  bpm: number; // 55 to 200
  camelotKey: string; // '1A' .. '12B'
}

export type CurationStrategy =
  | 'hybrid'
  | 'tags_strict'
  | 'mmr_diverse'
  | 'harmonic_dj'
  | 'iso_arc';

const VALID_CAMELOT = new Set([
  '1A', '2A', '3A', '4A', '5A', '6A', '7A', '8A', '9A', '10A', '11A', '12A',
  '1B', '2B', '3B', '4B', '5B', '6B', '7B', '8B', '9B', '10B', '11B', '12B',
]);

export function normalizeCamelotKey(raw?: string | null): string | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (VALID_CAMELOT.has(upper)) return upper;
  // Map standard musical keys to Camelot Wheel
  const map: Record<string, string> = {
    'ABM': '1A', 'G#M': '1A', 'B': '1B',
    'EBM': '2A', 'D#M': '2A', 'F#': '2B', 'GB': '2B',
    'BBM': '3A', 'A#M': '3A', 'DB': '3B', 'C#': '3B',
    'FM': '4A', 'AB': '4B', 'G#': '4B',
    'CM': '5A', 'EB': '5B', 'D#': '5B',
    'GM': '6A', 'BB': '6B', 'A#': '6B',
    'DM': '7A', 'F': '7B',
    'AM': '8A', 'C': '8B',
    'EM': '9A', 'G': '9B',
    'BM': '10A', 'D': '10B',
    'F#M': '11A', 'GBM': '11A', 'A': '11B',
    'C#M': '12A', 'DBM': '12A', 'E': '12B',
  };
  return map[upper.replace(/\s+/g, '')] || null;
}

/**
 * Computes harmonic distance on the Camelot Wheel (0 = identical, 1 = smooth DJ transition, 2+ = clash).
 */
export function camelotDistance(a?: string | null, b?: string | null): number {
  const ca = normalizeCamelotKey(a);
  const cb = normalizeCamelotKey(b);
  if (!ca || !cb) return 1.5;
  if (ca === cb) return 0;

  const numA = parseInt(ca.slice(0, -1), 10);
  const modeA = ca.slice(-1);
  const numB = parseInt(cb.slice(0, -1), 10);
  const modeB = cb.slice(-1);

  const rawDiff = Math.abs(numA - numB);
  const ringDiff = Math.min(rawDiff, 12 - rawDiff);

  if (modeA === modeB) {
    return ringDiff; // 1 = adjacent harmonic step (e.g. 8A -> 9A)
  }
  if (ringDiff === 0) return 1; // Relative major/minor (e.g. 8A -> 8B)
  return ringDiff + 1;
}

function parseList(json: string): string[] {
  try {
    const arr = JSON.parse(json || '[]');
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Returns a track's continuous Sonic DNA vector.
 * Uses stored AI/measured columns when present, otherwise derives a deterministic
 * Russell Circumplex (Valence, Arousal) + BPM + Camelot estimate from genres/subgenres/moods/vibes.
 */
export function getTrackSonicDna(track: TrackRecord): SonicDnaVector {
  const storedV = track.valence;
  const storedA = track.arousal;
  const storedBpm = track.bpm;
  const storedKey = normalizeCamelotKey(track.musical_key);

  if (
    storedV !== null &&
    storedV !== undefined &&
    storedA !== null &&
    storedA !== undefined &&
    storedBpm !== null &&
    storedBpm !== undefined
  ) {
    const h = stableHash(track.id || track.name);
    const fallbackKey = `${(h % 12) + 1}${storedV >= 0 ? 'B' : 'A'}`;
    return {
      valence: clamp(Number(storedV), -1, 1),
      arousal: clamp(Number(storedA), 0, 1),
      bpm: clamp(Number(storedBpm), 55, 200),
      camelotKey: storedKey || fallbackKey,
    };
  }

  const genres = parseList(track.genres_json).map((g) => g.toLowerCase());
  const subgenres = parseList(track.subgenres_json).map((g) => g.toLowerCase());
  const moods = parseList(track.moods_json).map((m) => m.toLowerCase());
  const vibes = parseList(track.vibes_json).map((v) => v.toLowerCase());
  const allTags = [...genres, ...subgenres, ...moods, ...vibes];

  let valence = 0.05;
  let arousal = 0.52;
  let bpm = 112;
  let signals = 0;

  const apply = (v: number, a: number, b: number, weight = 1) => {
    valence += v * weight;
    arousal += a * weight;
    bpm += (b - 112) * weight * 0.45;
    signals += weight;
  };

  for (const tag of allTags) {
    if (/(upbeat|happy|feel good|sunny|funk|disco|pop|summer|k-pop|j-pop|reggae|ska)/.test(tag)) {
      apply(0.55, 0.22, 122, 1.1);
    } else if (/(party|dance|house|club|edm|festival|rave)/.test(tag)) {
      apply(0.45, 0.38, 126, 1.2);
    } else if (/(high energy|metal|thrash|punk|hardcore|workout|gym|adrenaline|industrial|drum and bass)/.test(tag)) {
      apply(-0.25, 0.46, 148, 1.3);
    } else if (/(moody|sad|melanchol|dark|heartbreak|emo|grunge|post-punk|gothic|brooding|rainy|insomnia)/.test(tag)) {
      apply(-0.55, -0.1, 92, 1.2);
    } else if (/(chill|ambient|lo-?fi|acoustic|folk|coffee|sleep|calm|dreamy|soft|smooth|jazz|soul)/.test(tag)) {
      apply(0.22, -0.34, 86, 1.2);
    } else if (/(hip hop|rap|trap|beats|groove|boom bap|rnb|r&b)/.test(tag)) {
      apply(0.05, 0.12, 98, 1.0);
    } else if (/(rock|indie|alternative|classic rock|blues)/.test(tag)) {
      apply(0.05, 0.22, 118, 0.8);
    } else if (/(classical|baroque|orchestral|cinematic|score)/.test(tag)) {
      apply(0.0, -0.22, 82, 0.9);
    } else if (/(synthwave|cyberpunk|night drive|nostalgic|retro)/.test(tag)) {
      apply(-0.08, 0.15, 110, 0.9);
    }
  }

  if (signals > 0) {
    valence = valence / (1 + signals * 0.65);
    arousal = 0.5 + (arousal - 0.5) / (1 + signals * 0.45);
  }

  // Deterministic micro-jitter per track so songs don't stack on identical pixels
  const h = stableHash(track.id || `${track.primary_artist}:${track.name}`);
  const jV = (((h % 100) / 100) - 0.5) * 0.18;
  const jA = ((((h >> 7) % 100) / 100) - 0.5) * 0.14;
  const jB = (((h >> 14) % 15) - 7);

  const finalV = clamp(Math.round((valence + jV) * 100) / 100, -0.98, 0.98);
  const finalA = clamp(Math.round((arousal + jA) * 100) / 100, 0.04, 0.98);
  const finalBpm = Math.round(clamp(bpm + jB, 62, 188));
  const finalKey = storedKey || `${(h % 12) + 1}${finalV >= 0 ? 'B' : 'A'}`;

  return {
    valence: finalV,
    arousal: finalA,
    bpm: finalBpm,
    camelotKey: finalKey,
  };
}

/**
 * Similarity [0..1] between two tracks in Sonic DNA + artist + genre space (for MMR diversification).
 */
export function sonicSimilarity(
  a: TrackRecord,
  b: TrackRecord,
  dnaCache: Map<string, SonicDnaVector>
): number {
  const da = dnaCache.get(a.id) || getTrackSonicDna(a);
  const db = dnaCache.get(b.id) || getTrackSonicDna(b);

  const vDiff = (da.valence - db.valence) / 2; // max 1
  const aDiff = da.arousal - db.arousal; // max 1
  const bpmDiff = Math.min(1, Math.abs(da.bpm - db.bpm) / 80);
  const dist = Math.sqrt(vDiff * vDiff + aDiff * aDiff + bpmDiff * bpmDiff * 0.35) / 1.53;
  let sim = clamp(1 - dist, 0, 1);

  if (a.primary_artist.toLowerCase() === b.primary_artist.toLowerCase()) {
    sim = Math.min(1, sim + 0.35);
  }
  return sim;
}

/**
 * ACM RecSys Maximal Marginal Relevance (MMR) re-ranker:
 * Iteratively selects the track maximizing: lambda * Relevance(t) - (1 - lambda) * maxSim(t, selected).
 */
export function applyMmrRerank(
  tracks: TrackRecord[],
  relevanceScoreFn: (t: TrackRecord) => number,
  targetCount: number,
  lambda = 0.72
): TrackRecord[] {
  if (tracks.length <= 2) return tracks;
  const limit = targetCount > 0 ? Math.min(tracks.length, targetCount) : tracks.length;
  // Cap candidate pool to top 260 by relevance so MMR stays < 15ms even on 1,000+ track pools
  const pool = [...tracks]
    .sort((a, b) => relevanceScoreFn(b) - relevanceScoreFn(a))
    .slice(0, Math.max(limit, Math.min(tracks.length, 260)));

  const dnaCache = new Map<string, SonicDnaVector>();
  const rawRel = new Map<string, number>();
  let maxRel = 1;
  for (const t of pool) {
    dnaCache.set(t.id, getTrackSonicDna(t));
    const r = relevanceScoreFn(t);
    rawRel.set(t.id, r);
    if (r > maxRel) maxRel = r;
  }

  const remaining = [...pool];
  const selected: TrackRecord[] = [];
  // Always start with the #1 highest-relevance track
  selected.push(remaining.shift()!);

  while (selected.length < limit && remaining.length > 0) {
    let bestIdx = 0;
    let bestMmr = -Infinity;
    // Compare against the last 12 selected tracks for O(N) speed & local flow diversity
    const recentWindow = selected.slice(-12);

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const normRel = (rawRel.get(cand.id) || 0) / maxRel;
      let maxSim = 0;
      for (const s of recentWindow) {
        const sim = sonicSimilarity(cand, s, dnaCache);
        if (sim > maxSim) maxSim = sim;
      }
      const mmr = lambda * normRel - (1 - lambda) * maxSim;
      if (mmr > bestMmr) {
        bestMmr = mmr;
        bestIdx = i;
      }
    }

    selected.push(remaining.splice(bestIdx, 1)[0]);
  }

  return selected;
}

/**
 * DJ Harmonic & BPM Flow Pathfinding Sequencer (ISMIR micro-transition optimization):
 * Walks tracks using nearest-neighbor minimizing Camelot key clash + BPM jump + Valence/Arousal jump,
 * while gently penalizing back-to-back tracks by the same artist.
 */
export function sequenceHarmonicFlow(tracks: TrackRecord[]): TrackRecord[] {
  if (tracks.length <= 2) return tracks;

  const dnaCache = new Map<string, SonicDnaVector>();
  for (const t of tracks) {
    dnaCache.set(t.id, getTrackSonicDna(t));
  }

  // Start with a mid-energy opening track so the set eases in smoothly
  const remaining = [...tracks].sort(
    (a, b) =>
      Math.abs((dnaCache.get(a.id)!.arousal) - 0.45) -
      Math.abs((dnaCache.get(b.id)!.arousal) - 0.45)
  );
  const ordered: TrackRecord[] = [remaining.shift()!];

  while (remaining.length > 0) {
    const prev = ordered[ordered.length - 1];
    const pDna = dnaCache.get(prev.id)!;
    let bestIdx = 0;
    let bestCost = Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const cDna = dnaCache.get(cand.id)!;

      const keyCost = camelotDistance(pDna.camelotKey, cDna.camelotKey) * 0.35;
      const bpmCost = Math.abs(pDna.bpm - cDna.bpm) / 45;
      const vaCost =
        Math.abs(pDna.valence - cDna.valence) * 0.65 +
        Math.abs(pDna.arousal - cDna.arousal) * 0.9;
      const sameArtistPenalty =
        cand.primary_artist.toLowerCase() === prev.primary_artist.toLowerCase() ? 1.8 : 0;

      const cost = keyCost + bpmCost + vaCost + sameArtistPenalty;
      if (cost < bestCost) {
        bestCost = cost;
        bestIdx = i;
      }
    }

    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }

  return ordered;
}

/**
 * Music Therapy ISO Principle Trajectory Sequencer:
 * Orders tracks smoothly from calm/introspective -> peak energy/warmth -> graceful landing.
 */
export function sequenceIsoArc(tracks: TrackRecord[]): TrackRecord[] {
  if (tracks.length <= 2) return tracks;
  const withScore = tracks.map((t) => {
    const d = getTrackSonicDna(t);
    return { t, intensity: d.arousal * 0.75 + ((d.valence + 1) / 2) * 0.25 };
  });
  withScore.sort((a, b) => a.intensity - b.intensity);

  // Bell-arc: ramp up to peak at ~65% through the playlist, then glide down
  const rampUp: TrackRecord[] = [];
  const coolDown: TrackRecord[] = [];
  withScore.forEach((entry, idx) => {
    if (idx % 3 === 0) coolDown.push(entry.t);
    else rampUp.push(entry.t);
  });
  coolDown.reverse();
  return [...rampUp, ...coolDown];
}

/**
 * Instant offline baseline backfill (0 API calls, 0 AI tokens):
 * Populates valence, arousal, bpm, and musical_key in SQLite for any track where they are NULL
 * so SQLite sorting (BPM / Energy / Valence) works across 100% of the library even with AI disabled.
 */
export function backfillBaselineSonicDna(db = getDb()): number {
  const rows = db
    .prepare(
      `SELECT * FROM tracks WHERE valence IS NULL OR arousal IS NULL OR bpm IS NULL OR musical_key IS NULL`
    )
    .all() as unknown as TrackRecord[];

  if (rows.length === 0) return 0;

  const stmt = db.prepare(
    `UPDATE tracks
     SET valence = COALESCE(valence, ?),
         arousal = COALESCE(arousal, ?),
         bpm = COALESCE(bpm, ?),
         musical_key = COALESCE(musical_key, ?)
     WHERE id = ?`
  );

  for (const r of rows) {
    const dna = getTrackSonicDna(r);
    stmt.run(dna.valence, dna.arousal, dna.bpm, dna.camelotKey, r.id);
  }
  return rows.length;
}
