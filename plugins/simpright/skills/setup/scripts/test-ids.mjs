// Prints the test-id attributes that an app's start page uses, the most used first, for the setup's summary. Read-only:
// it opens the page once, logged out, in the project's own Chromium. From the project's root: node test-ids.mjs <url>

import { createRequire } from 'node:module';
import path from 'node:path';

const ATTRIBUTES = ['data-testid', 'data-test', 'data-test-id', 'data-qa', 'data-qa-id', 'data-cy', 'data-e2e', 'data-pw', 'data-automation-id'];
const SELECTOR = ATTRIBUTES.map((name) => `[${name}]`).join(',');

const url = process.argv[2] ?? '';
if (!/^https?:\/\//.test(url)) {
  console.error('Usage: node test-ids.mjs <the start page, https://...>');
  process.exit(2);
}

let browser;
try {
  const { chromium } = createRequire(path.join(process.cwd(), 'package.json'))('@playwright/test');
  browser = await chromium.launch();
  const page = await browser.newPage();
  const response = await page.goto(url, { waitUntil: 'load', timeout: 30_000 });
  if (response && !response.ok()) throw new Error(`the page answered ${response.status()}`);
  // An app that draws its page with scripts: wait for a first test id, then for the page to go quiet, each for a while only.
  await page.waitForSelector(SELECTOR, { state: 'attached', timeout: 10_000 }).catch(() => undefined);
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => undefined);
  const counts = await page.evaluate((names) => names.map((name) => ({ name, count: document.querySelectorAll(`[${name}]`).length })), ATTRIBUTES);
  const found = counts.filter(({ count }) => count > 0).sort((a, b) => b.count - a.count);
  // The address without its query: a login page's can hold a token.
  const { origin, pathname } = new URL(page.url());
  console.log(`${origin}${pathname}: ${found.length > 0 ? found.map(({ name, count }) => `${name} on ${count} element(s)`).join(', ') : 'no test ids'}`);
} catch (error) {
  console.log(`Not checked: ${String(error.message).split('\n')[0]}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
