import { pinyin } from 'pinyin-pro';
import type { CharCell } from '../types';

const HANZI_REGEX = /[\u3400-\u9FFF\uF900-\uFAFF]/;

const PHRASE_OVERRIDES: Array<{ pattern: RegExp; fixes: Record<number, string> }> = [
  { pattern: /长得/g, fixes: { 0: 'zhǎng', 1: 'de' } },
  { pattern: /着急/g, fixes: { 0: 'zháo', 1: 'jí' } },
  { pattern: /起得/g, fixes: { 1: 'de' } },
  { pattern: /学得/g, fixes: { 1: 'de' } },
  { pattern: /说得/g, fixes: { 1: 'de' } },
  { pattern: /过得/g, fixes: { 1: 'de' } },
  { pattern: /跑得/g, fixes: { 1: 'de' } },
  { pattern: /写得/g, fixes: { 1: 'de' } },
  { pattern: /吃得/g, fixes: { 1: 'de' } },
  { pattern: /做得/g, fixes: { 1: 'de' } },
];

export function isHanzi(char: string): boolean {
  return HANZI_REGEX.test(char);
}

/**
 * Convert a pasted Chinese passage into CharCell[] with accurate per-character Pinyin.
 * Strips whitespace/newlines so characters flow cleanly into the tracing grid.
 */
export function parsePassageToCells(rawText: string): CharCell[] {
  // Normalize whitespace: remove spaces, tabs, line breaks, and zero-width chars
  const cleaned = rawText.replace(/[\s\u200B-\u200D\uFEFF]+/g, '');
  if (!cleaned) return [];

  const allInfo = pinyin(cleaned, { type: 'all' });
  const cells: CharCell[] = allInfo.map((item) => {
    const ch = item.origin;
    const hanzi = isHanzi(ch);
    return {
      char: ch,
      pinyin: hanzi ? item.pinyin : '',
      isPunctuation: !hanzi,
    };
  });

  // Apply common conversational phrase overrides (e.g. 长得 -> zhǎng de, 着急 -> zháo jí)
  for (const { pattern, fixes } of PHRASE_OVERRIDES) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(cleaned)) !== null) {
      for (const [offsetStr, py] of Object.entries(fixes)) {
        const idx = match.index + Number(offsetStr);
        if (cells[idx] && !cells[idx].isPunctuation) {
          cells[idx].pinyin = py;
        }
      }
    }
  }

  return cells;
}

export function countHanziCells(cells: CharCell[]): number {
  let count = 0;
  for (const c of cells) {
    if (!c.isPunctuation) count++;
  }
  return count;
}
