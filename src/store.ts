import { isClaimable } from './page-order.js';
import type { Block, PageRecord } from './types.js';

/**
 * Where pages are kept while they are worked on. Back it with a database and a half-finished
 * document carries on after a restart, and two workers never simplify the same page twice.
 */
export interface PageStore {
  /** Saves each page's text once. Pages that already exist are left alone. */
  create(documentId: string, sources: string[]): Promise<void>;
  list(documentId: string): Promise<PageRecord[]>;
  /** Takes a page for one worker. Must be atomic. Returns false if another worker has it. */
  claim(documentId: string, pageNumber: number, staleBefore: number, maxAttempts: number): Promise<boolean>;
  complete(documentId: string, pageNumber: number, blocks: Block[]): Promise<void>;
  fail(documentId: string, pageNumber: number, error: string): Promise<void>;
}

/** Keeps everything in memory. Good for scripts and tests. */
export class MemoryStore implements PageStore {
  private readonly documents = new Map<string, Map<number, PageRecord>>();

  async create(documentId: string, sources: string[]) {
    const pages = this.documents.get(documentId) ?? new Map<number, PageRecord>();
    sources.forEach((source, index) => {
      const pageNumber = index + 1;
      if (!pages.has(pageNumber)) {
        pages.set(pageNumber, { pageNumber, source, status: 'pending', attempts: 0, updatedAt: Date.now() });
      }
    });
    this.documents.set(documentId, pages);
  }

  async list(documentId: string) {
    return [...(this.documents.get(documentId)?.values() ?? [])]
      .sort((a, b) => a.pageNumber - b.pageNumber)
      .map((page) => ({ ...page }));
  }

  async claim(documentId: string, pageNumber: number, staleBefore: number, maxAttempts: number) {
    const page = this.documents.get(documentId)?.get(pageNumber);
    if (!page || !isClaimable(page, staleBefore, maxAttempts)) return false;
    page.status = 'running';
    page.attempts += 1;
    page.updatedAt = Date.now();
    return true;
  }

  async complete(documentId: string, pageNumber: number, blocks: Block[]) {
    this.update(documentId, pageNumber, { status: 'done', blocks, error: undefined });
  }

  async fail(documentId: string, pageNumber: number, error: string) {
    this.update(documentId, pageNumber, { status: 'failed', error });
  }

  private update(documentId: string, pageNumber: number, change: Partial<PageRecord>) {
    const page = this.documents.get(documentId)?.get(pageNumber);
    if (page) Object.assign(page, change, { updatedAt: Date.now() });
  }
}
