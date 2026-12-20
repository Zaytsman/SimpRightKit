// preview: serves a portal site on this machine (127.0.0.1 only), to look at a locally published site before it goes
// out, or (--sample) the sample site this package ships, before there's a site of your own. The sample has the data of
// a made-up project; its pages are this package's, so the preview shows the current pages with the sample's data.

import { createReadStream, existsSync, statSync } from 'node:fs';
import type { Server } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PORT, serveSite } from './serve.ts';
import { PAGES_DIR } from './site.ts';

/** The sample site's data (no pages): built from the kit's sample project by its scripts/sample-site.ts. */
export const SAMPLE_DIR = fileURLToPath(new URL('../sample/', import.meta.url));

/** The sample's pages: the URL of each one in a site, and the file of this package that is that page. */
function samplePage(urlPath: string): string | undefined {
  if (urlPath === '/index.html') return path.join(PAGES_DIR, 'dashboard.html');
  if (urlPath === '/test-cases/index.html') return path.join(PAGES_DIR, 'test-cases.html');
  if (/^\/test-cases\/[^/]+\/index\.html$/.test(urlPath)) return path.join(PAGES_DIR, 'test-cases-layer.html');
  if (urlPath === '/submit-scenario/index.html') return path.join(PAGES_DIR, 'submit-scenario.html');
  if (urlPath === '/bugs/index.html') return path.join(PAGES_DIR, 'bugs.html');
  if (urlPath === '/runs-schedule/index.html') return path.join(PAGES_DIR, 'runs-schedule.html');
  return undefined;
}

export interface PreviewOptions {
  /** The site folder to serve; left out with `sample`. */
  site?: string;
  /** Serve the sample site with this package's pages. */
  sample?: boolean;
  port?: number;
}

/** Starts the preview server; resolves once it listens. */
export function preview(options: PreviewOptions): Promise<Server> {
  const root = path.resolve(options.sample ? SAMPLE_DIR : (options.site ?? '.'));
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`No site folder at ${root}.`);

  const isFile = (file: string) => existsSync(file) && statSync(file).isFile();
  const inside = (file: string) => file === root || file.startsWith(root + path.sep);
  return serveSite(
    {
      isFolder: (urlPath) => {
        const folder = path.join(root, urlPath);
        return inside(folder.replace(/[\\/]$/, '')) && existsSync(folder) && statSync(folder).isDirectory();
      },
      file: (urlPath) => {
        const file = path.join(root, urlPath);
        if (!inside(file)) return 'outside';
        const target = (options.sample ? samplePage(urlPath) : undefined) ?? file;
        return isFile(target) ? { size: statSync(target).size, read: () => createReadStream(target) } : undefined;
      },
    },
    options.port ?? DEFAULT_PORT,
  );
}
