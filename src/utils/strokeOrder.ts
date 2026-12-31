import type { CharacterJson } from 'hanzi-writer';
import { BUILTIN_STROKE_DATA } from '../data/builtinStrokeData';
import type { CharCell } from '../types';
import { loadCachedCharData, saveCachedCharData } from './storage';

const CDN_BASE = 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0';
const memoryCache = new Map<string, CharacterJson>();
const inFlight = new Map<string, Promise<CharacterJson>>();

/**
 * Load stroke-order JSON for any Chinese character:
 * 1. Instant offline lookup in pre-bundled BUILTIN_STROKE_DATA (all 421 chars from Lessons 1-6)
 * 2. In-memory cache
 * 3. IndexedDB offline cache (previously downloaded custom characters)
 * 4. Network fetch from jsDelivr CDN, then persisted immediately to IndexedDB for 100% offline use
 */
export async function loadCharacterStrokeData(char: string): Promise<CharacterJson> {
  const bundled = BUILTIN_STROKE_DATA[char];
  if (bundled) return bundled;

  const mem = memoryCache.get(char);
  if (mem) return mem;

  const existing = inFlight.get(char);
  if (existing) return existing;

  const promise = (async () => {
    const cached = await loadCachedCharData<CharacterJson>(char);
    if (cached) {
      memoryCache.set(char, cached);
      return cached;
    }

    const res = await fetch(`${CDN_BASE}/${encodeURIComponent(char)}.json`);
    if (!res.ok) {
      throw new Error(`Stroke data unavailable for "${char}" (HTTP ${res.status})`);
    }
    const json = (await res.json()) as CharacterJson;
    memoryCache.set(char, json);
    await saveCachedCharData(char, json);
    return json;
  })();

  inFlight.set(char, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(char);
  }
}

export interface PrefetchSummary {
  totalUnique: number;
  alreadyCached: number;
  downloaded: number;
  failed: number;
}

/**
 * Prefetch and persist stroke-order JSON into IndexedDB for every unique Hanzi
 * character in a lesson (skipping characters already bundled or cached).
 */
export async function prefetchLessonStrokeData(
  cells: CharCell[],
  onProgress?: (done: number, totalToDownload: number) => void,
): Promise<PrefetchSummary> {
  const uniqueChars = Array.from(
    new Set(cells.filter((c) => !c.isPunctuation).map((c) => c.char)),
  );

  const missing: string[] = [];
  let alreadyCached = 0;

  for (const ch of uniqueChars) {
    if (BUILTIN_STROKE_DATA[ch] || memoryCache.has(ch)) {
      alreadyCached++;
      continue;
    }
    const cached = await loadCachedCharData<CharacterJson>(ch);
    if (cached) {
      memoryCache.set(ch, cached);
      alreadyCached++;
    } else {
      missing.push(ch);
    }
  }

  if (missing.length === 0) {
    return {
      totalUnique: uniqueChars.length,
      alreadyCached,
      downloaded: 0,
      failed: 0,
    };
  }

  let downloaded = 0;
  let failed = 0;
  let cursor = 0;
  const concurrency = 6;

  onProgress?.(0, missing.length);

  const worker = async () => {
    while (cursor < missing.length) {
      const ch = missing[cursor++];
      try {
        await loadCharacterStrokeData(ch);
        downloaded++;
      } catch {
        failed++;
      }
      onProgress?.(downloaded + failed, missing.length);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, missing.length) }, () => worker()),
  );

  return {
    totalUnique: uniqueChars.length,
    alreadyCached,
    downloaded,
    failed,
  };
}
