import { isClaimable, orderPagesForWork } from './page-order.js';
import { parseBlocks } from './parse.js';
import { buildSystemPrompt, buildUserPrompt } from './prompt.js';
import { MemoryStore, type PageStore } from './store.js';
import type { PageRecord, SimplifyOptions, TextModel } from './types.js';

export interface EngineOptions {
  model: TextModel;
  store?: PageStore;
  /** Pages simplified at the same time for one document. */
  concurrency?: number;
  maxAttempts?: number;
  /** A page "running" for longer than this was left behind by a worker that stopped. */
  staleAfterMs?: number;
}

export interface RunOptions extends SimplifyOptions {
  /** The page the reader is looking at. It is done first. */
  startAt?: number;
  /** Called as soon as a page is finished, or has failed for good. */
  onPage?: (page: PageRecord) => void;
}

/**
 * Simplifies a document one page at a time.
 *
 * The page being read is done first, and each page is saved as soon as it is ready, so a reader
 * can start on page 1 while page 40 is still being written. One bad page never spoils the rest.
 */
export class EasyRead {
  private readonly model: TextModel;
  private readonly store: PageStore;
  private readonly concurrency: number;
  private readonly maxAttempts: number;
  private readonly staleAfterMs: number;

  constructor(options: EngineOptions) {
    this.model = options.model;
    this.store = options.store ?? new MemoryStore();
    this.concurrency = Math.max(1, options.concurrency ?? 4);
    this.maxAttempts = Math.max(1, options.maxAttempts ?? 3);
    this.staleAfterMs = options.staleAfterMs ?? 15 * 60_000;
  }

  /** Simplifies every page that is not done yet, then returns all of them in order. */
  async simplify(documentId: string, pages: string[], options: RunOptions = {}): Promise<PageRecord[]> {
    await this.store.create(documentId, pages);
    const system = buildSystemPrompt(options);
    await Promise.all(
      Array.from({ length: this.concurrency }, () => this.work(documentId, system, options)),
    );
    return this.store.list(documentId);
  }

  private async work(documentId: string, system: string, options: RunOptions) {
    for (;;) {
      const page = await this.claimNext(documentId, options.startAt ?? 1);
      if (!page) return;
      try {
        // A page without text (a picture, a blank page) does not need the model.
        const blocks = page.source.trim()
          ? parseBlocks(await this.model.complete({ system, user: buildUserPrompt(page.source) }))
          : [];
        await this.store.complete(documentId, page.pageNumber, blocks);
      } catch (error) {
        await this.store.fail(documentId, page.pageNumber, error instanceof Error ? error.message : String(error));
      }
      const saved = (await this.store.list(documentId)).find((p) => p.pageNumber === page.pageNumber);
      if (saved && (saved.status === 'done' || saved.attempts >= this.maxAttempts)) options.onPage?.(saved);
    }
  }

  private async claimNext(documentId: string, startAt: number): Promise<PageRecord | null> {
    const staleBefore = Date.now() - this.staleAfterMs;
    const free = new Map(
      (await this.store.list(documentId))
        .filter((page) => isClaimable(page, staleBefore, this.maxAttempts))
        .map((page) => [page.pageNumber, page]),
    );
    for (const pageNumber of orderPagesForWork([...free.keys()], startAt)) {
      if (await this.store.claim(documentId, pageNumber, staleBefore, this.maxAttempts)) {
        return free.get(pageNumber) ?? null;
      }
    }
    return null;
  }
}
