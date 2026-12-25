// Writing a portal site folder (a gh-pages checkout, or any folder): its pages with their theme, the dashboard that
// every publish refreshes, the files the pages load, the site's layout version, and the folder copy the commands share.
// Pushing the folder is the CI step's job.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeCron, projectPath, repositoryUrl, type Config, type Portal } from 'simpright/config';

/** The pages this package ships, without their theme: dashboard.html is the site's index.html. */
const PAGES_DIR = fileURLToPath(new URL('../pages/', import.meta.url));
export type PageFile = 'dashboard.html' | 'test-cases.html' | 'test-cases-layer.html' | 'submit-scenario.html' | 'bugs.html' | 'runs-schedule.html';
/** Where a page takes its theme: the lines that pages/theme.css and pages/theme.js replace. */
const THEME_LINES = { 'theme.css': /^ *\/\* theme\.css: src\/site\.ts puts it here\. \*\/\r?\n/m, 'theme.js': /^ *\/\/ theme\.js: src\/site\.ts puts it here\.\r?\n/m };
/** Chart.js and the fonts, which the kit's build gathers (its scripts/portal-assets.ts), and their folder in a site. */
export const ASSETS_DIR = fileURLToPath(new URL('../dist/assets/', import.meta.url));
export const SITE_ASSETS = 'portal-assets';
/** Changes when the format changes, so a page can tell an older portal.json apart. */
const PORTAL_FORMAT_VERSION = 1;
/** The site's layout (the folders and files described in publish-run.ts); a later version can migrate older sites. */
const SITE_LAYOUT_VERSION = 1;

/** One of the package's pages as a site has it: with the theme in it, so the page is whole on its own. */
export function pageHtml(page: PageFile): string {
  return Object.entries(THEME_LINES).reduce(
    (html, [file, line]) => html.replace(line, () => readFileSync(path.join(PAGES_DIR, file), 'utf8')),
    readFileSync(path.join(PAGES_DIR, page), 'utf8'),
  );
}

/** Writes one of the package's pages into `dir` as its index.html. */
export function writePage(page: PageFile, dir: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'index.html'), pageHtml(page));
}

/** The brand the portal pages show (portal.json, and the Test Cases and Bugs data files). */
export function portalBrand(portal: Portal): Pick<Portal, 'title' | 'titleAccent' | 'tagline'> {
  return { title: portal.title, titleAccent: portal.titleAccent, tagline: portal.tagline };
}

/** When the pages were built: SOURCE_DATE_EPOCH (seconds) when it's set, for builds that must be reproducible, else now. */
export function buildTime(): string {
  const epoch = process.env.SOURCE_DATE_EPOCH;
  return (epoch && /^\d+$/.test(epoch) ? new Date(Number(epoch) * 1000) : new Date()).toISOString();
}

/**
 * portal.json, what the dashboard (index.html) shows: its brand and description and the health thresholds
 * (simpright.yml portal), the test runs it lists (simpright.yml runs) and the repository it links to.
 */
export function portalConfig(root: string, config: Config, site?: string) {
  const { portal, runs } = config;
  if (!portal || !runs) throw new Error('simpright.yml needs a portal section and runs to build the portal.');
  return {
    formatVersion: PORTAL_FORMAT_VERSION,
    ...portalBrand(portal),
    description: portal.description,
    repository: repositoryUrl(root),
    // The side panel links the repository's wiki only when the project publishes one (simpright.yml parts.wiki).
    wiki: config.parts?.wiki === true,
    healthThreshold: portal.healthThreshold ?? {},
    // Only what the page shows: the Latest reports links, the Run history rows and the layers' regressions. With the
    // site at hand, whether each run has a report there yet: the page links and loads only those (a fresh project's
    // portal has none), and fetches the coverage totals only when the site has them.
    runs: runs.map(({ id, label, note, trend }) => ({ id, label, note, trend, ...(site ? { published: existsSync(path.join(site, `${id}-history.json`)) } : {}) })),
    ...(site ? { coverage: existsSync(path.join(site, 'latest', 'api-coverage', 'totals.json')) } : {}),
    // The pages the dashboard links: the ones the site has (build-pages), so a publish without them links none.
    ...(site
      ? {
          testCases: existsSync(path.join(site, 'test-cases', 'layers.js')),
          submitScenario: existsSync(path.join(site, 'submit-scenario', 'submit-data.js')),
          bugs: existsSync(path.join(site, 'bugs', 'bugs-data.js')),
        }
      : {}),
  };
}

/**
 * The Runs Schedule page (runs-schedule/), which belongs to the dashboard: every test run with its schedule
 * (simpright.yml runs), the schedule in words when describeCron knows it, and its workflow on GitHub. The page works out
 * each next start itself, in the reader's time. The data is a script, not JSON, so the page also opens from disk.
 */
function writeRunsSchedule(root: string, config: Config, site: string) {
  const { portal, runs = [] } = config;
  // GitHub runs only the workflows at the repository's root, so a run whose file isn't there has nothing to link.
  const workflowUrl = (file: string) =>
    projectPath(root) === '' && existsSync(path.join(root, '.github/workflows', file)) ? `${repositoryUrl(root)}/actions/workflows/${file}` : undefined;
  const data = {
    portal: portal ? portalBrand(portal) : undefined,
    runs: runs.map(({ id, label, note, schedule, workflow }) => ({
      id,
      label,
      note,
      schedule,
      when: schedule ? describeCron(schedule) : undefined,
      workflowUrl: workflowUrl(workflow ?? `${id}.yml`),
    })),
  };
  const dir = path.join(site, 'runs-schedule');
  writePage('runs-schedule.html', dir);
  writeFileSync(path.join(dir, 'schedule-data.js'), `// Generated by @simpright/portal; do not edit.\nwindow.RUNS_SCHEDULE = ${JSON.stringify(data, null, 1)};\n`);
}

/**
 * Writes the dashboard into the site: index.html, its portal.json, the Runs Schedule page, portal-assets/ (Chart.js and
 * the fonts, for every page), .nojekyll (serve the files as they are, without Jekyll) and, when the site has none yet,
 * site.json with the layout version.
 */
export function writeDashboard(root: string, config: Config, site: string) {
  const portal = portalConfig(root, config, site);
  writePage('dashboard.html', site);
  replaceDir(ASSETS_DIR, path.join(site, SITE_ASSETS));
  writeFileSync(path.join(site, 'portal.json'), `${JSON.stringify(portal, null, 2)}\n`);
  writeRunsSchedule(root, config, site);
  const noJekyll = path.join(site, '.nojekyll');
  if (!existsSync(noJekyll)) writeFileSync(noJekyll, '');
  const siteInfo = path.join(site, 'site.json');
  if (!existsSync(siteInfo)) writeFileSync(siteInfo, `${JSON.stringify({ layoutVersion: SITE_LAYOUT_VERSION }, null, 2)}\n`);
  console.log(`Dashboard: index.html and portal.json (${portal.runs.length} runs) -> ${path.relative(process.cwd(), site).split(path.sep).join('/') || '.'}/`);
}

/** Replaces the `target` folder with a copy of the `source` folder. */
export function replaceDir(source: string, target: string) {
  rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true });
}
