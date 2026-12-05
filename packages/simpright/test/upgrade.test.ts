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

/** The template's tags as GitHub's API lists them: another major version and a pre-release are never the default. */
const TAGS = [{ name: 'v1.0.0' }, { name: 'v0.10.0-rc.1' }, { name: 'v0.2.0' }, { name: 'v0.1.0' }];
const TAGS_URL = 'https://api.github.com/repos/Zaytsman/SimpRightTemplate/tags';

const templateFetch = (async (url: string | URL) => {
  if (String(url).startsWith(TAGS_URL)) return Response.json(TAGS);
  const match = /\/refs\/tags\/([^/]+)\/(.+)$/.exec(String(url));
  const text = match ? TEMPLATE[match[1]!]?.[match[2]!] : undefined;
  return text === undefined ? new Response('404: Not Found', { status: 404 }) : new Response(text);
}) as typeof fetch;

const config = (template = 'v0.1.0'): Config =>
  ({ template, core: { files: ['src/core.ts', 'docs/rules.md', 'src/gone.ts'], seams: ['src/roles.ts'] } }) as unknown as Config;

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** A project whose core is the template's v0.1.0. */
function project(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), 'simpright-upgrade-'));
  roots.push(root);
  const files = { ...TEMPLATE['v0.1.0'], 'src/roles.ts': "export const ROLES = ['default'] as const;\n" };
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
    const limited = (async (url: string | URL) =>
      String(url).startsWith(TAGS_URL) ? new Response('rate limited', { status: 403, statusText: 'Forbidden' }) : templateFetch(url)) as typeof fetch;
    const unread = await upgrade(project(), config(), { fetch: limited, kitVersion: '0.5.0' });
    assert.match(unread.problems[0]!, /Couldn't read SimpRightTemplate's tags: .*403 Forbidden\. Pass --template <tag>\./);
    assert.equal(unread.written, false);
  });

  it('names a tag the template does not have', async () => {
    const result = await run(project(), { template: 'v9.9.9' });
    assert.match(result.problems[0]!, /SimpRightTemplate has no tag v9\.9\.9/);
  });
});
