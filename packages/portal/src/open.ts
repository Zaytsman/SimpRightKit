// open: fetches the newest published portal (the gh-pages branch of the repository's origin) and serves it on this
// machine, for a repository without GitHub Pages or a look without it. It fetches with the person's own git access, so
// whoever can read the repository can read its portal, and no token is set up.
//
// The files are served straight from git: one listing of the branch's commit, then one git process per file asked for.
// So there's no copy of the site on disk (a big project's is about 100 MB) and nothing to ignore or clean up, and the
// checkout isn't touched.

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import type { Server } from 'node:http';
import { serveSite, type SiteSource } from './serve.ts';

/** The branch the CI part publishes to, and where a fetch keeps it. */
const BRANCH = 'gh-pages';
const REMOTE_REF = `refs/remotes/origin/${BRANCH}`;

/** What keeps the portal from opening, in words: the command prints it and exits with 1. */
export class OpenError extends Error {}

export interface OpenOptions {
  port: number;
  /** A folder of the repository (default: the current one). */
  cwd?: string;
  /** Where git's progress and the messages go (default: the terminal); the tests silence it. */
  quiet?: boolean;
}

/** Fetches the published portal and serves it; resolves with the server and the commit it serves. */
export async function openPortal({ port, cwd = process.cwd(), quiet = false }: OpenOptions): Promise<{ server: Server; commit: string }> {
  const say = (message: string) => quiet || console.log(message);
  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 });

  try {
    git('remote', 'get-url', 'origin');
  } catch {
    throw new OpenError('No git repository with an origin remote here: run it in a clone of the project.');
  }

  say('Fetching the newest portal...');
  // With +, since the monthly squash rewrites the branch. Without --depth, which would make a full clone a shallow one.
  // It can ask for credentials, so it has the terminal.
  const fetched = spawnSync('git', ['fetch', 'origin', `+refs/heads/${BRANCH}:${REMOTE_REF}`], { cwd, stdio: quiet ? 'ignore' : 'inherit' });
  if (fetched.status !== 0) {
    // 2: the remote answered, and has no such branch.
    if (spawnSync('git', ['ls-remote', '--exit-code', '--heads', 'origin', BRANCH], { cwd, stdio: 'ignore' }).status === 2) {
      throw new OpenError(`The repository has no ${BRANCH} branch yet: the first published test run makes it.`);
    }
    try {
      git('rev-parse', '--verify', '--quiet', REMOTE_REF);
    } catch {
      throw new OpenError(`Can't fetch ${BRANCH} from origin (git's message is above), and no earlier copy is here.`);
    }
    say("Can't reach the repository: this is the portal as last fetched.");
  }

  // One commit for as long as it's served, so a fetch in the meantime doesn't mix two sites.
  const [commit = '', shortCommit, date] = git('log', '-1', '--no-show-signature', '--format=%H %h %cI', REMOTE_REF).trim().split(' ');
  say(`The portal of ${date} (${BRANCH} at ${shortCommit})`);
  return { server: await serveSite(commitSource(cwd, git('ls-tree', '-r', '-l', '-z', '--full-tree', commit)), port), commit };
}

/** The files of a commit as a site, from its `git ls-tree -r -l -z`. */
function commitSource(cwd: string, listing: string): SiteSource {
  const files = new Map<string, { blob: string; size: number }>();
  const folders = new Set(['/']);
  for (const entry of listing.split('\0')) {
    const [, blob, size, file] = /^100\d+ blob (\w+) +(\d+)\t([\s\S]+)$/.exec(entry) ?? [];
    if (!blob || !file) continue;
    files.set(`/${file}`, { blob, size: Number(size) });
    for (let end = file.lastIndexOf('/'); end > 0; end = file.lastIndexOf('/', end - 1)) folders.add(`/${file.slice(0, end)}`);
  }
  return {
    isFolder: (urlPath) => folders.has(urlPath.replace(/(?<=.)\/$/, '')),
    // Only the commit's own files are known, so no path leads outside.
    file: (urlPath) => {
      const found = files.get(urlPath);
      return found && { size: found.size, read: () => readBlob(cwd, found.blob) };
    },
  };
}

/** A blob's content. The git process ends with the stream. */
function readBlob(cwd: string, blob: string) {
  const reader = spawn('git', ['cat-file', 'blob', blob], { cwd, stdio: ['ignore', 'pipe', 'ignore'] });
  const content = reader.stdout;
  reader.on('error', (error) => content.destroy(error));
  reader.on('exit', (code) => {
    if (code) content.destroy(new Error(`git cat-file exited with ${code}`));
  });
  content.on('close', () => reader.kill());
  return content;
}

/** Opens `url` in the default browser; without one, the printed address is still there to open by hand. */
export function openBrowser(url: string): void {
  const [command, args] = ({
    win32: ['rundll32', ['url.dll,FileProtocolHandler', url]],
    darwin: ['open', [url]],
  } as Partial<Record<NodeJS.Platform, [string, string[]]>>)[process.platform] ?? ['xdg-open', [url]];
  const browser = spawn(command, args, { stdio: 'ignore', detached: true });
  browser.on('error', () => {});
  browser.unref();
}
