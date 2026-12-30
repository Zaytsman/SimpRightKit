// The setup skill's look at an app's start page (plugins/simpright/skills/setup/scripts/test-ids.mjs), as far as it
// goes without a page: a wrong address, and one that doesn't open. The E2E's init cases run it on one (e2e/start-page.mjs).

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { describe, it } from 'node:test';
import { KIT } from './helpers.ts';

const SCRIPT = path.join(KIT, 'plugins/simpright/skills/setup/scripts/test-ids.mjs');
const run = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: KIT, encoding: 'utf8' });

describe("the setup's look at the start page", () => {
  it('wants a web address', () => {
    for (const args of [[], ['shop.example.com'], ['file:///etc/hosts']]) {
      const { status, stderr } = run(...args);
      assert.equal(status, 2, args.join(' '));
      assert.match(stderr, /^Usage: /);
    }
  });

  it("says that it couldn't look, in one line, when the page doesn't open or there's no browser", () => {
    // Port 9 is one that browsers refuse, so nothing leaves the machine.
    const { status, stdout, stderr } = run('http://127.0.0.1:9/');
    assert.equal(status, 1, stderr);
    assert.match(stdout, /^Not checked: [^\n]+\n$/);
  });
});
