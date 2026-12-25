import type { Block } from './types.js';

export interface PageCheck {
  /** Numbers on the original page that the simplified page no longer has. */
  missingNumbers: string[];
  /** Numbers on the simplified page that were not on the original. */
  addedNumbers: string[];
  wordsPerSentenceBefore: number;
  wordsPerSentenceAfter: number;
}

/**
 * A quick automatic check. It cannot tell whether a page is right, only whether it needs a closer
 * look. It reads digits only, so "three" written for "3" is reported as missing.
 */
export function checkPage(source: string, blocks: Block[]): PageCheck {
  const after = blocks.map((b) => b.text).join('\n');
  const before = numbersIn(source);
  const now = numbersIn(after);
  return {
    missingNumbers: [...before].filter((n) => !now.has(n)),
    addedNumbers: [...now].filter((n) => !before.has(n)),
    wordsPerSentenceBefore: wordsPerSentence(source),
    wordsPerSentenceAfter: wordsPerSentence(after),
  };
}

function numbersIn(text: string): Set<string> {
  const found = text.match(/\d+(?:[.,]\d+)*/g) ?? [];
  return new Set(found.map((n) => n.replace(/,(?=\d{3}\b)/g, '')));
}

function wordsPerSentence(text: string): number {
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim().split(/\s+/).filter(Boolean).length)
    .filter((words) => words > 0);
  if (!sentences.length) return 0;
  return Math.round((sentences.reduce((a, b) => a + b, 0) / sentences.length) * 10) / 10;
}
