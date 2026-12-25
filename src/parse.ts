import type { Block } from './types.js';

const TYPES = new Set(['headingOne', 'headingTwo', 'paragraph', 'bullet']);

/** Reads the model's answer. Throws on anything malformed, so a bad page is retried, not shown. */
export function parseBlocks(answer: string): Block[] {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The model did not answer with JSON.');
  const parsed: unknown = JSON.parse(answer.slice(start, end + 1));
  const blocks = (parsed as { blocks?: unknown }).blocks;
  if (!Array.isArray(blocks) || blocks.length === 0) throw new Error('The answer has no blocks.');
  return blocks.map((block: { type?: unknown; text?: unknown }, index) => {
    if (typeof block?.type !== 'string' || !TYPES.has(block.type)) {
      throw new Error(`Block ${index + 1} has an unknown type.`);
    }
    if (typeof block.text !== 'string' || !block.text.trim()) {
      throw new Error(`Block ${index + 1} has no text.`);
    }
    return { type: block.type as Block['type'], text: block.text.trim() };
  });
}
