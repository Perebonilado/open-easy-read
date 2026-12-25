import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { EasyRead, OpenAICompatibleModel } from '../src/index.js';

/** A small local server that answers in the OpenAI chat format. */
async function withServer(status: number, reply: unknown, run: (url: string, seen: any[]) => Promise<void>) {
  const seen: any[] = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      seen.push({ url: request.url, auth: request.headers.authorization, body: JSON.parse(body) });
      response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(reply));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`, seen);
  } finally {
    server.close();
  }
}

test('talks to a server that speaks the OpenAI chat format', async () => {
  const content = '{"blocks":[{"type":"paragraph","text":"Plants make food."}]}';
  await withServer(200, { choices: [{ message: { content } }] }, async (baseUrl, seen) => {
    const model = new OpenAICompatibleModel({ baseUrl, model: 'local', apiKey: 'k' });
    const [page] = await new EasyRead({ model }).simplify('d', ['Autotrophs synthesise glucose.']);
    assert.equal(page?.blocks?.[0]?.text, 'Plants make food.');
    assert.equal(seen[0].url, '/v1/chat/completions');
    assert.equal(seen[0].auth, 'Bearer k');
    assert.match(seen[0].body.messages[1].content, /Autotrophs/);
  });
});

test('an error from the server never repeats the page', async () => {
  await withServer(500, { echo: 'secret page' }, async (baseUrl) => {
    const model = new OpenAICompatibleModel({ baseUrl, model: 'local' });
    const [page] = await new EasyRead({ model, maxAttempts: 1 }).simplify('d', ['secret page']);
    assert.equal(page?.status, 'failed');
    assert.ok(!page?.error?.includes('secret'));
  });
});

test('gives up when the server takes longer than the limit', async () => {
  const server = createServer(() => {});
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
  const model = new OpenAICompatibleModel({ baseUrl, model: 'slow', timeoutMs: 50 });
  const [page] = await new EasyRead({ model, maxAttempts: 1 }).simplify('d', ['a page']);
  server.closeAllConnections();
  server.close();
  assert.equal(page?.status, 'failed');
});
