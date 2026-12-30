// Folders that init and apply leave empty when they move or delete files.

import { existsSync, readdirSync, rmdirSync } from 'node:fs';
import path from 'node:path';

/** Removes the folders that `files` leave empty, up to (not including) `root`. */
export function removeEmptyFolders(root: string, files: string[]): void {
  for (const file of files) {
    let dir = path.dirname(path.join(root, file));
    while (path.relative(root, dir) !== '' && existsSync(dir) && readdirSync(dir).length === 0) {
      rmdirSync(dir);
      dir = path.dirname(dir);
    }
  }
}
