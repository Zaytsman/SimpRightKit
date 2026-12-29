// simpright-portal's publish-run and build-pages on a copy of the sample project, into a fresh site folder.

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { readConfig, UsageError } from 'simpright/config';
import { sampleProject, type Project } from '../../../test/helpers.ts';
import { buildPages } from '../src/build-pages.ts';
import { preview } from '../src/preview.ts';
import { publishRun } from '../src/publish-run.ts';
import { pageHtml, type PageFile } from '../src/site.ts';

// Where the pages link to, and a fixed build time, as on CI.
process.env.GITHUB_REPOSITORY = 'Zaytsman/SimpRightKit-sample';
process.env.GITHUB_SHA = '0123456789abcdef0123456789abcdef01234567';
process.env.GITHUB_REF_NAME = 'main';
process.env.SOURCE_DATE_EPOCH = '1798761600';

let project: Project;
let site: string;
const silently = <T>(work: () => T): T => {
  const log = console.log;
  console.log = () => {};
  try {
    return work();
  } finally {
    console.log = log;
  }
};
const json = (file: string) => JSON.parse(readFileSync(path.join(site, file), 'utf8'));
const folders = (dir: string) => readdirSync(path.join(site, dir), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();

/** A run's outputs in the project: the HTML report (tagged), a JSON report with one known issue, and optionally coverage. */
function runOutputs(tag: string, { coverage = false } = {}) {
  project.remove('playwright-report');
  project.remove('test-results');
  project.write('playwright-report/index.html', `<html>report ${tag}</html>\n`);
  project.write(`playwright-report/data/${tag}.txt`, `attachment of ${tag}\n`);
  const test = (status: string, expectedStatus = 'passed', annotations: object[] = []) => ({ expectedStatus, annotations, results: [{ status }] });
  project.write(
    'test-results/results.json',
    JSON.stringify({
      stats: { startTime: '2026-10-28T06:15:00.000Z', duration: 1000, expected: 2, unexpected: 0, skipped: 0, flaky: 0 },
      suites: [
        {
          title: 'api/products/get-products.spec.ts',
          suites: [
            {
              title: '@products-api - Products API',
              specs: [
                { title: 'API-0001: The product list returns products with a name and a price', tests: [test('passed')] },
                { title: 'API-0003: A page past the last one returns an empty list', tests: [test('failed', 'failed', [{ type: 'fail', description: 'Known issue BUG-001: The API returns 500.' }])] },
              ],
            },
          ],
        },
      ],
    }),
  );
  if (coverage) project.write('test-results/api-coverage/summary.json', JSON.stringify({ overallCoveragePct: 80, coveredEndpoints: 4, endpoints: [{ path: '/products' }] }));
}

const publish = (run: string, number: string, extra: Partial<Parameters<typeof publishRun>[2]> = {}) =>
  silently(() => publishRun(project.root, readConfig(project.root), { site, run, number, ...extra }));

beforeEach(() => {
  project = sampleProject();
  site = path.join(project.root, '.gh-pages');
});
afterEach(() => project.dispose());

describe('simpright-portal publish-run', () => {
  it("publishes a first run: the report, its summary, the family's files, latest/ and the dashboard", () => {
    runOutputs('one', { coverage: true });
    publish('api-regression', '1');
    assert.equal(readFileSync(path.join(site, 'api-regression/run-1/index.html'), 'utf8'), '<html>report one</html>\n');
    assert.ok(!existsSync(path.join(site, 'api-regression/run-1/results.json')), "the full results.json isn't published");
    const summary = json('api-regression/run-1/run-summary.json');
    assert.equal(summary.stats.expected, 2);
    assert.deepEqual(summary.knownIssues, [{ area: 'api/products/get-products.spec.ts', testName: 'API-0003: A page past the last one returns an empty list', description: 'Known issue BUG-001: The API returns 500.' }]);
    assert.deepEqual(summary.tests['API-0003'], { status: 'failed', expectedStatus: 'failed' });
    assert.deepEqual(json('api-regression-manifest.json'), ['run-1']);
    assert.equal(json('api-regression-history.json').runs.length, 1);
    assert.deepEqual(json('latest/api-coverage/totals.json'), { overallCoveragePct: 80, coveredEndpoints: 4 }, 'the run publishes its coverage (publishCoverage)');
    assert.ok(existsSync(path.join(site, 'latest/api-regression/run-summary.json')));
    const portal = json('portal.json');
    assert.equal(portal.title, 'Sample Shop');
    assert.equal(portal.repository, 'https://github.com/Zaytsman/SimpRightKit-sample');
    assert.equal(portal.wiki, false, 'the sample publishes no wiki (parts.wiki)');
    assert.deepEqual(portal.runs.map((run: { id: string }) => run.id), ['ui-regression', 'api-regression', 'smoke', 'custom-ui']);
    assert.deepEqual(json('site.json'), { layoutVersion: 1 });
    assert.ok(existsSync(path.join(site, 'index.html')) && existsSync(path.join(site, '.nojekyll')));
    assert.ok(existsSync(path.join(site, 'portal-assets/fonts.css')), 'a run publishes what the dashboard loads');
  });

  it("tells the dashboard which runs have a report and whether there's coverage, so a fresh site links and loads only those", () => {
    silently(() => buildPages(project.root, readConfig(project.root), site));
    const fresh = json('portal.json');
    assert.deepEqual(
      fresh.runs.map((run: { id: string; published: boolean }) => [run.id, run.published]),
      [['ui-regression', false], ['api-regression', false], ['smoke', false], ['custom-ui', false]],
      'no run has a report yet',
    );
    assert.equal(fresh.coverage, false);
    runOutputs('one', { coverage: true });
    publish('api-regression', '1');
    const after = json('portal.json');
    assert.deepEqual(
      after.runs.filter((run: { published: boolean }) => run.published).map((run: { id: string }) => run.id),
      ['api-regression'],
    );
    assert.equal(after.coverage, true, 'the run published the latest coverage');
  });

  it("keeps the run's number of newest runs (custom-ui keeps 5)", () => {
    for (const number of ['1', '2', '3', '4', '5', '6', '7']) {
      runOutputs(number);
      publish('custom-ui', number);
    }
    assert.deepEqual(json('custom-ui-manifest.json'), ['run-7', 'run-6', 'run-5', 'run-4', 'run-3']);
    assert.deepEqual(folders('custom-ui'), ['run-3', 'run-4', 'run-5', 'run-6', 'run-7']);
    assert.equal(json('custom-ui-history.json').runs.length, 5);
  });

  it('replaces a run published again (a re-run of the workflow)', () => {
    runOutputs('first');
    publish('smoke', '2');
    runOutputs('second');
    publish('smoke', '2');
    assert.deepEqual(readdirSync(path.join(site, 'smoke/run-2/data')), ['second.txt']);
  });

  it('copies the newest kept run to latest/, also when an older run is published again', () => {
    for (const number of ['3', '5', '3']) {
      runOutputs(`run-${number}`);
      publish('smoke', number);
    }
    assert.equal(readFileSync(path.join(site, 'latest/smoke/index.html'), 'utf8'), '<html>report run-5</html>\n');
  });

  it("doesn't keep a run older than the kept ones", () => {
    for (const number of ['5', '6', '3']) {
      runOutputs(number);
      publish('smoke', number, { keep: '2' });
    }
    assert.deepEqual(json('smoke-manifest.json'), ['run-6', 'run-5']);
    assert.ok(!existsSync(path.join(site, 'smoke/run-3')));
  });

  it("publishes nothing when there's no report", () => {
    publish('smoke', '1');
    assert.ok(!existsSync(site));
  });

  it('rejects an unknown run, a bad number and a bad keep', () => {
    runOutputs('x');
    assert.throws(() => publish('nightly', '1'), (error) => error instanceof UsageError && /Unknown run 'nightly'/.test(error.message));
    assert.throws(() => publish('smoke', '0'), (error) => error instanceof UsageError && /--number must be a positive whole number, got '0'/.test(error.message));
    assert.throws(() => publish('smoke', '1', { keep: 'all' }), (error) => error instanceof UsageError && /--keep must be a positive whole number, got 'all'/.test(error.message));
  });
});

describe("the pages' theme", () => {
  const PAGES = path.join(import.meta.dirname, '../pages');
  const themed: PageFile[] = ['dashboard.html', 'test-cases.html', 'submit-scenario.html', 'bugs.html', 'runs-schedule.html'];
  const theme = readFileSync(path.join(PAGES, 'theme.css'), 'utf8').replaceAll('\r\n', '\n');
  const script = readFileSync(path.join(PAGES, 'theme.js'), 'utf8').replaceAll('\r\n', '\n');
  /** A theme's colors by their variable's name, from its block in theme.css. */
  const palette = (selector: string) => {
    const block = theme.slice(theme.indexOf(`    ${selector} {\n`)).split('\n    }\n')[0]!;
    return Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6}|rgba\([^)]+\));/g)].map((match) => [match[1]!, match[2]!]));
  };
  const palettes = { dark: palette(':root'), light: palette('[data-theme="light"]') };

  it('has the same colors to set in both themes', () => {
    assert.ok(Object.keys(palettes.dark).length > 30);
    assert.deepEqual(Object.keys(palettes.light).sort(), Object.keys(palettes.dark).sort());
  });

  for (const [name, colors] of Object.entries(palettes)) {
    it(`is readable in ${name}: text at 4.5:1 (WCAG AA) and marks at 3:1 on their backgrounds`, () => {
      type Rgb = [number, number, number];
      const parts = (color: string): { rgb: Rgb; alpha: number } => {
        const numbers = color.startsWith('#') ? [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)) : color.match(/[\d.]+/g)!.map(Number);
        return { rgb: numbers.slice(0, 3) as Rgb, alpha: numbers[3] ?? 1 };
      };
      /** A color as it shows over an opaque background. */
      const over = (color: string, background: Rgb): Rgb => {
        const { rgb, alpha } = parts(color);
        return rgb.map((value, i) => value * alpha + background[i]! * (1 - alpha)) as Rgb;
      };
      const luminance = (rgb: Rgb) => {
        const [r, g, b] = rgb.map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4)) as Rgb;
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const contrast = (a: Rgb, b: Rgb) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
      const color = (key: string) => parts(colors[key]!).rgb;
      const low: string[] = [];
      const check = (text: string, background: Rgb, where: string, least: number) => {
        const ratio = contrast(color(text), background);
        if (ratio < least) low.push(`${text} on ${where}: ${ratio.toFixed(2)}`);
      };
      const backgrounds = ['bg', 'bg-end', 'inset', 'surface', 'surface-2'];
      for (const text of ['text', 'text-strong', 'muted', 'green', 'green-hover', 'red', 'red-text', 'amber', 'amber-text', 'blue', 'blue-text'])
        for (const background of backgrounds) check(text, color(background), background, 4.5);
      // A chip's text on its tint, over what the chip stands on.
      for (const [text, tint] of [['green', 'green-bg'], ['red-text', 'red-bg'], ['amber-text', 'amber-bg'], ['blue-text', 'blue-bg']] as const)
        for (const background of ['bg', 'bg-end', 'surface']) check(text, over(colors[tint]!, color(background)), `${tint} over ${background}`, 4.5);
      for (const background of ['green', 'green-hover']) check('on-green', color(background), background, 4.5);
      for (const mark of ['good', 'bad']) for (const background of ['bg', 'surface', 'surface-2']) check(mark, color(background), background, 3);
      assert.deepEqual(low, []);
    });
  }

  for (const page of themed) {
    it(`is in ${page}, which has no color of its own`, () => {
      const written = pageHtml(page).replaceAll('\r\n', '\n');
      assert.ok(written.includes(theme), 'the written page has theme.css in it');
      assert.ok(written.includes(script), 'and theme.js');
      // The brand's logo keeps its colors, in the page and as its icon.
      const source = readFileSync(path.join(PAGES, page), 'utf8').replace(/<link rel="icon"[^>]*>/g, '').replace(/<svg [^>]*viewBox="0 0 44 44".*?<\/svg>/g, '');
      assert.deepEqual(source.match(/#[0-9a-f]{3,8}\b(?=[;,'" )])|\b(?:rgb|hsl)a?\(\s*\d/gi) ?? [], [], 'colors belong in theme.css');
    });

    it(`has every variable ${page} uses`, () => {
      const defined = new Set([...pageHtml(page).matchAll(/(--[\w-]+):/g)].map((match) => match[1]));
      const used = new Set([...pageHtml(page).matchAll(/var\((--[\w-]+)\)/g)].map((match) => match[1]));
      assert.ok(used.size > 5);
      assert.deepEqual([...used].filter((name) => !defined.has(name)), []);
    });
  }
});

describe('simpright-portal build-pages', () => {
  it('builds the Test Cases page with every layer, the Bugs page and the dashboard', () => {
    silently(() => buildPages(project.root, readConfig(project.root), site));
    const catalog = (file: string, variable: string) => {
      const text = readFileSync(path.join(site, file), 'utf8');
      assert.ok(text.startsWith('// Generated by @simpright/portal'), file);
      return JSON.parse(text.slice(text.indexOf(`${variable} = `) + variable.length + 3).replace(/;\n(?:window\.[\s\S]*)?$/, ''));
    };
    assert.deepEqual(
      catalog('test-cases/layers.js', 'window.TEST_CASE_LAYERS'),
      [{ layer: 'ui', label: 'UI', prefix: 'UI' }, { layer: 'api', label: 'API', prefix: 'API' }],
      'the layers in the switch',
    );
    const ui = catalog('test-cases/ui/scenarios-data.js', 'window.SCENARIO_CATALOG');
    assert.deepEqual(ui.stats, { total: 5, automated: 4, manual: 1, knownIssues: 1, automatedPct: 80 });
    assert.equal(ui.generatedAt, '2027-01-01T00:00:00.000Z', 'SOURCE_DATE_EPOCH sets the build time');
    assert.equal(ui.workflowUrl, 'https://github.com/Zaytsman/SimpRightKit-sample/actions/workflows/custom-ui.yml', "the area picker run's workflow");
    assert.equal(ui.portal.title, 'Sample Shop');
    const api = catalog('test-cases/api/scenarios-data.js', 'window.SCENARIO_CATALOG');
    assert.equal(api.workflowUrl, undefined, 'no API run has an area picker');
    assert.deepEqual(api.tree[0].files.map((file: { label: string }) => file.label), ['GET /products', 'GET /products/{productId}']);
    const bugs = catalog('bugs/bugs-data.js', 'window.BUG_CATALOG');
    assert.deepEqual(bugs.stats, { total: 3, open: 2, fixed: 1, wontFix: 0 });
    assert.deepEqual(bugs.bugs.map((bug: { id: string }) => bug.id), ['BUG-002', 'BUG-001', 'BUG-003'], 'open bugs first, then by severity');
    assert.deepEqual(bugs.regressions.map((run: { results: string }) => run.results), ['../latest/ui-regression/run-summary.json', '../latest/api-regression/run-summary.json']);
    for (const page of ['index.html', 'test-cases/index.html', 'test-cases/ui/index.html', 'test-cases/api/index.html', 'submit-scenario/index.html', 'bugs/index.html', 'portal.json', 'site.json']) assert.ok(existsSync(path.join(site, page)), page);
    // Everything the pages load is in the site, the fonts that fonts.css names too.
    assert.ok(existsSync(path.join(site, 'portal-assets/chart.umd.min.js')));
    const fonts = [...readFileSync(path.join(site, 'portal-assets/fonts.css'), 'utf8').matchAll(/url\(([^)]+)\)/g)].map((match) => match[1]!);
    assert.equal(fonts.length, 12);
    for (const font of fonts) assert.ok(existsSync(path.join(site, 'portal-assets', font)), font);
    const portal = json('portal.json');
    assert.deepEqual([portal.testCases, portal.submitScenario, portal.bugs], [true, true, true], 'the dashboard links the pages');
    const submit = catalog('submit-scenario/submit-data.js', 'window.SUBMIT_SCENARIO');
    assert.deepEqual(submit.layers.map((layer: { nextId: string }) => layer.nextId), ['UI-006', 'API-0006']);
    assert.deepEqual(submit.layers[1].areas.map((area: { tag: string; suites: object[] }) => [area.tag, area.suites.length]), [['@products-api', 2], ['@cart-api', 0]], 'every area, with its suites in the layer');
    assert.equal(submit.form, undefined, "the sample hasn't the issue form that apply writes");
  });

  it('links the issue form once the project has it, and leaves the page out when submitScenario is off', () => {
    const build = () => silently(() => buildPages(project.root, readConfig(project.root), site));
    const read = (file: string) => readFileSync(path.join(site, file), 'utf8');
    project.write('.github/ISSUE_TEMPLATE/simpright-scenario.yml', 'name: Submit a scenario\n');
    build();
    assert.match(read('submit-scenario/submit-data.js'), /"form": "simpright-scenario\.yml"/);
    assert.match(read('test-cases/layers.js'), /window\.SUBMIT_SCENARIO_PAGE = "\.\.\/submit-scenario\/index\.html";/);
    project.edit('simpright.yml', 'portal: { testCases: true, bugs: true }', 'portal: { testCases: true, bugs: true, submitScenario: false }');
    build();
    assert.ok(!existsSync(path.join(site, 'submit-scenario')));
    assert.ok(!read('test-cases/layers.js').includes('SUBMIT_SCENARIO_PAGE'));
    assert.equal(json('portal.json').submitScenario, false);
  });

  it('opens the Test Cases page on UI, in whatever order simpright.yml lists the layers', () => {
    project.edit('simpright.yml', '    ui: { prefix: UI, digits: 3 }\n    api: { prefix: API, digits: 4 }\n', '    api: { prefix: API, digits: 4 }\n    ui: { prefix: UI, digits: 3 }\n');
    silently(() => buildPages(project.root, readConfig(project.root), site));
    const layers = readFileSync(path.join(site, 'test-cases/layers.js'), 'utf8');
    assert.deepEqual([...layers.matchAll(/"layer": "(\w+)"/g)].map((match) => match[1]), ['ui', 'api']);
  });

  it('builds only the pages parts.portal turns on, and removes the ones it turned off', () => {
    const build = () => silently(() => buildPages(project.root, readConfig(project.root), site));
    const pages = () => ['test-cases', 'submit-scenario', 'bugs'].filter((folder) => existsSync(path.join(site, folder)));
    build();
    assert.deepEqual(pages(), ['test-cases', 'submit-scenario', 'bugs']);
    project.edit('simpright.yml', 'portal: { testCases: true, bugs: true }', 'portal: { testCases: true }');
    build();
    assert.deepEqual(pages(), ['test-cases', 'submit-scenario'], 'Submit Scenario goes with the Test Cases page');
    project.edit('simpright.yml', 'portal: { testCases: true }', 'portal: {}');
    build();
    assert.deepEqual(pages(), [], 'the dashboard alone');
    const portal = json('portal.json');
    assert.deepEqual([portal.testCases, portal.submitScenario, portal.bugs], [false, false, false], 'the dashboard links none');
  });

  it("replaces old pages and builds a family's missing history", () => {
    project.write('.gh-pages/test-cases/legacy/index.html', 'old\n');
    project.write('.gh-pages/smoke-manifest.json', '["run-1"]\n');
    project.write('.gh-pages/smoke/run-1/index.html', '<html></html>\n');
    silently(() => buildPages(project.root, readConfig(project.root), site));
    assert.deepEqual(folders('test-cases'), ['api', 'ui']);
    assert.deepEqual(json('smoke-history.json'), { runs: [{ run: 'run-1', stats: null }], knownIssues: [] });
  });

  it('writes the Runs Schedule page on every publish: each run with its schedule and its workflow', () => {
    const schedule = () => {
      const text = readFileSync(path.join(site, 'runs-schedule/schedule-data.js'), 'utf8');
      return JSON.parse(text.slice(text.indexOf(' = ') + 3).replace(/;\n$/, '')) as { portal: { title: string }; runs: Record<string, string>[] };
    };
    const workflow = (file: string) => `https://github.com/Zaytsman/SimpRightKit-sample/actions/workflows/${file}`;
    runOutputs('one');
    publish('smoke', '1');
    assert.ok(existsSync(path.join(site, 'runs-schedule/index.html')), 'a run publishes it');
    assert.equal(schedule().portal.title, 'Sample Shop');
    assert.deepEqual(schedule().runs, [
      { id: 'ui-regression', label: 'UI regression', note: 'Latest nightly run', schedule: '15 6 * * 1-5', when: '06:15 UTC on weekdays', workflowUrl: workflow('ui-regression.yml') },
      { id: 'api-regression', label: 'API regression', note: 'Latest nightly run', schedule: '15 2 * * 1-5', when: '02:15 UTC on weekdays', workflowUrl: workflow('api-regression.yml') },
      { id: 'smoke', label: 'Smoke', note: 'UI + API', workflowUrl: workflow('smoke.yml') },
      { id: 'custom-ui', label: 'Custom UI', note: 'Latest custom run', workflowUrl: workflow('custom-ui.yml') },
    ]);
    // The dashboard alone has it too, with a schedule that has no words and a run without a workflow.
    project.edit('simpright.yml', 'portal: { testCases: true, bugs: true }', 'portal: {}');
    project.edit('simpright.yml', "schedule: '15 6 * * 1-5'", "schedule: '15 6,18 * * *'");
    project.remove('.github/workflows/smoke.yml');
    silently(() => buildPages(project.root, readConfig(project.root), site));
    const [ui, , smoke] = schedule().runs;
    assert.deepEqual([ui!.schedule, ui!.when], ['15 6,18 * * *', undefined]);
    assert.equal(smoke!.workflowUrl, undefined);
  });

  it("links the project's files in its folder of the repository", () => {
    process.env.SIMPRIGHT_PROJECT_PATH = 'examples/shop';
    try {
      silently(() => buildPages(project.root, readConfig(project.root), site));
    } finally {
      delete process.env.SIMPRIGHT_PROJECT_PATH;
    }
    const data = readFileSync(path.join(site, 'bugs/bugs-data.js'), 'utf8');
    assert.match(data, /"projectPath": "examples\/shop\/"/);
    assert.ok(!readFileSync(path.join(site, 'runs-schedule/schedule-data.js'), 'utf8').includes('workflowUrl'), "GitHub doesn't run a subfolder's workflows");
  });

  it('skips the Bugs page without paths.bugs', () => {
    project.edit('simpright.yml', '  bugs: bugs\n  bugSchema: node_modules/@simpright/scenarios/schemas/bug.schema.json\n', '');
    project.edit('simpright.yml', '  bugs: { prefix: BUG, digits: 3 }\n', '');
    silently(() => buildPages(project.root, readConfig(project.root), site));
    assert.ok(!existsSync(path.join(site, 'bugs')));
  });
});

describe('simpright-portal preview', () => {
  /** Starts a preview on a free port, runs `check` against it, and stops it. */
  async function withPreview(options: Parameters<typeof preview>[0], check: (url: string) => Promise<void>) {
    const server = await preview({ ...options, port: 0 });
    const address = server.address();
    try {
      await check(`http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`);
    } finally {
      server.close();
    }
  }

  it("serves a site's files, a folder's index.html with a trailing slash, and nothing outside it", async () => {
    project.write('.gh-pages/index.html', '<html>dashboard</html>\n');
    project.write('.gh-pages/test-cases/ui/index.html', '<html>ui</html>\n');
    project.write('.gh-pages/portal.json', '{}\n');
    await withPreview({ site }, async (url) => {
      assert.equal(await (await fetch(`${url}/`)).text(), '<html>dashboard</html>\n');
      const redirect = await fetch(`${url}/test-cases/ui`, { redirect: 'manual' });
      assert.equal(redirect.status, 301);
      assert.equal(redirect.headers.get('location'), '/test-cases/ui/');
      assert.equal(await (await fetch(`${url}/test-cases/ui/`)).text(), '<html>ui</html>\n');
      assert.equal((await fetch(`${url}/portal.json`)).headers.get('content-type'), 'application/json; charset=utf-8');
      assert.equal((await fetch(`${url}/portal.json`, { method: 'HEAD' })).status, 200);
      assert.equal((await fetch(`${url}/missing.json`)).status, 404);
      // The project's simpright.yml is one folder up: neither an encoded .. nor an encoded backslash reaches it.
      for (const escape of ['%2e%2e/simpright.yml', '..%5csimpright.yml', '%2e%2e%5csimpright.yml']) {
        const response = await fetch(`${url}/${escape}`);
        assert.ok([403, 404].includes(response.status), `${escape}: ${response.status}`);
      }
      assert.equal((await fetch(`${url}/`, { method: 'POST' })).status, 405);
    });
  });

  it("serves the sample site with this package's pages", async () => {
    await withPreview({ sample: true }, async (url) => {
      assert.match(await (await fetch(`${url}/`)).text(), /<title>Automation Portal<\/title>/);
      assert.match(await (await fetch(`${url}/test-cases/`)).text(), /<script src="layers.js">/, 'the Test Cases page');
      assert.match(await (await fetch(`${url}/test-cases/api/`)).text(), /location\.replace/, "a layer's old address forwards");
      assert.match(await (await fetch(`${url}/submit-scenario/`)).text(), /<title>Submit Scenario<\/title>/);
      assert.match(await (await fetch(`${url}/bugs/`)).text(), /<title>Bugs<\/title>/);
      assert.match(await (await fetch(`${url}/runs-schedule/`)).text(), /<title>Runs Schedule<\/title>/);
      assert.equal(((await (await fetch(`${url}/portal.json`)).json()) as { title: string }).title, 'Sample Shop');
      const font = await fetch(`${url}/portal-assets/fonts/ibm-plex-sans-latin-wght-normal.woff2`);
      assert.deepEqual([font.status, font.headers.get('content-type')], [200, 'font/woff2'], "the package's fonts, which the sample hasn't");
      assert.equal((await fetch(`${url}/portal-assets/%2e%2e/cli.js`)).status, 404, 'nothing else of the package');
    });
  });
});
