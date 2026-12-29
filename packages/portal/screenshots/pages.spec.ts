// The portal's pages with the sample's data: what each page says (checked on every system) and how it looks (compared
// with the baselines). The pages load nothing from outside their site: a request that leaves it fails the test.

import { expect, test, type Page } from '@playwright/test';
import { parse } from 'yaml';
import { sampleProject } from '../../../test/helpers.ts';
import { addScenario } from '../../scenarios/src/add.ts';

const SAMPLE = 'http://127.0.0.1:4183';
const API_ONLY = 'http://127.0.0.1:4184';
const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };
/** How each page is compared: dark at both widths, and light at one (the theme changes colors, not the layout). */
const LOOKS = [
  { name: 'desktop', viewport: DESKTOP, colorScheme: 'dark' },
  { name: 'phone', viewport: PHONE, colorScheme: 'dark' },
  { name: 'desktop-light', viewport: DESKTOP, colorScheme: 'light' },
] as const;

/** The addresses outside the sites that the test's page asked for. */
let outside: string[] = [];

test.beforeEach(async ({ page }) => {
  outside = [];
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:418[34]\/)/, (route) => {
    outside.push(route.request().url());
    return route.abort();
  });
});

test.afterEach(() => {
  expect(outside, 'Requests that leave the site').toEqual([]);
});

for (const folder of ['', 'test-cases/', 'submit-scenario/', 'bugs/', 'runs-schedule/']) {
  test(`the portal's own fonts load on /${folder}`, async ({ page }) => {
    await page.goto(`${SAMPLE}/${folder}`);
    await expect(page.getByRole('heading', { level: 1 }), "The page's title").toBeVisible();
    const loaded = () =>
      page.evaluate(() => {
        const { fonts } = (globalThis as unknown as { document: { fonts: Iterable<{ family: string; status: string }> } }).document;
        return [...fonts].filter((font) => font.status === 'loaded').map((font) => font.family.replaceAll('"', ''));
      });
    await expect.poll(loaded, 'IBM Plex Sans comes from portal-assets/').toContain('IBM Plex Sans');
  });
}

/** A title that is one long word, as a repository's name can be. */
const LONG_TITLE = 'AutomatedTestsOfTheSampleShopAndItsApi';

for (const folder of ['', 'test-cases/', 'submit-scenario/', 'bugs/', 'runs-schedule/']) {
  for (const [where, viewport] of [['desktop', DESKTOP], ['phone', PHONE]] as const) {
    test(`a long title wraps on /${folder} (${where})`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(`${SAMPLE}/${folder}`);
      const title = page.locator('#brand-name');
      await expect(title, "The sample's title, once the page has filled it in").not.toBeEmpty();
      // Put into the page itself: most pages have the portal's title built in.
      await title.evaluate((name, text) => {
        (name as unknown as { textContent: string }).textContent = text;
      }, LONG_TITLE);
      // The brand's side panel, or the page where it has none: neither may scroll sideways because of the title.
      const overflow = await title.evaluate((name) => {
        interface Box { scrollWidth: number; clientWidth: number }
        const { document } = globalThis as unknown as { document: { documentElement: Box } };
        const panel = (name as unknown as { closest(selector: string): Box | null }).closest('aside');
        return [document.documentElement, ...(panel ? [panel] : [])].map((box) => box.scrollWidth - box.clientWidth);
      });
      expect(Math.max(...overflow), 'How far the title runs out, in px').toBe(0);
    });
  }
}

/** The theme the page shows. */
const themeOf = (page: Page) => page.locator('html').getAttribute('data-theme');
const switchTo = (page: Page, theme: 'light' | 'dark') => page.getByRole('button', { name: `Switch to the ${theme} theme` });

test.describe('the theme', () => {
  for (const folder of ['', 'test-cases/', 'submit-scenario/', 'bugs/', 'runs-schedule/']) {
    test(`follows the system on /${folder}, until the reader switches`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto(`${SAMPLE}/${folder}`);
      expect(await themeOf(page), "A light system's theme").toBe('light');
      await page.emulateMedia({ colorScheme: 'dark' });
      await expect(page.locator('html'), 'The system went dark, and the open page with it').toHaveAttribute('data-theme', 'dark');
      await switchTo(page, 'light').click();
      await expect(switchTo(page, 'dark'), 'The switch leads back').toBeVisible();
      expect(await page.evaluate(() => (globalThis as any).getComputedStyle((globalThis as any).document.body).backgroundColor), "The light theme's background").toBe('rgb(246, 248, 250)');
    });
  }

  test("holds the reader's choice on the next page, in an open tab, and on the way back", async ({ page, context }) => {
    const tab = await context.newPage();
    for (const open of [page, tab]) await open.emulateMedia({ colorScheme: 'dark' });
    await tab.goto(`${SAMPLE}/bugs/`);
    await page.goto(SAMPLE);
    await switchTo(page, 'light').click();
    await expect(tab.locator('html'), 'The tab that was open').toHaveAttribute('data-theme', 'light');
    await page.goto(`${SAMPLE}/test-cases/`);
    expect(await themeOf(page), 'The next page').toBe('light');
    await switchTo(page, 'dark').click();
    await page.goBack();
    await expect(page.locator('html'), 'The page before it').toHaveAttribute('data-theme', 'dark');
  });

  test("follows the system again once the reader is back at its theme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(SAMPLE);
    await switchTo(page, 'light').click();
    await switchTo(page, 'dark').click();
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('switches in a browser that keeps no storage', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(globalThis, 'localStorage', { get: () => { throw new Error('no storage'); } }));
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(SAMPLE);
    await switchTo(page, 'light').click();
    expect(await themeOf(page)).toBe('light');
  });

  test("draws the open charts again in the theme's colors", async ({ page }) => {
    /** The duration chart's line and axis colors, and its width. */
    const chart = () =>
      page.locator('#uiDurationChart').evaluate((canvas) => {
        const drawn = (globalThis as any).Chart.getChart(canvas);
        return { line: drawn.data.datasets[0].borderColor, axis: drawn.options.scales.x.ticks.color, visible: drawn.width > 100 };
      });
    await page.emulateMedia({ colorScheme: 'dark' });
    await openUiTrends(page);
    await expect.poll(() => uiChartsAnimate(page), { message: 'Both charts drawn' }).toEqual([false, false]);
    expect(await chart()).toEqual({ line: '#58a6ff', axis: '#9198a1', visible: true });
    await switchTo(page, 'light').click();
    expect(await chart()).toEqual({ line: '#0860ca', axis: '#59636e', visible: true });
    // Closed, switched, and opened again: the charts are drawn at their size.
    const trends = page.locator('button[data-trends="ui"]');
    await trends.click();
    await switchTo(page, 'dark').click();
    await trends.click();
    await expect.poll(chart, 'After a switch while the trends were closed').toEqual({ line: '#58a6ff', axis: '#9198a1', visible: true });
  });
});

/** The dashboard, once its regressions' status and the run history have loaded. */
async function openDashboard(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('#api-status'), "The API regression's status").toHaveClass(/healthy/);
  await expect(page.locator('#history-list .run-empty'), 'The run history has loaded').toHaveCount(0);
}

/** The dashboard with the UI regression's trends open. */
async function openUiTrends(page: Page) {
  await openDashboard(page, SAMPLE);
  await page.locator('button[data-trends="ui"]').click();
  await expect(page.locator('#ui-charts canvas').first(), 'A trend chart').toBeVisible();
}

/** For each chart of the UI trends: null until Chart.js has drawn it, then whether it animates. */
function uiChartsAnimate(page: Page) {
  return page.locator('#ui-charts canvas').evaluateAll((canvases) => {
    const chartJs = (globalThis as unknown as { Chart?: { getChart(canvas: unknown): { options: { animation: unknown } } | undefined } }).Chart;
    return canvases.map((canvas) => {
      const chart = chartJs?.getChart(canvas);
      return chart ? chart.options.animation !== false : null;
    });
  });
}

test.describe('the dashboard', () => {
  test('names its layers and shows a card per regression', async ({ page }) => {
    await openDashboard(page, SAMPLE);
    await expect(page.locator('.status-row'), 'Two cards (no coverage) share the row').toHaveClass(/\bcards-2\b/);
    await expect(page.locator('#ui-status .text'), "The UI regression's latest run").toHaveText('Healthy');
    await expect(page.getByRole('heading', { name: 'Sample Shop' }).or(page.getByText('SimpRight Kit demo')).first(), 'The brand').toBeVisible();
    await expect(page.locator('#knownIssuesBody tr'), 'One row per known issue').toHaveCount(2);
    const navigate = page.getByRole('navigation', { name: 'Navigate' });
    await expect(navigate.getByRole('link', { name: 'Start a test run' }), "The repository's workflows").toHaveAttribute('href', 'https://github.com/Zaytsman/SimpRightKit/actions');
    await expect(navigate.getByRole('link', { name: 'Runs Schedule' }), "The schedule's page").toHaveAttribute('href', 'runs-schedule/');
    await expect(page.locator('[data-repo-link="wiki"]'), 'No wiki link: the sample publishes none').toBeHidden();
    await expect(page.locator('.actions').getByRole('link'), 'One button per page, whatever the layers').toHaveText(['Test Cases', 'Submit Scenario', 'Bugs']);
  });

  test('links only the pages the site has', async ({ page }) => {
    await page.route(`${SAMPLE}/portal.json`, async (route) => {
      const portal = (await (await route.fetch()).json()) as Record<string, unknown>;
      await route.fulfill({ json: { ...portal, testCases: false, submitScenario: false, bugs: false } });
    });
    await openDashboard(page, SAMPLE);
    await expect(page.locator('.actions').getByRole('link'), 'No pages to link').toHaveCount(0);
  });

  test('links and loads only the runs that have a report, and the coverage only when the site has it', async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (request) => requested.push(new URL(request.url()).pathname));
    // As on a site where Custom UI hasn't run yet: portal.json says so (the sample site has no coverage either).
    await page.route(`${SAMPLE}/portal.json`, async (route) => {
      const portal = (await (await route.fetch()).json()) as { runs: { id: string; published?: boolean }[] };
      await route.fulfill({ json: { ...portal, runs: portal.runs.map((run) => (run.id === 'custom-ui' ? { ...run, published: false } : run)) } });
    });
    await page.goto(SAMPLE);
    await expect(page.locator('#api-status'), "The API regression's status").toHaveClass(/healthy/);
    await expect(page.locator('#history-list .run-empty'), 'Only the run without a report has no history').toHaveText(['No runs published yet']);
    await expect(page.locator('[data-no-report="custom-ui"]'), 'Custom UI is listed, without a link').toContainText('Custom UI');
    await expect(page.locator('#latest-reports a[href="latest/custom-ui/"]'), "No link to a report that isn't there").toHaveCount(0);
    await expect(page.locator('#latest-reports a[href="latest/smoke/"]'), 'A run with a report keeps its link').toHaveCount(1);
    expect(requested, 'No request for the history of a run without a report').not.toContain('/custom-ui-history.json');
    expect(requested, "No request for coverage totals the site doesn't have").not.toContain('/latest/api-coverage/totals.json');
  });

  /** Serves `family`'s history with its newest run's stats changed by `change`. */
  const withNewestRun = (page: Page, family: string, change: (stats: Record<string, number>) => Record<string, number>) =>
    page.route(`${SAMPLE}/${family}-history.json`, async (route) => {
      const history = (await (await route.fetch()).json()) as { runs: { stats: Record<string, number> }[] };
      const [newest, ...older] = history.runs;
      await route.fulfill({ json: { ...history, runs: [{ ...newest, stats: change(newest!.stats) }, ...older] } });
    });

  test('counts a regression at its threshold as healthy, so 0% means healthy only without failures', async ({ page }) => {
    await page.route(`${SAMPLE}/portal.json`, async (route) => {
      const portal = (await (await route.fetch()).json()) as Record<string, unknown>;
      await route.fulfill({ json: { ...portal, healthThreshold: { ui: 0, api: 0 } } });
    });
    // The sample's newest regressions have no failures; the UI one gets one.
    await withNewestRun(page, 'ui-regression', (stats) => ({ ...stats, expected: stats.expected! - 1, unexpected: 1 }));
    await page.goto(SAMPLE);
    await expect(page.locator('#api-status'), 'No failures, at 0%: healthy').toHaveClass(/\bhealthy\b/);
    await expect(page.locator('#api-status .text'), "The API regression's status").toHaveText('Healthy');
    await expect(page.locator('#ui-status'), 'One failure, at 0%: unhealthy').toHaveClass(/\bunhealthy\b/);
  });

  test('shows a run without tests grey, and a regression without tests as neither healthy nor unhealthy', async ({ page }) => {
    // As after a run whose grep matched no test: it passed with a warning, and its summary counts none.
    const none = (stats: Record<string, number>) => ({ ...stats, expected: 0, unexpected: 0, flaky: 0, skipped: 0 });
    await withNewestRun(page, 'smoke', none);
    await withNewestRun(page, 'api-regression', none);
    await page.goto(SAMPLE);
    const newestSmoke = page.locator('#history-smoke-strip span').last();
    await expect(newestSmoke, "Smoke's newest run in the history").toHaveAttribute('title', 'run-4: No tests');
    await expect(newestSmoke, 'Its square is grey').not.toHaveClass(/good|bad/);
    await expect(page.locator('#history-smoke-list .run-result').first(), "Its result in the list").toHaveText('No tests');
    await expect(page.locator('[data-family-dot="smoke"]'), "Smoke's dot in Latest reports").toHaveAttribute('title', 'Latest run: No tests');
    await expect(page.locator('[data-family-dot="smoke"]'), 'The dot is grey').not.toHaveClass(/good|bad/);
    await expect(page.locator('#api-status .text'), "The API regression's status").toHaveText('No tests');
    await expect(page.locator('#api-status'), 'Neither healthy nor unhealthy').not.toHaveClass(/healthy/);
    await expect(page.locator('[data-family-dot="api-regression"]'), "The API regression's dot").toHaveAttribute('title', 'Latest run: No tests');
  });

  for (const { name, viewport, colorScheme } of LOOKS) {
    test(`looks the same (${name})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);
      await openDashboard(page, SAMPLE);
      await expect(page).toHaveScreenshot(`dashboard-${name}.png`, { fullPage: true });
    });
  }

  test('animates its trend charts, unless the reader asks for reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openUiTrends(page);
    await expect.poll(() => uiChartsAnimate(page), { message: 'Both charts animate' }).toEqual([true, true]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openUiTrends(page);
    await expect.poll(() => uiChartsAnimate(page), { message: 'Neither chart animates under reduced motion' }).toEqual([false, false]);
  });

  test("draws the runs' durations in minutes, and says each as the cards do", async ({ page }) => {
    const minutes = (stats: Record<string, number>) => ({ ...stats, duration: 150_000 });
    await withNewestRun(page, 'ui-regression', minutes);
    await openUiTrends(page);
    await expect.poll(() => uiChartsAnimate(page), { message: 'Both charts drawn' }).toEqual([false, false]);
    const chart = await page.locator('#uiDurationChart').evaluate((canvas) => {
      const { data, options } = (globalThis as unknown as { Chart: { getChart(canvas: unknown): any } }).Chart.getChart(canvas);
      const newest = data.datasets[0].data.length - 1;
      return { axis: options.scales.y.title.text, label: data.datasets[0].label, value: data.datasets[0].data[newest], tooltip: options.plugins.tooltip.callbacks.label({ dataIndex: newest }) };
    });
    expect(chart).toEqual({ axis: 'minutes', label: 'Duration (minutes)', value: 2.5, tooltip: 'Duration: 2.50m' });
    await expect(page.locator('#ui-duration'), "The card's duration").toHaveText('2.50m');
  });

  for (const [colorScheme, file] of [['dark', 'dashboard-ui-trends.png'], ['light', 'dashboard-ui-trends-light.png']] as const) {
    test(`looks the same with the UI trends open (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await openUiTrends(page);
      await expect.poll(() => uiChartsAnimate(page), { message: 'Both charts drawn, without animation (the config asks for reduced motion)' }).toEqual([false, false]);
      await expect(page.locator('#ui-trends')).toHaveScreenshot(file);
    });
  }
});

test.describe("an API-only project's dashboard", () => {
  test('names only its layer, with one card and no empty slot', async ({ page }) => {
    await openDashboard(page, API_ONLY);
    await expect(page.locator('.status-row'), 'The one card fills the row').toHaveClass(/\bcards-1\b/);
    await expect(page.locator('[data-layer="ui"]').first(), 'The UI card').toBeHidden();
    await expect(page.locator('[data-bugs]'), 'No Bugs page link').toBeHidden();
  });

  test('looks the same (desktop)', async ({ page }) => {
    await openDashboard(page, API_ONLY);
    await expect(page).toHaveScreenshot('api-only-dashboard-desktop.png', { fullPage: true });
  });
});

/** The Test Cases page, open on the UI layer's first scenario. */
async function openTestCases(page: Page) {
  await page.goto(`${SAMPLE}/test-cases/`);
  await expect(page.getByRole('heading', { level: 2, name: 'Adding a product shows it in the cart' }), 'The first scenario').toBeVisible();
}

test.describe('the Test Cases page', () => {
  test("counts the layer's scenarios and links their files in the repository", async ({ page }) => {
    await openTestCases(page);
    await expect(page.getByRole('button', { name: '5 Total' }), 'The total').toBeVisible();
    await expect(page.getByRole('button', { name: 'Cart 2' }), 'An area with its count').toBeVisible();
    await expect(page.getByRole('link', { name: 'test-scenarios/ui/cart/add-to-cart.yml' }), "The scenario file's link").toHaveAttribute(
      'href',
      'https://github.com/Zaytsman/SimpRightKit/blob/main/examples/sample-project/test-scenarios/ui/cart/add-to-cart.yml',
    );
  });

  const layerLink = (page: Page, name: string) => page.getByRole('navigation', { name: 'Test case layers' }).getByRole('link', { name, exact: true });
  const firstApiScenario = (page: Page) => page.getByRole('heading', { level: 2, name: 'The product list returns products with a name and a price' });

  test('opens on UI, loads the API scenarios when the switch asks for them, and goes back to where the reader was', async ({ page }) => {
    const loaded: string[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith('/scenarios-data.js')) loaded.push(new URL(request.url()).pathname);
    });
    await openTestCases(page);
    await expect(layerLink(page, 'UI'), 'UI is the open layer').toHaveAttribute('aria-current', 'page');
    expect(loaded, "Only the open layer's data").toEqual(['/test-cases/ui/scenarios-data.js']);
    await page.keyboard.press('ArrowDown');
    const secondUiScenario = page.getByRole('heading', { level: 2, name: 'The cart badge counts the items added' });
    await expect(secondUiScenario, 'The second UI scenario').toBeVisible();

    await layerLink(page, 'API').click();
    await expect(firstApiScenario(page), 'The first API scenario').toBeVisible();
    await expect(layerLink(page, 'API'), 'API is the open layer').toHaveAttribute('aria-current', 'page');
    await expect(layerLink(page, 'UI'), "UI isn't").not.toHaveAttribute('aria-current');
    await expect(page, "The tab's title names the layer").toHaveTitle('Sample Shop - API Test Cases');

    await layerLink(page, 'UI').click();
    await expect(secondUiScenario, 'The UI scenario selected before').toBeVisible();
    expect(loaded, 'Each data file loads once').toEqual(['/test-cases/ui/scenarios-data.js', '/test-cases/api/scenarios-data.js']);
  });

  test('keeps the search and the status filter when the layer changes', async ({ page }) => {
    await openTestCases(page);
    await page.getByRole('group', { name: 'Filter by status' }).getByRole('button', { name: 'Known issue' }).click();
    await expect(page.locator('#showing-count'), 'The UI known issues').toHaveText('Showing 1 of 5 scenarios');
    await layerLink(page, 'API').click();
    await expect(page.getByRole('heading', { level: 2, name: 'A page past the last one returns an empty list' }), 'The API known issue').toBeVisible();
    await expect(page.locator('#showing-count'), 'The API known issues').toHaveText('Showing 1 of 5 scenarios');
    await page.getByRole('searchbox', { name: 'Search scenarios' }).fill('badge');
    await expect(page.locator('#showing-count'), 'No API scenario has the word').toHaveText('Showing 0 of 5 scenarios');
    await layerLink(page, 'UI').click();
    await expect(page.getByRole('heading', { level: 2, name: 'The cart badge counts the items added' }), 'The UI scenario that has it').toBeVisible();
  });

  test("opens a scenario's link in its layer, and the addresses of the layers' old pages", async ({ page }) => {
    const pastTheLast = page.getByRole('heading', { level: 2, name: 'A page past the last one returns an empty list' });
    await page.goto(`${SAMPLE}/test-cases/#scenario=API-0003`);
    await expect(pastTheLast, 'The linked API scenario').toBeVisible();
    await page.goto(`${SAMPLE}/test-cases/api/#scenario=API-0003`);
    await expect(page, 'The old link forwards with its scenario').toHaveURL(`${SAMPLE}/test-cases/#scenario=API-0003`);
    await expect(pastTheLast, 'The scenario the old link names').toBeVisible();
    await page.goto(`${SAMPLE}/test-cases/api/`);
    await expect(page, "The old page's address forwards to its layer").toHaveURL(`${SAMPLE}/test-cases/#layer=api`);
    await expect(firstApiScenario(page), 'The first API scenario').toBeVisible();
  });

  test('has no switch in a project with one layer', async ({ page }) => {
    await page.goto(`${API_ONLY}/test-cases/`);
    await expect(firstApiScenario(page), 'The first API scenario').toBeVisible();
    await expect(page.locator('#layer-switch'), 'Nothing to switch to').toBeHidden();
  });

  for (const { name, viewport, colorScheme } of LOOKS) {
    test(`looks the same (${name})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);
      await openTestCases(page);
      await expect(page).toHaveScreenshot(`test-cases-${name}.png`, { fullPage: true });
    });
  }
});

/** What's on the clipboard, with LF line endings. */
const clipboard = (page: Page) => page.evaluate<string>('navigator.clipboard.readText()').then((text) => text.replace(/\r\n/g, '\n'));

/** The Submit Scenario page's fields, by their labels. */
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

/** The page on a repository that takes scenarios: the sample's has no issue form, as the demo portal's repository hasn't. */
async function openSubmitScenario(page: Page, hash = '') {
  await page.route(`${SAMPLE}/submit-scenario/submit-data.js`, async (route) => {
    const script = await (await route.fetch()).text();
    await route.fulfill({ contentType: 'text/javascript', body: `${script}\nwindow.SUBMIT_SCENARIO.form = 'simpright-scenario.yml';\n` });
  });
  await page.goto(`${SAMPLE}/submit-scenario/${hash}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Submit Scenario' })).toBeVisible();
}

/** Fills in a valid UI scenario for the Add to cart suite. */
async function fillScenario(page: Page, { name = 'Removing the last product empties the cart', steps = 'Remove the product.\nVerify the cart is empty.' } = {}) {
  await field(page, 'Tag').selectOption({ label: '@cart' });
  await field(page, 'Suite').selectOption({ label: 'Add to cart' });
  await field(page, 'Name').fill(name);
  await field(page, 'Steps').fill(steps);
}

/** Presses Submit and returns the address of the tab it opens, without loading GitHub. */
async function submittedLink(page: Page): Promise<URL> {
  await page.context().route('https://github.com/**', (route) => route.fulfill({ contentType: 'text/html', body: 'GitHub' }));
  const [tab] = await Promise.all([page.context().waitForEvent('page'), page.getByRole('button', { name: 'Submit' }).click()]);
  await tab.waitForURL('https://github.com/**');
  return new URL(tab.url());
}

test.describe('the Submit Scenario page', () => {
  test('writes the scenario as YAML, and Submit opens the issue form filled in with it', async ({ page }) => {
    await openSubmitScenario(page);
    await fillScenario(page, { steps: '1. Remove  the product.\n• verify the cart is empty.\n\nStep 3: Verify the badge is gone.' });
    await field(page, 'Preconditions (optional)').fill('A product is in the cart.');
    await field(page, 'Role (optional)').selectOption('guest');
    await field(page, 'Reference (optional)').fill('US-12');
    const yaml = `suite: Add to cart
tags: ["@cart"]
scenarios:
  - id: UI-006
    name: Removing the last product empties the cart
    ref: US-12
    status: manual
    role: guest
    preconditions:
      - A product is in the cart.
    steps:
      - Remove the product.
      - Verify the cart is empty.
      - Verify the badge is gone.
`;
    expect(await page.locator('#yaml').textContent(), 'The preview').toBe(yaml);
    await expect(page.locator('#preview-file'), 'Its file').toHaveText('test-scenarios/ui/cart/add-to-cart.yml: the scenario is added at its end');
    const link = await submittedLink(page);
    expect(link.origin + link.pathname).toBe('https://github.com/Zaytsman/SimpRightKit/issues/new');
    expect(Object.fromEntries(link.searchParams)).toEqual({
      template: 'simpright-scenario.yml',
      title: 'Scenario: Removing the last product empties the cart',
      file: 'test-scenarios/ui/cart/add-to-cart.yml',
      scenario: yaml,
    });
  });

  test("the preview is a request that simpright-scenarios add takes, with every text as it's typed", async ({ page }) => {
    const texts = ['Click "Add to cart": it\'s there', '# no comment', 'a # b: c', '{ "a": [1] }', '*star* &and !bang %', 'true', '12', 'ends with a colon:', '`$(whoami)` ${{ github.token }}', 'Emoji 🛒 and é', '@someone', '? what', "'quoted'", 'Verify it.'];
    await openSubmitScenario(page);
    await fillScenario(page, { name: texts[0], steps: texts.join('\n') });
    await field(page, 'Preconditions (optional)').fill(texts.slice(0, -1).join('\n'));
    const project = sampleProject();
    try {
      const file = 'test-scenarios/ui/cart/add-to-cart.yml';
      const result = addScenario(project.root, { file, yaml: (await page.locator('#yaml').textContent())! });
      expect(result.problems, 'What add finds wrong').toEqual([]);
      const { scenarios } = parse(project.read(file)) as { scenarios: Record<string, unknown>[] };
      expect(scenarios.at(-1), 'The scenario in the file').toEqual({ id: 'UI-006', name: texts[0], status: 'manual', preconditions: texts.slice(0, -1), steps: texts });
    } finally {
      project.dispose();
    }
  });

  test('names a new suite by its endpoint or its name, with a new tag too', async ({ page }) => {
    await openSubmitScenario(page);
    await page.getByRole('radio', { name: 'API' }).check();
    await expect(field(page, 'Preconditions (optional)'), "An API scenario's setup is a step").toBeHidden();
    await field(page, 'Tag').selectOption({ label: '@products-api' });
    await expect(field(page, 'Suite').getByRole('option'), 'API suites by endpoint').toHaveText(['Choose a suite', 'GET /products', 'GET /products/{productId}', '+ New suite']);
    await field(page, 'Suite').selectOption({ label: '+ New suite' });
    await expect(field(page, "New suite's name"), "The name the area's suites share").toHaveValue('Products API');
    await field(page, 'Method').selectOption('DELETE');
    await field(page, 'Endpoint').fill('/products/{productId}/specs/{specId}');
    await expect(page.locator('#preview-file')).toHaveText('test-scenarios/api/products/delete-products-by-product-id-specs-by-spec-id.yml: a new file');

    await page.getByRole('radio', { name: 'UI' }).check();
    await field(page, 'Tag').selectOption({ label: '+ New tag' });
    await field(page, 'New tag').fill('@Gift Cards');
    await field(page, "New suite's name").fill('Buy a gift card');
    await expect(page.locator('#preview-file')).toHaveText('test-scenarios/ui/gift-cards/buy-a-gift-card.yml: a new file');
    await expect(page.locator('#yaml')).toContainText('suite: Buy a gift card\ntags: ["@gift-cards"]');
  });

  test("says what's missing, next to each field, and opens nothing", async ({ page }) => {
    await openSubmitScenario(page);
    const errors = page.locator('.error:visible');
    await expect(errors, 'No complaint before the reader has started').toHaveCount(0);
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(errors).toHaveText(['Choose a tag.', 'Name what the scenario shows.', 'Write the steps, one per line.']);
    await expect(field(page, 'Tag'), 'The first one').toBeFocused();
    await fillScenario(page, { name: 'Adding a product shows it in the cart', steps: 'Remove the product.' });
    await field(page, 'Preconditions (optional)').fill('Verify the cart is empty.');
    await expect(errors).toHaveText(['UI-004 in this suite has this name.', 'A check (Verify ...) goes in the steps.', 'Add at least one check: a step that starts with Verify.']);
    await page.getByRole('radio', { name: 'API' }).check();
    await field(page, 'Tag').selectOption({ label: '@products-api' });
    await field(page, 'Suite').selectOption({ label: '+ New suite' });
    await field(page, 'Endpoint').fill('/brands');
    await field(page, 'Name').focus();
    await expect(page.locator('#endpoint-error')).toHaveText('With the tag @products-api, the path starts with /products.');
    expect(page.context().pages(), 'No tab opened').toHaveLength(1);
  });

  test('shows scenarios with a similar name', async ({ page }) => {
    await openSubmitScenario(page);
    await field(page, 'Name').fill('The badge of the cart counts items');
    await expect(page.locator('#similar li')).toHaveText(['UI-005 The cart badge counts the items added']);
    await expect(page.locator('#similar a')).toHaveAttribute('href', '../test-cases/index.html#scenario=UI-005');
    await field(page, 'Name').fill('Logging out clears the session');
    await expect(page.locator('#similar')).toBeHidden();
  });

  test('opens from a suite on the Test Cases page, and keeps the draft in the browser', async ({ page }) => {
    await page.goto(`${SAMPLE}/test-cases/#scenario=API-0003`);
    const link = page.getByRole('link', { name: '+ Submit a scenario' });
    await expect(link).toHaveAttribute('title', 'Submit a scenario for Products / GET /products');
    await openSubmitScenario(page, new URL((await link.getAttribute('href'))!, `${SAMPLE}/test-cases/`).hash);
    await expect(page.getByRole('radio', { name: 'API' })).toBeChecked();
    await expect(field(page, 'Tag')).toHaveValue('products');
    await expect(field(page, 'Suite')).toHaveValue('test-scenarios/api/products/get-products.yml');
    await field(page, 'Name').fill('A draft');
    await openSubmitScenario(page);
    await expect(field(page, 'Name'), 'The text from before').toHaveValue('A draft');
    await expect(field(page, 'Suite')).toHaveValue('test-scenarios/api/products/get-products.yml');
    await page.getByRole('button', { name: 'Clear the form' }).click();
    await openSubmitScenario(page);
    await expect(field(page, 'Name'), 'A cleared form stays clear').toHaveValue('');
  });

  test('gives a scenario too long for a link to paste', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openSubmitScenario(page);
    await fillScenario(page, { steps: `${'Click "Add to cart", and wait for the message "Product added".\n'.repeat(80)}Verify it.` });
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByRole('status')).toHaveText("This scenario is too long for a link. Its YAML is copied: paste it into the form's Scenario field. Open the form on GitHub");
    const link = new URL((await page.getByRole('link', { name: 'Open the form on GitHub' }).getAttribute('href'))!);
    expect([...link.searchParams.keys()]).toEqual(['template', 'title', 'file']);
    const yaml = await page.locator('#yaml').textContent();
    expect(await clipboard(page)).toBe(yaml);
    await page.getByRole('button', { name: 'Copy YAML' }).first().click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await clipboard(page), 'Copy YAML names the file').toBe(`# test-scenarios/ui/cart/add-to-cart.yml\n${yaml}`);
  });

  test('offers the YAML only where the repository has no issue form, and the rules of the layers it has', async ({ page }) => {
    await page.goto(`${SAMPLE}/submit-scenario/`);
    await expect(page.getByRole('button', { name: 'Submit' })).toBeDisabled();
    await expect(page.getByText('This repository takes no scenarios from here: copy the YAML instead.')).toBeVisible();
    await expect(page.locator('.guide h3:visible')).toHaveText(['Every scenario', 'UI scenarios', 'API scenarios']);
    await page.goto(`${API_ONLY}/submit-scenario/`);
    await expect(page.locator('.guide h3:visible')).toHaveText(['Every scenario', 'API scenarios']);
    await expect(page.locator('#layer-field'), 'One layer, no switch').toBeHidden();
  });

  for (const { name, viewport, colorScheme } of LOOKS) {
    test(`looks the same (${name})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);
      await openSubmitScenario(page);
      await fillScenario(page, { name: 'The cart badge counts the items removed' });
      await page.getByRole('heading', { level: 1 }).click();
      await expect(page).toHaveScreenshot(`submit-scenario-${name}.png`, { fullPage: true });
    });
  }
});

interface ScheduledRun {
  id?: string;
  label: string;
  note?: string;
  schedule?: string;
  when?: string;
  workflowUrl?: string;
}

/** The Runs Schedule page at `now`, with the sample's runs, or `runs` instead. */
async function openRunsSchedule(page: Page, now: string, runs?: ScheduledRun[]) {
  await page.clock.setFixedTime(now);
  if (runs) {
    await page.route(`${SAMPLE}/runs-schedule/schedule-data.js`, (route) =>
      route.fulfill({ contentType: 'text/javascript', body: `window.RUNS_SCHEDULE = ${JSON.stringify({ portal: { title: 'Sample Shop' }, runs })};` }),
    );
  }
  await page.goto(`${SAMPLE}/runs-schedule/`);
  await expect(page.getByRole('heading', { level: 1, name: 'Runs Schedule' })).toBeVisible();
}

test.describe('the Runs Schedule page', () => {
  const rows = (page: Page) => page.locator('#scheduled tr');
  /** Every run's next start, as the row's <time> has it (UTC), or the text shown instead. */
  const nextStarts = (page: Page) => page.locator('#scheduled .next').evaluateAll((cells) => cells.map((cell) => cell.querySelector('time')?.getAttribute('datetime') ?? cell.textContent));

  test('lists the scheduled runs, the next one to start first, and the ones started by hand', async ({ page }) => {
    // A Friday, after the API regression's start and before the UI one's.
    await openRunsSchedule(page, '2026-10-30T03:00:00Z');
    await expect(page).toHaveTitle('Sample Shop - Runs Schedule');
    await expect(rows(page)).toHaveCount(2);
    await expect(rows(page).first().locator('td')).toHaveText(['UI regressionLatest nightly run', '06:15 UTC on weekdays', 'Fri, Oct 30, 06:15 AM']);
    await expect(rows(page).last().locator('td'), 'Over the weekend').toHaveText(['API regressionLatest nightly run', '02:15 UTC on weekdays', 'Mon, Nov 2, 02:15 AM']);
    await expect(page.locator('#by-hand')).toHaveText('Started by hand: Smoke, Custom UI');
    await expect(page.locator('#late')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Automation Portal' })).toHaveAttribute('href', '../index.html');
  });

  test('says when nothing is scheduled', async ({ page }) => {
    await openRunsSchedule(page, '2026-10-30T03:00:00Z', [{ label: 'Smoke' }, { label: 'Custom UI' }]);
    await expect(page.getByText('No scheduled runs', { exact: true })).toBeVisible();
    await expect(page.locator('#schedule')).toBeHidden();
    await expect(page.locator('#late')).toBeHidden();
    await expect(page.locator('#by-hand')).toHaveText('Started by hand: Smoke, Custom UI');
  });

  test("links each run's workflow, and shows a schedule it has no words for as it's written", async ({ page }) => {
    const workflowUrl = 'https://github.com/o/r/actions/workflows/nightly.yml';
    await openRunsSchedule(page, '2026-10-30T03:00:00Z', [
      { label: 'Nightly', schedule: '15 6,18 * * *', workflowUrl },
      { label: 'Odd', schedule: 'a b c d e' },
    ]);
    await expect(rows(page).locator('[data-label="When"]')).toHaveText(['15 6,18 * * * (UTC)', 'a b c d e (UTC)']);
    await expect(page.getByRole('link', { name: 'Open the Nightly workflow on GitHub' })).toHaveAttribute('href', workflowUrl);
    expect(await nextStarts(page)).toEqual(['2026-10-30T06:15:00.000Z', '-']);
  });

  test('works out the next start of any cron', async ({ page }) => {
    // Friday 30 October 2026, 03:00 UTC. Each schedule with its next start.
    const schedules: [string, string][] = [
      ['0 3 * * *', '2026-10-31T03:00:00.000Z'], // now isn't next
      ['*/15 * * * *', '2026-10-30T03:15:00.000Z'],
      ['5/20 4 * * *', '2026-10-30T04:05:00.000Z'],
      ['30 1-5/2 * * *', '2026-10-30T03:30:00.000Z'],
      ['0 9 * * MON,wed', '2026-11-02T09:00:00.000Z'],
      ['0 9 1 * *', '2026-11-01T09:00:00.000Z'],
      ['0 9 31 * *', '2026-10-31T09:00:00.000Z'],
      ['0 9 15 * 2', '2026-11-03T09:00:00.000Z'], // the 15th or a Tuesday
      ['0 9 */2 * 1', '2026-11-09T09:00:00.000Z'], // an odd day that's a Monday
      ['0 9 1 JAN-MAR *', '2027-01-01T09:00:00.000Z'],
      ['0 0 29 2 *', '2028-02-29T00:00:00.000Z'],
      ['0 0 30 2 *', '-'],
      ['0 24 * * *', '-'],
      ['0 5-3 * * *', '-'],
      ['*/0 * * * *', '-'],
      ['0 0 * * 7', '-'],
    ];
    await openRunsSchedule(page, '2026-10-30T03:00:00Z', schedules.map(([schedule]) => ({ label: schedule, schedule })));
    const labels = await page.locator('#scheduled .run-name').allTextContents();
    const starts = await nextStarts(page);
    expect(Object.fromEntries(labels.map((label, i) => [label, starts[i]]))).toEqual(Object.fromEntries(schedules));
  });

  test.describe('in a time zone with summer time', () => {
    test.use({ timezoneId: 'Europe/Kyiv', locale: 'en-GB' });

    test("shows the next start in the reader's time, before and after the clocks change", async ({ page }) => {
      const runs = [{ label: 'Nightly', schedule: '15 2 * * *', when: '02:15 UTC every day' }, { label: 'New year', schedule: '30 23 31 12 *' }];
      await openRunsSchedule(page, '2026-10-23T12:00:00Z', runs);
      await expect(page.locator('#scheduled time'), 'Summer time, and a start that is next year here').toHaveText([/^Sat,? 24 Oct,? 05:15$/, /^Fri,? 1 Jan 2027,? 01:30$/]);
      await openRunsSchedule(page, '2026-10-24T12:00:00Z', runs);
      await expect(page.locator('#scheduled time').first(), 'Winter time').toHaveText(/^Sun,? 25 Oct,? 04:15$/);
    });
  });

  for (const { name, viewport, colorScheme } of LOOKS) {
    test(`looks the same (${name})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);
      // As a project's own portal: the sample's workflows don't run in the kit's repository, so it has no links.
      const workflowUrl = 'https://github.com/o/r/actions/workflows/run.yml';
      await openRunsSchedule(page, '2026-10-30T03:00:00Z', [
        { label: 'UI regression', note: 'Latest nightly run', schedule: '15 6 * * 1-5', when: '06:15 UTC on weekdays', workflowUrl },
        { label: 'API regression', note: 'Latest nightly run', schedule: '15 2,14 * * 1-5', workflowUrl },
        { label: 'Smoke', workflowUrl },
        { label: 'Custom UI', workflowUrl },
      ]);
      await expect(page).toHaveScreenshot(`runs-schedule-${name}.png`, { fullPage: true });
    });
  }
});

test.describe('the Bugs page', () => {
  test('lists the bugs, open ones first', async ({ page }) => {
    await page.goto(`${SAMPLE}/bugs/`);
    await expect(page.getByText('The cart badge counts lines instead of items').first(), 'An open bug').toBeVisible();
    await expect(page.getByText('The search box ignored a trailing space').first(), 'A fixed bug').toBeVisible();
  });

  test("links a bug's scenarios to the Test Cases page", async ({ page }) => {
    await page.goto(`${SAMPLE}/bugs/#bug=BUG-001`);
    await expect(page.locator('.test-row a.test-id').first(), 'The scenario that hits the bug').toHaveAttribute('href', '../test-cases/#scenario=API-0003');
  });

  for (const { name, viewport, colorScheme } of LOOKS) {
    test(`looks the same (${name})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);
      await page.goto(`${SAMPLE}/bugs/`);
      await expect(page.getByText('The cart badge counts lines instead of items').first()).toBeVisible();
      await expect(page).toHaveScreenshot(`bugs-${name}.png`, { fullPage: true });
    });
  }
});
