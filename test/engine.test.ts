import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPage, EasyRead, MemoryStore, OfflineModel, toHtml, type TextModel } from '../src/index.js';
import { isClaimable, orderPagesForWork } from '../src/page-order.js';
import { parseBlocks } from '../src/parse.js';
import { splitText } from '../src/input.js';
import { buildSystemPrompt } from '../src/prompt.js';

const answer = (text: string) => JSON.stringify({ blocks: [{ type: 'paragraph', text }] });
const pageOf = (user: string) => user.replace(/<\/?page>/g, '').trim();

test('starts at the page being read, then goes forward, then back', () => {
  assert.deepEqual(orderPagesForWork([1, 2, 3, 4, 5, 6], 4), [4, 5, 6, 3, 2, 1]);
});

test('takes failed pages until attempts run out, and abandoned pages, but never finished ones', () => {
  assert.equal(isClaimable({ status: 'failed', attempts: 2, updatedAt: 0 }, 10, 3), true);
  assert.equal(isClaimable({ status: 'failed', attempts: 3, updatedAt: 0 }, 10, 3), false);
  assert.equal(isClaimable({ status: 'running', attempts: 1, updatedAt: 20 }, 10, 3), false);
  assert.equal(isClaimable({ status: 'running', attempts: 1, updatedAt: 5 }, 10, 3), true);
  assert.equal(isClaimable({ status: 'done', attempts: 1, updatedAt: 0 }, 10, 3), false);
});

test('does the page being read first', async () => {
  const order: string[] = [];
  const model: TextModel = { name: 't', complete: async ({ user }) => (order.push(pageOf(user)), answer('ok')) };
  await new EasyRead({ model, concurrency: 1 }).simplify('d', ['a', 'b', 'c'], { startAt: 2 });
  assert.deepEqual(order, ['b', 'c', 'a']);
});

test('several workers never do the same page twice', async () => {
  const seen: string[] = [];
  const model: TextModel = {
    name: 't',
    complete: async ({ user }) => {
      seen.push(pageOf(user));
      await new Promise((r) => setTimeout(r, 2));
      return answer('ok');
    },
  };
  const sources = Array.from({ length: 30 }, (_, i) => `p${i}`);
  const pages = await new EasyRead({ model, concurrency: 8 }).simplify('d', sources);
  assert.equal(seen.length, 30);
  assert.equal(new Set(seen).size, 30);
  assert.ok(pages.every((p) => p.status === 'done'));
});

test('one bad page is retried, reported once, and does not stop the others', async () => {
  let tries = 0;
  const reported: string[] = [];
  const model: TextModel = {
    name: 't',
    complete: async ({ user }) => {
      if (pageOf(user) === 'bad') { tries++; return 'not json'; }
      return answer('ok');
    },
  };
  const pages = await new EasyRead({ model, maxAttempts: 3 }).simplify('d', ['a', 'bad', 'c'], {
    onPage: (p) => reported.push(`${p.pageNumber}:${p.status}`),
  });
  assert.equal(tries, 3);
  assert.deepEqual(pages.map((p) => p.status), ['done', 'failed', 'done']);
  assert.deepEqual(reported.sort(), ['1:done', '2:failed', '3:done']);
});

test('a second run does not pay for finished pages again', async () => {
  let calls = 0;
  const model: TextModel = { name: 't', complete: async () => (calls++, answer('ok')) };
  const engine = new EasyRead({ model, store: new MemoryStore() });
  await engine.simplify('d', ['a', 'b']);
  await engine.simplify('d', ['a', 'b']);
  assert.equal(calls, 2);
});

test('a blank page never reaches the model', async () => {
  const model: TextModel = { name: 't', complete: async () => assert.fail('called') };
  const [page] = await new EasyRead({ model }).simplify('d', ['  \n ']);
  assert.equal(page?.status, 'done');
});

test('refuses a malformed answer', () => {
  assert.throws(() => parseBlocks('sorry'));
  assert.throws(() => parseBlocks('{"blocks":[]}'));
  assert.throws(() => parseBlocks('{"blocks":[{"type":"script","text":"x"}]}'));
  assert.equal(parseBlocks('```json\n{"blocks":[{"type":"bullet","text":" a "}]}\n```')[0]?.text, 'a');
});

test('finds numbers that were lost or made up', () => {
  const check = checkPage('It holds 1,200 litres at 0.04%.', [{ type: 'paragraph', text: 'It holds 1200 litres at 4%.' }]);
  assert.deepEqual(check.missingNumbers, ['0.04']);
  assert.deepEqual(check.addedNumbers, ['4']);
});

test('text on a page cannot become code in the web page', () => {
  const html = toHtml('<b>', [{ pageNumber: 1, source: '', status: 'done', attempts: 1, updatedAt: 0, blocks: [{ type: 'paragraph', text: '<script>alert(1)</script>' }] }]);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('<title>&lt;b&gt;</title>'));
});

test('the prompt carries the language, the reader and the summary', () => {
  const prompt = buildSystemPrompt({ language: 'Ijaw', audience: 'primary', summary: 'Plants' });
  assert.match(prompt, /Write in Ijaw/);
  assert.match(prompt, /aged 8 to 11/);
  assert.match(prompt, /Plants/);
});

test('the offline stand-in keeps the page it is given', async () => {
  const sources = splitText('Title\n\nOne fact. Two facts.\n- a point\n---\nNext page here.');
  const pages = await new EasyRead({ model: new OfflineModel() }).simplify('d', sources);
  assert.equal(pages.length, 2);
  assert.deepEqual(pages[0]?.blocks?.map((b) => b.type), ['headingTwo', 'paragraph', 'paragraph', 'bullet']);
});
