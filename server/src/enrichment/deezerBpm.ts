/**
 * Zero-key, free measured BPM lookup via Deezer public API.
 * Used during enrichment (both with and without AI) to get real studio tempo without spending AI tokens.
 */
const bpmCache = new Map<string, number | null>();

export async function lookupDeezerBpm(artist: string, title: string): Promise<number | null> {
  const cleanTitle = (title || '')
    .replace(/\s*[-–—]\s*(\d{4}\s+)?(remaster(ed)?|deluxe|live|radio edit|acoustic).*$/i, '')
    .replace(/\s*\((feat\.?|ft\.?|with |remaster|deluxe|live|radio edit)[^)]*\)/gi, '')
    .trim();
  const key = `${artist.trim().toLowerCase()}::${cleanTitle.toLowerCase()}`;
  if (bpmCache.has(key)) return bpmCache.get(key) ?? null;

  try {
    const q = encodeURIComponent(`artist:"${artist}" track:"${cleanTitle}"`);
    const searchRes = await fetch(`https://api.deezer.com/search?q=${q}&limit=2`, {
      signal: AbortSignal.timeout(4500),
    });
    if (!searchRes.ok) return null;
    const searchData = (await searchRes.json()) as { data?: Array<{ id?: number }> };
    const trackId = searchData.data?.[0]?.id;
    if (!trackId) {
      bpmCache.set(key, null);
      return null;
    }

    const detailRes = await fetch(`https://api.deezer.com/track/${trackId}`, {
      signal: AbortSignal.timeout(4500),
    });
    if (!detailRes.ok) return null;
    const detail = (await detailRes.json()) as { bpm?: number };
    const bpm =
      typeof detail.bpm === 'number' && detail.bpm >= 45 && detail.bpm <= 220
        ? Math.round(detail.bpm)
        : null;

    if (bpmCache.size > 1000) bpmCache.clear();
    bpmCache.set(key, bpm);
    return bpm;
  } catch {
    return null;
  }
}
