import type { PageRecord } from './types.js';

/** Work order: the page being read first, then the pages after it, then the ones before it. */
export function orderPagesForWork(pageNumbers: number[], startAt: number): number[] {
  const after = pageNumbers.filter((p) => p >= startAt).sort((a, b) => a - b);
  const before = pageNumbers.filter((p) => p < startAt).sort((a, b) => b - a);
  return [...after, ...before];
}

type PageState = Pick<PageRecord, 'status' | 'attempts' | 'updatedAt'>;

/** A page a worker may take: pending, failed with attempts left, or abandoned mid-run. */
export function isClaimable(page: PageState, staleBefore: number, maxAttempts: number): boolean {
  if (page.status === 'pending') return true;
  if (page.status === 'done' || page.attempts >= maxAttempts) return false;
  if (page.status === 'failed') return true;
  return page.updatedAt < staleBefore;
}
