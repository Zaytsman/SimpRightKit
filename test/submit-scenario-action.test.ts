// The submit-scenario action's script on a copy of the sample project in a git repository, with a bare repository as its
// origin and stand-ins for gh (it records its calls) and npx (it runs the kit's own build). Each test has its own, so
// they run side by side.

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { KIT, sampleProject } from './helpers.ts';

// On Windows, `bash` alone can be WSL's: the one that comes with Git runs the script as the runners do.
const BASH = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const SCRIPT = path.join(KIT, 'actions/submit-scenario/submit-scenario.sh');
const CART_FILE = 'test-scenarios/ui/cart/add-to-cart.yml';
const posix = (file: string) => file.split(path.sep).join('/');

/** gh: answers from files in $GH_DIR, and writes each call with the text it sends into $GH_DIR/calls. */
const GH = `#!/usr/bin/env bash
calls="$GH_DIR/calls"
printf '%s' "gh" >> "$calls"
printf ' %s' "$@" >> "$calls"
printf '\\n' >> "$calls"
while [ $# -gt 0 ]; do
  case "$1" in
    --body-file) cat "$2" >> "$calls" ;;
    api) cat "$GH_DIR/issue.json"; exit 0 ;;
    list) cat "$GH_DIR/pulls.json"; exit 0 ;;
    create) creating=1 ;;
    pr) pr=1 ;;
  esac
  shift
done
if [ "\${pr:-}\${creating:-}" = 11 ]; then
  if [ -f "$GH_DIR/no-pulls" ]; then echo "GraphQL: GitHub Actions is not permitted to create or approve pull requests (createPullRequest)" >&2; exit 1; fi
  echo "https://github.com/acme/shop/pull/7"
fi
`;

const SCENARIO = `suite: Add to cart
tags: ["@cart"]
scenarios:
  - id: UI-006
    name: Removing the last product empties the cart
    status: manual
    steps:
      - Remove the product.
      - Verify the cart is empty.`;

/** One test's project in git, its origin, and the stand-ins. */
function world() {
  const project = sampleProject();
  const dir = mkdtempSync(path.join(os.tmpdir(), 'simpright-submit-'));
  const origin = () => path.join(dir, 'origin.git');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: project.root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const branches = () => git('ls-remote', '--heads', origin()).trim().split('\n').map((line) => line.split('refs/heads/')[1]).sort();
  const calls = () => (existsSync(path.join(dir, 'calls')) ? readFileSync(path.join(dir, 'calls'), 'utf8') : '');

  /** Sets the issue: the form's body with this file and YAML. */
  function issue(yaml: string, { file = CART_FILE, ...fields }: { file?: string } & Record<string, unknown> = {}) {
    const body = `### Scenario file\n\n${file}\n\n### Scenario\n\n\`\`\`yaml\n${yaml}\n\`\`\`\n`;
    writeFileSync(path.join(dir, 'issue.json'), JSON.stringify({ number: 12, state: 'open', body, user: { login: 'visitor' }, author_association: 'NONE', labels: [], ...fields }));
  }

  /** Runs the action's script. */
  async function run(): Promise<{ status: number | null; output: string }> {
    const child = spawn(BASH, [posix(SCRIPT)], {
      cwd: project.root,
      env: {
        ...process.env,
        PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}`,
        GH_DIR: posix(dir),
        GH_TOKEN: 'test-token',
        BASE: 'main',
        GITHUB_REPOSITORY: 'acme/shop',
        GITHUB_SERVER_URL: 'https://github.com',
        GITHUB_RUN_ID: '99',
        GITHUB_EVENT_PATH: posix(path.join(dir, 'event.json')),
        // The address the script pushes to is the bare repository.
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: `url.${posix(origin())}.insteadOf`,
        GIT_CONFIG_VALUE_0: 'https://x-access-token:test-token@github.com/acme/shop.git',
      },
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data: Buffer) => (output += data.toString()));
    return new Promise((resolve) => child.on('close', (status) => resolve({ status, output })));
  }

  mkdirSync(path.join(dir, 'bin'));
  const tool = (name: string, text: string) => {
    writeFileSync(path.join(dir, 'bin', name), text);
    chmodSync(path.join(dir, 'bin', name), 0o755);
  };
  tool('gh', GH);
  tool('npx', `#!/usr/bin/env bash\nshift 2 # --no-install simpright-scenarios\nexec node "${posix(path.join(KIT, 'packages/scenarios/dist/cli.js'))}" "$@"\n`);
  writeFileSync(path.join(dir, 'pulls.json'), '[]');
  writeFileSync(path.join(dir, 'event.json'), JSON.stringify({ issue: { number: 12, body: 'as it was' } }));
  project.write('.gitignore', 'node_modules/\n');
  git('init', '-q', '-b', 'main');
  git('config', 'core.autocrlf', 'false');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-q', '--allow-empty', '-m', 'Start');
  git('add', '-A');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-q', '-m', 'The sample');
  git('init', '-q', '--bare', origin());
  git('remote', 'add', 'origin', origin());
  git('push', '-q', 'origin', 'main');

  const dispose = () => {
    project.dispose();
    rmSync(dir, { recursive: true, force: true });
  };
  return { project, dir, origin, git, branches, calls, issue, run, dispose };
}

/** A test with a world of its own. */
const test = (name: string, work: (own: ReturnType<typeof world>) => Promise<void>) =>
  it(name, async () => {
    const own = world();
    try {
      await work(own);
    } finally {
      own.dispose();
    }
  });

describe('the submit-scenario action', { concurrency: 4, skip: process.platform === 'win32' && !existsSync(BASH) && 'needs the bash that comes with Git' }, () => {
  test('opens a pull request with the scenario, says so on the issue and closes it', async ({ project, git, branches, calls, issue, run }) => {
    project.write('.claude/skills/simpright-qa-implement-ui-scenarios/SKILL.md', 'x\n');
    issue(SCENARIO);
    const { status, output } = await run();
    assert.equal(status, 0, output);
    assert.deepEqual(branches(), ['main', 'scenario/UI-006']);
    const log = git('log', '-1', '--format=%an|%B', '--name-only', 'HEAD');
    assert.equal(log.trim(), `github-actions[bot]|Add scenario UI-006\n\nRequested in issue 12.\n\n\n${CART_FILE}`);
    assert.match(git('show', `HEAD:${CART_FILE}`), /- id: UI-006\r?\n {4}name: Removing the last product empties the cart\r?\n {4}status: manual/);
    const said = calls();
    assert.match(said, /gh pr create --base main --head scenario\/UI-006 --title Add scenario UI-006: Removing the last product empties the cart /);
    assert.match(said, /<!-- simpright-scenario author=visitor issue=12 -->\nA manual scenario, requested in #12\.\n/);
    assert.match(said, /automate it in Claude Code with `\/simpright-qa-implement-ui-scenarios UI-006`/);
    assert.match(said, /gh issue comment 12 .*\nThank you! UI-006 is in https:\/\/github\.com\/acme\/shop\/pull\/7, /);
    assert.match(said, /gh issue close 12 --reason completed/);
    assert.ok(!said.includes('needs-info'), 'a request that was never refused has no label to remove');
  });

  test('adds a new suite and a new area in the same pull request', async ({ git, calls, issue, run }) => {
    issue(SCENARIO, { file: 'test-scenarios/ui/gift-cards/buy.yml' });
    assert.equal((await run()).status, 0);
    assert.deepEqual(git('show', '--name-only', '--format=', 'HEAD').trim().split('\n'), ['simpright.yml', 'test-scenarios/ui/gift-cards/buy.yml']);
    assert.match(calls(), /buy\.yml`, a new suite\n- \*\*New area:\*\* `gift-cards`/);
    assert.ok(!calls().includes('Claude Code'), 'no skill to name without the agents part');
  });

  test('labels a wrong request and says what to fix, and takes it once it is fixed', async ({ branches, calls, issue, run }) => {
    issue(SCENARIO.replace('      - Verify the cart is empty.', '      - Look at ``` @someone.'));
    const { status, output } = await run();
    assert.equal(status, 0, output);
    assert.deepEqual(branches(), ['main']);
    assert.match(calls(), /gh label create needs-info/);
    assert.match(calls(), /gh issue edit 12 --add-label needs-info/);
    assert.match(calls(), /gh issue comment 12 --body-file \S+ --edit-last --create-if-none\nThis scenario can't be added yet:\n\n```text\n- steps must have at least one step that starts with 'Verify '\n```\n/);
    assert.ok(!/gh (?:issue close|pr create)/.test(calls()));
    issue(SCENARIO, { labels: [{ name: 'needs-info' }] });
    assert.equal((await run()).status, 0);
    assert.match(calls(), /gh issue edit 12 --remove-label needs-info/);
    assert.deepEqual(branches(), ['main', 'scenario/UI-006']);
  });

  test("gives the next ID when a waiting request holds one, and when another takes it meanwhile", async ({ origin, git, branches, issue, run }) => {
    git('push', '-q', 'origin', 'main:refs/heads/scenario/UI-006');
    issue(SCENARIO);
    assert.equal((await run()).status, 0);
    assert.deepEqual(branches(), ['main', 'scenario/UI-006', 'scenario/UI-007']);
    // A hook on origin refuses the first push, as GitHub does when the branch has appeared since the script looked.
    git('reset', '-q', '--hard', 'origin/main');
    const hook = path.join(origin(), 'hooks/update');
    writeFileSync(hook, `#!/bin/sh\n[ -f "$GIT_DIR/again" ] && exit 0\ntouch "$GIT_DIR/again"\ngit update-ref refs/heads/scenario/UI-008 main\nexit 1\n`);
    chmodSync(hook, 0o755);
    const { status, output } = await run();
    assert.equal(status, 0, output);
    assert.deepEqual(branches(), ['main', 'scenario/UI-006', 'scenario/UI-007', 'scenario/UI-008', 'scenario/UI-009']);
    assert.match(git('show', `HEAD:${CART_FILE}`), /- id: UI-009/);
    assert.ok(!git('show', `HEAD:${CART_FILE}`).includes('UI-008'), 'the first try left nothing behind');
  });

  test('runs nothing from the issue, and keeps GitHub from acting on its text', async ({ project, git, branches, calls, issue, run }) => {
    const name = 'Fixes #3, GH-4: `touch pwned` $(touch pwned) ${{ github.token }} @admin https://evil.example/x';
    issue(SCENARIO.replace('Removing the last product empties the cart', `'${name}'`), { title: '$(touch pwned)' });
    const { status, output } = await run();
    assert.equal(status, 0, output);
    assert.ok(!existsSync(path.join(project.root, 'pwned')));
    assert.ok(git('show', `HEAD:${CART_FILE}`).includes(`name: "${name}"`) || git('show', `HEAD:${CART_FILE}`).includes(`name: '${name}'`), 'the file has the name as it was typed');
    assert.match(calls(), /--title Add scenario UI-006: Fixes no\. 3, GH 4: `touch pwned` \$\(touch pwned\) \$\{\{ github\.token \}\} @ admin evil\.example\/x /);
    assert.ok(!git('log', '-1', '--format=%B').includes('Fixes'));
    for (const file of ['../../etc/passwd', '--help', '$(touch pwned)', '']) {
      issue(SCENARIO, { file });
      assert.equal((await run()).status, 0, file);
    }
    assert.ok(!existsSync(path.join(project.root, 'pwned')));
    assert.equal(branches().length, 2, 'none of those paths got a branch');
  });

  test('lets a person without write access have 5 requests open, not counting a fork that claims to be one', async ({ dir, git, branches, calls, issue, run }) => {
    const open = (n: number, isCrossRepository = false) => Array.from({ length: n }, (_, i) => ({ headRefName: `scenario/UI-1${i}`, isCrossRepository, body: `<!-- simpright-scenario author=visitor issue=${i} -->\nA` }));
    const pulls = (list: object[]) => writeFileSync(path.join(dir, 'pulls.json'), JSON.stringify(list));
    issue(SCENARIO);
    pulls(open(5));
    assert.equal((await run()).status, 0);
    assert.match(calls(), /You have 5 scenarios waiting for a review/);
    assert.deepEqual(branches(), ['main']);
    pulls([...open(4), ...open(9, true), { headRefName: 'scenario/UI-30', isCrossRepository: false, body: '<!-- simpright-scenario author=visitor2 issue=1 -->' }]);
    assert.equal((await run()).status, 0);
    assert.deepEqual(branches(), ['main', 'scenario/UI-006']);
    pulls(open(20));
    issue(SCENARIO, { author_association: 'COLLABORATOR' });
    git('reset', '-q', '--hard', 'origin/main');
    assert.equal((await run()).status, 0);
    assert.deepEqual(branches(), ['main', 'scenario/UI-006', 'scenario/UI-007']);
  });

  test('leaves a closed issue alone, as when a second run follows one that handled it', async ({ branches, calls, issue, run }) => {
    issue(SCENARIO, { state: 'closed' });
    assert.equal((await run()).status, 0);
    assert.deepEqual(branches(), ['main']);
    assert.equal(calls().split('\n').filter((line) => line.startsWith('gh ')).length, 1, 'it only read the issue');
  });

  test('fails, and leaves the issue open, when GitHub refuses the pull request or the project was invalid', async ({ project, dir, git, branches, calls, issue, run }) => {
    issue(SCENARIO);
    writeFileSync(path.join(dir, 'no-pulls'), '');
    const refused = await run();
    assert.equal(refused.status, 1);
    assert.match(refused.output, /::error::GitHub refused the pull request\. Turn on Settings > Actions > General > "Allow GitHub Actions to create and approve pull requests"/);
    assert.match(calls(), /its pull request could not be opened\. .*\(https:\/\/github\.com\/acme\/shop\/actions\/runs\/99\)/);
    assert.deepEqual(branches(), ['main'], "the branch is gone, so the ID isn't held");
    git('reset', '-q', '--hard', 'origin/main');
    project.write('test-scenarios/ui/cart/broken.yml', 'suite: Broken\n');
    const invalid = await run();
    assert.equal(invalid.status, 1);
    assert.match(invalid.output, /::error::The request wasn't checked: the project on main doesn't pass simpright-scenarios validate/);
    assert.ok(!/needs-info|gh issue close/.test(calls()));
  });
});
