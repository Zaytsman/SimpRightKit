// The portal's local server (127.0.0.1 only), for a site whose files are in a folder (preview.ts) or on a git branch
// (open.ts).

import { createServer, type Server } from 'node:http';
import path from 'node:path';
import type { Readable } from 'node:stream';

export const DEFAULT_PORT = 4173;

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
};

/** A file of a site: its size and its content, opened when it's sent. */
export interface SiteFile {
  size: number;
  read: () => Readable;
}

/** Where a site's files come from. Each path is from the site's root, starts with / and is decoded. */
export interface SiteSource {
  isFolder: (urlPath: string) => boolean;
  /** The file, undefined when there's none, or 'outside' for a path that leaves the site. */
  file: (urlPath: string) => SiteFile | 'outside' | undefined;
}

/** Serves a site on 127.0.0.1:`port` (0 for any free one); resolves once it listens. */
export function serveSite(source: SiteSource, port: number): Promise<Server> {
  const server = createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    let urlPath: string;
    try {
      urlPath = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    // A folder: its index.html, with a trailing slash so the page's relative links resolve inside it.
    const isFolder = source.isFolder(urlPath);
    if (isFolder && !urlPath.endsWith('/')) {
      response.writeHead(301, { location: `${urlPath}/` }).end();
      return;
    }
    const pagePath = isFolder || urlPath.endsWith('/') ? `${urlPath.replace(/\/$/, '')}/index.html` : urlPath;
    const file = source.file(pagePath);
    if (file === 'outside') {
      response.writeHead(403).end();
      return;
    }
    if (!file) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end(`Not found: ${urlPath}\n`);
      return;
    }
    response.writeHead(200, {
      'content-type': CONTENT_TYPES[path.extname(pagePath).toLowerCase()] ?? 'application/octet-stream',
      'content-length': file.size,
      'cache-control': 'no-store',
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    const content = file.read();
    // A read that fails partway ends the response, and a reader who leaves ends the read.
    content.on('error', () => response.destroy());
    response.on('close', () => content.destroy());
    content.pipe(response);
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

/** The address a server from serveSite listens on. */
export function serverUrl(server: Server): string {
  const address = server.address();
  return `http://127.0.0.1:${typeof address === 'object' && address ? address.port : DEFAULT_PORT}/`;
}
