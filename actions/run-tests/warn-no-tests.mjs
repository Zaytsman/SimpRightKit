// Warns, as an annotation on the workflow run, when a Playwright run found no test: with --pass-with-no-tests it passes,
// so nothing else says that it tested nothing. Usage: node warn-no-tests.mjs <Playwright's JSON report>. It never fails
// the run: a missing report (a project without the json reporter) says nothing.

import { existsSync, readFileSync } from 'node:fs';

const [report] = process.argv.slice(2);
if (report && existsSync(report)) {
  const { stats = {} } = JSON.parse(readFileSync(report, 'utf8'));
  const found = ['expected', 'unexpected', 'flaky', 'skipped'].reduce((sum, outcome) => sum + (stats[outcome] ?? 0), 0);
  if (found === 0) {
    console.log("::warning title=No tests::This run found no test, so it tested nothing. Normal while the project has no tests yet; otherwise check the run's project, paths and grep.");
  }
}
