// The portal's pages with the sample's data: what each page says (checked on every system) and how it looks (compared
// with the baselines). The tests use no network: the fonts fall back to the system's, and Chart.js comes from
// node_modules, the same file the pages load from jsDelivr (so its integrity hash matches).

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const KIT = fileURLToPath(new URL('../../../', import.meta.url));
const SAMPLE = 'http://127.0.0.1:4173';
const API_ONLY = 'http://127.0.0.1:4174';
const CHART_JS_VERSION = (JSON.parse(readFileSync(path.join(KIT, 'node_modules/chart.js/package.json'), 'utf8')) as { version: string }).version;
const PHONE = { width: 390, height: 844 };

test.beforeEach(async ({ page }) => {
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => route.abort());
  await page.route(`https://cdn.jsdelivr.net/npm/chart.js@${CHART_JS_VERSION}/dist/chart.umd.min.js`, (route) =>
    route.fulfill({ path: path.join(KIT, 'node_modules/chart.js/dist/chart.umd.min.js'), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }),
  );
});

test('the dashboard loads the Chart.js version that the kit tests with', () => {
  const page = readFileSync(path.join(KIT, 'packages/portal/pages/dashboard.html'), 'utf8');
  expect(page, 'Upgrade the page\'s Chart.js URL and integrity hash together with the devDependency').toContain(`chart.js@${CHART_JS_VERSION}/`);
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
    await expect(page.locator('#intro-text'), 'The intro').toHaveText('Latest reports, trends, known issues and the history of every UI and API run, published by GitHub Actions.');
    await expect(page.locator('.status-row'), 'Two cards (no coverage) share the row').toHaveClass(/\bcards-2\b/);
    await expect(page.locator('#ui-status .text'), "The UI regression's latest run").toHaveText('Healthy');
    await expect(page.getByRole('heading', { name: 'Sample Shop' }).or(page.getByText('SimpRight Kit demo')).first(), 'The brand').toBeVisible();
    await expect(page.locator('#knownIssuesBody tr'), 'One row per known issue').toHaveCount(2);
    await expect(page.locator('[data-repo-link="actions"]'), "The repository's workflows").toHaveAttribute('href', 'https://github.com/Zaytsman/SimpRightKit/actions');
    await expect(page.locator('[data-repo-link="wiki"]'), 'No wiki link: the sample publishes none').toBeHidden();
    await expect(page.locator('.actions').getByRole('link'), 'One button for the test cases, whatever the layers').toHaveText(['Test Cases', 'Bugs']);
  });

  test('links only the pages the site has', async ({ page }) => {
    await page.route(`${SAMPLE}/portal.json`, async (route) => {
      const portal = (await (await route.fetch()).json()) as Record<string, unknown>;
      await route.fulfill({ json: { ...portal, testCases: false, bugs: false } });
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
    // As after a run whose grep matched no test: Playwright stopped with "No tests found", and its summary counts none.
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

  test('looks the same (desktop)', async ({ page }) => {
    await openDashboard(page, SAMPLE);
    await expect(page).toHaveScreenshot('dashboard-desktop.png', { fullPage: true });
  });

  test('animates its trend charts, unless the reader asks for reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openUiTrends(page);
    await expect.poll(() => uiChartsAnimate(page), { message: 'Both charts animate' }).toEqual([true, true]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openUiTrends(page);
    await expect.poll(() => uiChartsAnimate(page), { message: 'Neither chart animates under reduced motion' }).toEqual([false, false]);
  });

  test('looks the same with the UI trends open', async ({ page }) => {
    await openUiTrends(page);
    await expect.poll(() => uiChartsAnimate(page), { message: 'Both charts drawn, without animation (the config asks for reduced motion)' }).toEqual([false, false]);
    await expect(page.locator('#ui-trends')).toHaveScreenshot('dashboard-ui-trends.png');
  });

  test('looks the same (phone)', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openDashboard(page, SAMPLE);
    await expect(page).toHaveScreenshot('dashboard-phone.png', { fullPage: true });
  });
});

test.describe("an API-only project's dashboard", () => {
  test('names only its layer, with one card and no empty slot', async ({ page }) => {
    await openDashboard(page, API_ONLY);
    await expect(page.locator('#intro-text'), 'The intro').toHaveText('Latest reports, trends, known issues and the history of every API run, published by GitHub Actions.');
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

  for (const [name, viewport] of [['desktop', undefined], ['phone', PHONE]] as const) {
    test(`looks the same (${name})`, async ({ page }) => {
      if (viewport) await page.setViewportSize(viewport);
      await openTestCases(page);
      await expect(page).toHaveScreenshot(`test-cases-${name}.png`, { fullPage: true });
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

  for (const [name, viewport] of [['desktop', undefined], ['phone', PHONE]] as const) {
    test(`looks the same (${name})`, async ({ page }) => {
      if (viewport) await page.setViewportSize(viewport);
      await page.goto(`${SAMPLE}/bugs/`);
      await expect(page.getByText('The cart badge counts lines instead of items').first()).toBeVisible();
      await expect(page).toHaveScreenshot(`bugs-${name}.png`, { fullPage: true });
    });
  }
});
