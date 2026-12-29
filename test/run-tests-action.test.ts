// The run-tests action when a run finds no test: it passes, and warns.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { parse } from 'yaml';
import { KIT } from './helpers.ts';

const ACTION = path.join(KIT, 'actions/run-tests');

/** What the warning script prints for a Playwright JSON report, or for none. */
function warning(report?: unknown): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'simpright-run-tests-'));
  try {
    const file = path.join(dir, 'results.json');
    if (report !== undefined) writeFileSync(file, JSON.stringify(report));
    return execFileSync(process.execPath, [path.join(ACTION, 'warn-no-tests.mjs'), file], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('the run-tests action', () => {
  it('lets a run without tests pass, then looks for its warning', () => {
    const action = parse(readFileSync(path.join(ACTION, 'action.yml'), 'utf8')) as { runs: { steps: { name: string; run: string }[] } };
    const { run } = action.runs.steps.find((step) => step.name === 'Run tests')!;
    assert.match(run, /playwright test --pass-with-no-tests /);
    assert.match(run, /warn-no-tests\.mjs" test-results\/results\.json/);
  });

  it('warns about a run that found no test', () => {
    assert.match(warning({ stats: { expected: 0, unexpected: 0, flaky: 0, skipped: 0 } }), /^::warning title=No tests::/);
  });

  it('says nothing about a run with tests, skipped ones too, or without a report', () => {
    for (const outcome of ['expected', 'unexpected', 'flaky', 'skipped']) {
      assert.equal(warning({ stats: { expected: 0, unexpected: 0, flaky: 0, skipped: 0, [outcome]: 1 } }), '', outcome);
    }
    assert.equal(warning(), '', 'no report');
  });
});
