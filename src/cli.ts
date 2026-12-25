#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { checkPage, EasyRead, AnthropicModel, OfflineModel, OpenAICompatibleModel, readPages, toHtml } from './index.js';
import type { Audience, TextModel } from './index.js';

const HELP = `Usage: easy-read <file.pdf|file.txt> [options]

  --model offline              Try it with no key. Splits sentences only.
  --model anthropic:<name>     Needs ANTHROPIC_API_KEY.
  --model openai:<name>        Needs OPENAI_API_KEY. Set OPENAI_BASE_URL for a local model.
  --language <name>            Default: English
  --audience <level>           primary, secondary or university. Default: secondary
  --start <page>               The page to do first. Default: 1
  --at-once <number>           Pages done at the same time. Default: 4, or 1 for a local model
  --out <file.html>            Save as a web page. Without it, the text is printed.
`;

function pickModel(value: string): TextModel {
  const [provider, ...rest] = value.split(':');
  const model = rest.join(':');
  if (provider === 'offline') return new OfflineModel();
  if (!model) throw new Error(`Name the model, for example ${provider}:<name>.`);
  if (provider === 'anthropic') {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error('Set ANTHROPIC_API_KEY first.');
    return new AnthropicModel({ apiKey, model });
  }
  if (provider === 'openai') {
    const baseUrl = process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1';
    return new OpenAICompatibleModel({ baseUrl, model, apiKey: process.env.OPENAI_API_KEY });
  }
  throw new Error(`Unknown model: ${value}`);
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      model: { type: 'string', default: 'offline' },
      language: { type: 'string', default: 'English' },
      audience: { type: 'string', default: 'secondary' },
      start: { type: 'string', default: '1' },
      'at-once': { type: 'string' },
      out: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const file = positionals[0];
  if (values.help || !file) return void console.log(HELP);
  if (!['primary', 'secondary', 'university'].includes(values.audience!)) throw new Error('Unknown audience.');

  const model = pickModel(values.model!);
  const sources = await readPages(file);
  if (!sources.some((page) => page.trim())) throw new Error('No text found. Scanned pages need OCR first.');
  if (model.name === 'offline') console.error('Offline mode: sentences are split, nothing is simplified.');

  // A model on your own computer usually answers one page at a time.
  const local = /\/\/(localhost|127\.0\.0\.1|\[::1\])/.test(process.env.OPENAI_BASE_URL ?? '') && values.model!.startsWith('openai:');
  const concurrency = Number(values['at-once']) || (local ? 1 : 4);
  const pages = await new EasyRead({ model, concurrency }).simplify(file, sources, {
    language: values.language,
    audience: values.audience as Audience,
    startAt: Number(values.start) || 1,
    onPage: (page) => console.error(`Page ${page.pageNumber} of ${sources.length}: ${page.status}${page.error ? ` (${page.error})` : ''}`),
  });

  for (const page of pages) {
    const { missingNumbers, addedNumbers } = checkPage(page.source, page.blocks ?? []);
    if (page.status === 'done' && missingNumbers.length) console.error(`Check page ${page.pageNumber}. Missing numbers: ${missingNumbers.join(', ')}`);
    if (page.status === 'done' && addedNumbers.length) console.error(`Check page ${page.pageNumber}. New numbers: ${addedNumbers.join(', ')}`);
  }

  if (values.out) {
    await writeFile(values.out, toHtml(basename(file), pages));
    console.error(`Saved ${values.out}`);
  } else {
    for (const page of pages) console.log(`\n# Page ${page.pageNumber}\n${(page.blocks ?? []).map((b) => (b.type === 'bullet' ? `- ${b.text}` : b.text)).join('\n')}`);
  }
  if (pages.some((page) => page.status !== 'done')) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
