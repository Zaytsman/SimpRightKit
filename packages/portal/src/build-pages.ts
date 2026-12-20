// build-pages: builds the portal's pages into a site folder: the Test Cases page (test-cases/), the Submit Scenario page
// (submit-scenario/), the Bugs page (bugs/, when simpright.yml has paths.bugs) and the dashboard (index.html,
// portal.json, and its Runs Schedule page, runs-schedule/). Only the pages parts.portal turns on (testCases,
// submitScenario, bugs); the dashboard is always built. The rest of the site is the test runs' (publish-run). On CI a
// step runs it between the gh-pages checkout and the push, and a pull request's checks can run it to see that the pages
// still build; it runs wherever Node does.
//
// It replaces these pages' whole folders, so a layer or a page that's no longer there disappears too. It also
// builds the run summaries of report families that have none yet (src/run-summaries.ts), so a dashboard change
// published here finds its data before the next run.

import { rmSync } from 'node:fs';
import path from 'node:path';
import { submitsScenarios, type Config } from 'simpright/config';
import { buildBugs } from './bugs.ts';
import { buildCoverageTotals, buildFamily, familiesWithoutHistory } from './run-summaries.ts';
import { writeDashboard } from './site.ts';
import { buildSubmitScenario } from './submit-scenario.ts';
import { buildTestCases } from './test-cases.ts';

/** Builds the pages of the project in `root` into `site`; see the top of this file. */
export function buildPages(root: string, config: Config, siteDir: string): void {
  const site = path.resolve(siteDir);
  // A project without the portal part that runs the command itself gets the Test Cases and Bugs pages.
  const pages = config.parts?.portal || { testCases: true, bugs: true };
  const submit = submitsScenarios(config);
  for (const folder of ['test-cases', 'submit-scenario', 'bugs']) rmSync(path.join(site, folder), { recursive: true, force: true });
  if (pages.testCases) buildTestCases(root, config, path.join(site, 'test-cases'), submit ? '../submit-scenario/index.html' : undefined);
  if (submit) buildSubmitScenario(root, config, path.join(site, 'submit-scenario'));
  if (pages.bugs) buildBugs(root, config, path.join(site, 'bugs'));
  familiesWithoutHistory(site).forEach((family) => buildFamily(site, family));
  buildCoverageTotals(site);
  writeDashboard(root, config, site);
}
