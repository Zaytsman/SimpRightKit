// simpright upgrade (src/upgrade.ts): the core files move to a newer SimpRightTemplate version only while they're the
// recorded version's, simpright.yml gets the new version's template and core (with its comments), and nothing else
// changes. A temporary project, with a fetch that serves two made-up versions of the template.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import type { Config } from '../src/config.ts';
import { upgrade, upgradeReport, type UpgradeOptions } from '../src/upgrade.ts';

const CONFIG = `# The project's config.
template: v0.1.0                  # the template version

paths:
  scenarios: test-scenarios

# The framework's core.
core:
  files:
    - src/core.ts                 # a core file
    - docs/rules.md
    - src/gone.ts
  seams:
    - src/roles.ts

ci:
  node: 24
`;

const V2_CONFIG = `template: v0.2.0
core:
  files:
    - src/core.ts                 # the core, as v0.2.0 lists it
    - docs/rules.md
    - docs/new.md                 # new in v0.2.0
  seams:
    - src/roles.ts
    - src/project.ts
`;

/** The template's files by tag; a file that isn't listed answers 404, as raw.githubusercontent.com does. */
const TEMPLATE: Record<string, Record<string, string>> = {
  'v0.1.0': { 'src/core.ts': 'export const core = 1;\n', 'docs/rules.md': '# Rules\n', 'src/gone.ts': 'export const gone = 1;\n', 'simpright.yml': CONFIG },
  'v0.2.0': { 'src/core.ts': 'export const core = 2;\n', 'docs/rules.md': '# Rules\n', 'docs/new.md': '# New\n', 'simpright.yml': V2_CONFIG },
};

/**
 * Files outside the core that the template changed too, with their text in v0.1.0 and v0.2.0 (none when v0.2.0 moved
 * the file). A project has only the ones its test gives it.
 */
const CHANGED_TOO: Record<string, [string, string?]> = {
  '.claude/skills/x/SKILL.md': ['# Skill 1\n', '# Skill 2\n'],
  '.github/workflows/tests.yml': ['- uses: a/b@111 # v1\n', '- uses: a/b@222 # v2\n'],
  'CLAUDE.md': ['# Rules\n', '# Rules\n\nNever edit a core file.\n'],
  'README.md': ['# Template 0.1\n', '# Template 0.2\n'],
  'docs/index.md': ['# The docs, elsewhere\n', '# The docs, here\n'],
  'docs/moved.md': ['# A page\n'],
  'docs/taken.md': ['# Old\n', '# New\n'],
  'package.json': ['{ "version": "0.1.0" }\n', '{ "version": "0.2.0" }\n'],
};

/** The template's tags as GitHub's API lists them: another major version and a pre-release are never the default. */
const TAGS = [{ name: 'v1.0.0' }, { name: 'v0.10.0-rc.1' }, { name: 'v0.2.0' }, { name: 'v0.1.0' }];
const API_URL = 'https://api.github.com/repos/Zaytsman/SimpRightTemplate';
const TAGS_URL = `${API_URL}/tags`;

/** What GitHub's API answers for the two versions' comparison. */
const COMPARE_URL = `${API_URL}/compare/v0.1.0...v0.2.0`;
const COMPARISON = {
  files: [
    { status: 'modified', filename: 'src/core.ts' },
    { status: 'added', filename: 'docs/new.md' },
    { status: 'removed', filename: 'src/gone.ts' },
    { status: 'modified', filename: 'simpright.yml' },
    ...Object.entries(CHANGED_TOO).map(([file, [, after]]) =>
      after === undefined ? { status: 'renamed', filename: 'docs/elsewhere.md', previous_filename: file } : { status: 'modified', filename: file },
    ),
  ],
};

const templateFetch = (async (url: string | URL) => {
  if (String(url).startsWith(TAGS_URL)) return Response.json(TAGS);
  if (String(url) === COMPARE_URL) return Response.json(COMPARISON);
  const [, tag, file] = /\/refs\/tags\/([^/]+)\/(.+)$/.exec(String(url)) ?? [];
  const text = tag && file ? (TEMPLATE[tag]?.[file] ?? CHANGED_TOO[file]?.[tag === 'v0.1.0' ? 0 : 1]) : undefined;
  return text === undefined ? new Response('404: Not Found', { status: 404 }) : new Response(text);
}) as typeof fetch;

/** The same, with GitHub's API refusing the requests that start with `refused`. */
const limitedFetch = (refused: string) =>
  (async (url: string | URL) =>
    String(url).startsWith(refused) ? new Response('rate limited', { status: 403, statusText: 'Forbidden' }) : templateFetch(url)) as typeof fetch;

const config = (template = 'v0.1.0'): Config =>
  ({ template, core: { files: ['src/core.ts', 'docs/rules.md', 'src/gone.ts'], seams: ['src/roles.ts'] } }) as unknown as Config;

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** A project whose core is the template's v0.1.0, with the files in `own` next to it. */
function project(own: Record<string, string> = {}): string {
  const root = mkdtempSync(path.join(os.tmpdir(), 'simpright-upgrade-'));
  roots.push(root);
  const files = { ...TEMPLATE['v0.1.0'], 'src/roles.ts': "export const ROLES = ['default'] as const;\n", ...own };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  }
  return root;
}

const run = (root: string, options: UpgradeOptions = {}, template = 'v0.1.0') => upgrade(root, config(template), { fetch: templateFetch, template: 'v0.2.0', ...options });
const read = (root: string, file: string) => readFileSync(path.join(root, file), 'utf8');

describe('simpright upgrade', () => {
  it('writes the new version core files and its template and core in simpright.yml, and nothing else', async () => {
    const root = project();
    const result = await run(root);
    assert.deepEqual(result.problems, []);
    assert.equal(result.written, true);
    assert.deepEqual(result.changed, ['src/core.ts']);
    assert.deepEqual(result.added, ['docs/new.md']);
    assert.deepEqual(result.dropped, ['src/gone.ts']);
    assert.deepEqual(result.missingSeams, ['src/project.ts']);
    assert.equal(read(root, 'src/core.ts'), 'export const core = 2;\n');
    assert.equal(read(root, 'docs/new.md'), '# New\n');
    assert.equal(read(root, 'src/gone.ts'), 'export const gone = 1;\n', 'a file dropped from the core stays');
    assert.equal(read(root, 'src/roles.ts'), "export const ROLES = ['default'] as const;\n", 'the seams stay');
    const yaml = read(root, 'simpright.yml');
    assert.match(yaml, /^template: v0\.2\.0 {18}# the template version$/m, 'template changes in place, its comment kept at its column');
    assert.match(yaml, /# The framework's core\.\ncore:\n {2}files:\n {4}- src\/core\.ts {17}# the core, as v0\.2\.0 lists it\n/, "core is v0.2.0's, the comment above it the project's");
    assert.match(yaml, /- docs\/new\.md {17}# new in v0\.2\.0\n {2}seams:\n {4}- src\/roles\.ts\n {4}- src\/project\.ts\n\nci:\n {2}node: 24\n$/, 'the keys after core stay');
    assert.match(yaml, /^paths:\n {2}scenarios: test-scenarios$/m);
    const report = upgradeReport(result).join('\n');
    assert.match(report, /Moved the core files from SimpRightTemplate v0\.1\.0 to v0\.2\.0/);
    assert.match(report, /src\/project\.ts: a seam the new core imports/);
    assert.deepEqual(result.own, []);
    assert.doesNotMatch(report, /template changed too/, 'nothing to say about files the project does not have');
  });

  it("names the project's own files that the template changed too, and leaves them as they are", async () => {
    const own = {
      'CLAUDE.md': '# Rules\n\nOur own.\n',
      'docs/index.md': '# The docs, elsewhere\r\n',
      'docs/moved.md': '# A page\n',
      'docs/taken.md': '# New\n',
      // Never named: apply writes the skill, Dependabot the pins, the setup the README, npm the package files.
      '.claude/skills/x/SKILL.md': '# Skill 1\n',
      '.simpright/state.json': JSON.stringify({ kit: '0.1.0', files: { '.claude/skills/x/SKILL.md': 'sha256-1' } }),
      '.github/workflows/tests.yml': '- uses: a/b@111 # v1\n',
      'README.md': '# Shop tests\n',
      'package.json': '{ "version": "0.1.0" }\n',
    };
    const root = project(own);
    for (const dryRun of [true, false]) {
      const result = await run(root, { dryRun });
      assert.deepEqual(result.own, [
        { file: 'CLAUDE.md', replaceable: false },
        { file: 'docs/index.md', replaceable: true },
        { file: 'docs/moved.md', replaceable: false },
      ]);
      const report = upgradeReport(result, { dryRun }).join('\n');
      assert.match(report, /^Your own files that the template changed too/m);
      assert.match(report, /copy v0\.2\.0's \(1\): docs\/index\.md$/m);
      assert.match(report, /compare.* \(2\): CLAUDE\.md, docs\/moved\.md$/m);
      assert.match(report, /https:\/\/github\.com\/Zaytsman\/SimpRightTemplate\/compare\/v0\.1\.0\.\.\.v0\.2\.0$/m);
    }
    for (const [file, text] of Object.entries(own)) assert.equal(read(root, file), text, `${file} stays as it is`);
  });

  it("upgrades all the same when GitHub doesn't give the comparison, and links it", async () => {
    const result = await run(project({ 'CLAUDE.md': '# Rules\n' }), { fetch: limitedFetch(COMPARE_URL) });
    assert.deepEqual(result.problems, []);
    assert.equal(result.written, true);
    assert.deepEqual(result.own, []);
    assert.match(
      upgradeReport(result).join('\n'),
      /^Couldn't list your own files that the template changed too \(.*403 Forbidden\).*\/compare\/v0\.1\.0\.\.\.v0\.2\.0$/m,
    );
  });

  it('writes nothing with --dry-run, and shows the diffs', async () => {
    const root = project();
    const result = await run(root, { dryRun: true });
    assert.equal(result.written, false);
    assert.deepEqual(result.changed, ['src/core.ts']);
    assert.equal(read(root, 'src/core.ts'), 'export const core = 1;\n');
    assert.equal(existsSync(path.join(root, 'docs/new.md')), false);
    assert.equal(read(root, 'simpright.yml'), CONFIG);
    const report = upgradeReport(result, { dryRun: true }).join('\n');
    assert.match(report, /^Would move the core files/);
    assert.match(report, /-export const core = 1;\n\+export const core = 2;/);
    assert.match(report, /-template: v0\.1\.0/);
  });

  it('stops when a core file is no longer the recorded version, and writes nothing', async () => {
    const root = project();
    writeFileSync(path.join(root, 'src/core.ts'), 'export const core = 99;\n');
    const result = await run(root);
    assert.deepEqual(result.problems, ['src/core.ts: differs (SimpRightTemplate v0.1.0)']);
    assert.match(result.hints[0]!, /undo the change, or move the code into the project's own files/);
    assert.equal(result.written, false);
    assert.equal(read(root, 'simpright.yml'), CONFIG);
  });

  it('does nothing at the same version, and refuses an older one', async () => {
    const root = project();
    const same = await run(root, { template: 'v0.1.0' });
    assert.deepEqual(same.problems, []);
    assert.equal(same.written, false);
    assert.match(upgradeReport(same).join('\n'), /already: nothing to do/);
    const older = await run(root, { template: 'v0.0.9' });
    assert.match(older.problems[0]!, /v0\.0\.9 isn't newer than v0\.1\.0/);
  });

  it("moves to the newest template tag of the kit's major version by default", async () => {
    const byDefault = await upgrade(project(), config(), { fetch: templateFetch, kitVersion: '0.5.0' });
    assert.equal(byDefault.to, 'v0.2.0', 'not v1.0.0 (another major version) nor a pre-release');
    assert.equal(byDefault.written, true);
    const noKit = await upgrade(project(), config(), { fetch: templateFetch });
    assert.match(noKit.problems[0]!, /pass --template <tag>/);
    const noTag = await upgrade(project(), config(), { fetch: templateFetch, kitVersion: '7.1.0' });
    assert.match(noTag.problems[0]!, /no v7\.x\.y tag yet/);
    const unread = await upgrade(project(), config(), { fetch: limitedFetch(TAGS_URL), kitVersion: '0.5.0' });
    assert.match(unread.problems[0]!, /Couldn't read SimpRightTemplate's tags: .*403 Forbidden\. Pass --template <tag>\./);
    assert.equal(unread.written, false);
  });

  it('names a tag the template does not have', async () => {
    const result = await run(project(), { template: 'v9.9.9' });
    assert.match(result.problems[0]!, /SimpRightTemplate has no tag v9\.9\.9/);
  });
});
