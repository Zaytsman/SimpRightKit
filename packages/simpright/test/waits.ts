// The waits between a download's tries, for the tests that make one fail.

import type { TestContext } from 'node:test';

/** Makes every wait in `t` end at once; returns the lengths asked for, as they come. */
export function skipWaits(t: TestContext): number[] {
  const waits: number[] = [];
  t.mock.method(globalThis, 'setTimeout', ((done: () => void, ms: number) => {
    waits.push(ms);
    setImmediate(done);
  }) as typeof setTimeout);
  return waits;
}
