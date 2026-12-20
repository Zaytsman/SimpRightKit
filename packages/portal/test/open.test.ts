// simpright-portal open on local git repositories: an origin with a gh-pages branch, and clones of it.

import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { OpenError, openPortal } from '../src/open.ts';
import { serverUrl } from '../src/serve.ts';

const CLI = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
/** Bytes that a text conversion would change. */
const BINARY = Buffer.from([0, 13, 10, 255, 10, 0, 200]);

let folder: string;
let origin: string;
/** A checkout of gh-pages that publishes to origin, as CI does. */
let publisher: string;
let clone: string;

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** Commits `files` on gh-pages and pushes them; `rewrite` replaces the branch's history, as the monthly squash does. */
function publish(files: Record<string, string | Buffer>, { rewrite = false } = {}) {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(publisher, file)), { recursive: true });
    writeFileSync(path.join(publisher, file), content);
  }
  git(publisher, '-c', 'core.autocrlf=false', 'add', '-A');
  git(publisher, 'commit', '-q', ...(rewrite ? ['--amend'] : []), '-m', 'Publish');
  git(publisher, 'push', '-q', '--force', 'origin', 'gh-pages');
  return git(publisher, 'rev-parse', 'HEAD');
}

/** Opens the portal from `cwd` on a free port, runs `check` against it, and stops it. */
async function withPortal(cwd: string, check: (url: string, commit: string) => Promise<void>) {
  const { server, commit } = await openPortal({ port: 0, cwd, quiet: true });
  try {
    await check(serverUrl(server), commit);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
const text = async (url: string) => (await fetch(url)).text();

before(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'simpright-open-'));
  origin = path.join(folder, 'origin.git');
  publisher = path.join(folder, 'publisher');
  clone = path.join(folder, 'clone');
  git(folder, 'init', '-q', '--bare', '-b', 'main', origin);
  git(folder, 'init', '-q', '-b', 'main', clone);
  git(clone, 'remote', 'add', 'origin', origin);
  mkdirSync(path.join(clone, 'tests/ui'), { recursive: true });
  git(folder, 'init', '-q', '-b', 'gh-pages', publisher);
  git(publisher, 'remote', 'add', 'origin', origin);
});
after(() => rmSync(folder, { recursive: true, force: true }));

describe('simpright-portal open', () => {
  it("says so before anything is published, and outside a repository with an origin", async () => {
    await assert.rejects(openPortal({ port: 0, cwd: clone, quiet: true }), (error) => error instanceof OpenError && /has no gh-pages branch yet/.test(error.message));
    const alone = path.join(folder, 'alone');
    git(folder, 'init', '-q', alone);
    await assert.rejects(openPortal({ port: 0, cwd: alone, quiet: true }), (error) => error instanceof OpenError && /No git repository with an origin remote here/.test(error.message));
  });

  it("serves the published site from git, from any folder of the clone, and leaves the checkout alone", async () => {
    const commit = publish({ 'index.html': '<html>one</html>\n', 'portal.json': '{}\n', 'smoke/run-1/index.html': '<html>report</html>\n', 'smoke/run-1/data/a b é.png': BINARY });
    for (const cwd of [clone, path.join(clone, 'tests/ui')]) {
      await withPortal(cwd, async (url, served) => {
        assert.equal(served, commit);
        assert.equal(await text(url), '<html>one</html>\n');
        assert.equal((await fetch(`${url}portal.json`)).headers.get('content-type'), 'application/json; charset=utf-8');
        const image = await fetch(`${url}smoke/run-1/data/${encodeURIComponent('a b é.png')}`);
        assert.equal(image.headers.get('content-length'), String(BINARY.length));
        assert.deepEqual(Buffer.from(await image.arrayBuffer()), BINARY, 'byte for byte');
        const redirect = await fetch(`${url}smoke/run-1`, { redirect: 'manual' });
        assert.deepEqual([redirect.status, redirect.headers.get('location')], [301, '/smoke/run-1/']);
        assert.equal(await text(`${url}smoke/run-1/`), '<html>report</html>\n');
        for (const missing of ['missing.json', 'smoke/', '..%5cconfig', '%2e%2e/config']) assert.equal((await fetch(url + missing)).status, 404, missing);
        assert.equal((await fetch(url, { method: 'POST' })).status, 405);
      });
    }
    assert.equal(git(clone, 'status', '--porcelain'), '');
    assert.equal(git(clone, 'branch', '--list'), '', 'no local branch');
    assert.equal(git(clone, 'rev-parse', '--is-shallow-repository'), 'false');
  });

  it('fetches a newer site after the branch was rewritten, and keeps serving one commit', async () => {
    await withPortal(clone, async (old) => {
      publish({ 'index.html': '<html>two</html>\n' }, { rewrite: true });
      await withPortal(clone, async (url) => {
        assert.equal(await text(url), '<html>two</html>\n');
        assert.equal(await text(old), '<html>one</html>\n', 'the portal opened before');
      });
    });
  });

  it('serves the last fetched site when the repository is out of reach, and says when there is none', async () => {
    const away = `${origin}.away`;
    renameSync(origin, away);
    try {
      await withPortal(clone, async (url) => assert.equal(await text(url), '<html>two</html>\n'));
      const fresh = path.join(folder, 'fresh');
      git(folder, 'init', '-q', fresh);
      git(fresh, 'remote', 'add', 'origin', origin);
      await assert.rejects(openPortal({ port: 0, cwd: fresh, quiet: true }), (error) => error instanceof OpenError && /Can't fetch gh-pages from origin .* no earlier copy/.test(error.message));
    } finally {
      renameSync(away, origin);
    }
  });

  it('runs from the command line: the address with --no-open, 1 when it can\'t open, 2 for a wrong option', async () => {
    const command = spawn(process.execPath, [CLI, 'open', '--no-open', '--port', '0'], { cwd: clone, stdio: ['ignore', 'pipe', 'ignore'] });
    try {
      let output = '';
      for await (const chunk of command.stdout) {
        output += chunk;
        if (output.includes('Ctrl+C')) break;
      }
      const url = /Serving it at (http:\/\/127\.0\.0\.1:\d+\/)/.exec(output)?.[1];
      assert.ok(url, output);
      assert.match(output, /The portal of \d{4}-\d\d-\d\dT\S+ \(gh-pages at \w+\)/);
      assert.equal(await text(url), '<html>two</html>\n');
    } finally {
      command.kill();
    }
    const run = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [CLI, 'open', ...args], { cwd, encoding: 'utf8' });
    const alone = run(path.join(folder, 'alone'));
    assert.deepEqual([alone.status, alone.stderr], [1, 'No git repository with an origin remote here: run it in a clone of the project.\n']);
    assert.equal(run(clone, '--port', 'x').status, 2);
    assert.equal(run(clone, '--site', 'x').status, 2);
  });
});
