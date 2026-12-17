// simpright upgrade: moves a project's core files to a newer version of SimpRightTemplate. A kit project's core files
// equal the template's at the version simpright.yml names (simpright doctor fails otherwise, and verify runs it), so an
// upgrade replaces files and needs no merge: it checks that the core is unchanged, reads the new version's
// simpright.yml (its core list) and core files from GitHub, writes the files that differ, and sets template and core in
// simpright.yml, with the new version's comments in core and the rest of the file as it is. The seams are the project's
// own files and stay as they are; a file the new version no longer lists in its core stays too, as the project's own.
// The report names the project's own files that the new version changes as well (a seam, CLAUDE.md, the docs' index), so
// nobody has to find out from a dead link that the template's copy moved on.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { CONFIG_FILE, type Config } from './config.ts';
import { unifiedDiff } from './diff.ts';
import { checkTemplate, coreChangedHint } from './doctor.ts';
import { isNewerVersion } from './kit.ts';
import { readState, STATE_FILE, withLf } from './state.ts';
import { changedTemplateFiles, fetchTemplateFile, newestTemplateTag, sameAsTemplate, TEMPLATE_REPO } from './template.ts';
import { YamlText } from './yaml-text.ts';

/** Files the report never names: the setup writes a project's README, and upgrade, apply, npm and Dependabot the others. */
const NOT_NAMED = ['README.md', CONFIG_FILE, STATE_FILE, 'package.json', 'package-lock.json'];

export interface UpgradeOptions {
  /** The SimpRightTemplate version to move to (a tag); when left out, the newest tag of the kit's major version. */
  template?: string;
  /** The installed kit's version, whose major version picks the default tag. */
  kitVersion?: string;
  /** Shows the changes and writes nothing. */
  dryRun?: boolean;
  /** Reads the template's files (tests pass a stub); the global fetch by default. */
  fetch?: typeof fetch;
}

/** A file of the project's own that the new template version changes too. */
export interface OwnFile {
  file: string;
  /** The project hasn't changed it since the old version, so the new version's copy can replace it. */
  replaceable: boolean;
}

export interface UpgradeResult {
  /** The version the core files came from, and the one they move to. */
  from?: string;
  to?: string;
  /** Core files the new version changes. */
  changed: string[];
  /** Files new in its core; one the project had under that name is replaced. */
  added: string[];
  /** Files the new version no longer lists in its core: they stay, as the project's own. */
  dropped: string[];
  /** Seams the new version's core imports that the project doesn't have yet. */
  missingSeams: string[];
  /** The project's own files that the new version changes too: upgrade leaves them as they are, and the report names them. */
  own: OwnFile[];
  /** Why GitHub didn't give them; the upgrade goes on without them. */
  ownUnread?: string;
  /** Each changed file's diff and simpright.yml's, for --dry-run; an added file is listed, not shown. */
  diffs: string[];
  /** What stopped the upgrade, and what to do about it. */
  problems: string[];
  hints: string[];
  written: boolean;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * The project's own files that the template changed between `from` and `to`, apart from those that already have the new
 * text. `core`: the core files of both versions, which upgrade moves itself; what apply generated isn't the project's.
 */
async function ownFilesChanged(root: string, from: string, to: string, core: string[], fetchFile: typeof fetch): Promise<OwnFile[]> {
  const skipped = new Set([...core, ...Object.keys(readState(root)?.files ?? {}), ...NOT_NAMED]);
  const files = (await changedTemplateFiles(from, to, fetchFile)).filter((file) => !skipped.has(file) && existsSync(path.join(root, file)));
  const compared = files.map(async (file): Promise<OwnFile | undefined> => {
    const ours = readFileSync(path.join(root, file), 'utf8');
    const [before, after] = await Promise.all([from, to].map((version) => fetchTemplateFile(version, file, fetchFile)));
    const same = (a?: string, b?: string) => a !== undefined && b !== undefined && sameAsTemplate(file, a, b);
    if (same(before, after) || same(ours, after)) return undefined;
    return { file, replaceable: after !== undefined && same(ours, before) };
  });
  return (await Promise.all(compared)).filter((own) => own !== undefined);
}

/** Moves the core files of the project in `root` to the template version `options.template` names. */
export async function upgrade(root: string, config: Config, options: UpgradeOptions = {}): Promise<UpgradeResult> {
  const from = config.template;
  const result: UpgradeResult = { from, changed: [], added: [], dropped: [], missingSeams: [], own: [], diffs: [], problems: [], hints: [], written: false };
  const fetchFile = options.fetch ?? fetch;
  const exists = (file: string) => existsSync(path.join(root, file));
  const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

  if (!from || !config.core) {
    result.problems.push(`${CONFIG_FILE}: no template and core, so there's no core to upgrade (a project made from SimpRightTemplate has both).`);
    return result;
  }
  let to = options.template;
  if (!to) {
    const major = Number(options.kitVersion?.split('.')[0]);
    if (!Number.isInteger(major)) {
      result.problems.push('No version to move to: pass --template <tag>.');
      return result;
    }
    try {
      to = await newestTemplateTag(major, fetchFile);
    } catch (error) {
      result.problems.push(`Couldn't read SimpRightTemplate's tags: ${message(error)}. Pass --template <tag>.`);
      return result;
    }
    if (!to) {
      result.problems.push(`SimpRightTemplate has no v${major}.x.y tag yet.`);
      return result;
    }
  }
  result.to = to;
  if (to === from) return result;
  if (!isNewerVersion(to, from)) {
    result.problems.push(`SimpRightTemplate ${to} isn't newer than ${from}, the version the core files came from.`);
    return result;
  }

  const unchanged = await checkTemplate(from, config.core.files, exists, read, fetchFile);
  if (unchanged.problems.length > 0) {
    result.problems.push(...unchanged.problems);
    result.hints.push(coreChangedHint(from));
    return result;
  }

  let targetConfig: string | undefined;
  const files = new Map<string, string>();
  let target: { files: string[]; seams?: string[] } | undefined;
  try {
    targetConfig = await fetchTemplateFile(to, CONFIG_FILE, fetchFile);
    target = targetConfig === undefined ? undefined : (parse(targetConfig) as { core?: { files: string[]; seams?: string[] } }).core;
    if (target?.files?.length) {
      await Promise.all(
        target.files.map(async (file) => {
          const text = await fetchTemplateFile(to, file, fetchFile);
          if (text === undefined) throw new Error(`${file} is in its core, but not in the tag`);
          files.set(file, text);
        }),
      );
    }
  } catch (error) {
    result.problems.push(`Couldn't read SimpRightTemplate ${to}: ${message(error)}`);
    return result;
  }
  if (targetConfig === undefined) {
    result.problems.push(`SimpRightTemplate has no tag ${to} (https://github.com/${TEMPLATE_REPO}/tags).`);
    return result;
  }
  if (!target?.files?.length) {
    result.problems.push(`SimpRightTemplate ${to}: its ${CONFIG_FILE} lists no core files.`);
    return result;
  }
  const targetFiles = target.files;

  const current = new Set(config.core.files);
  for (const file of targetFiles) {
    const theirs = files.get(file)!;
    const ours = exists(file) ? withLf(read(file)) : undefined;
    if (ours === theirs) continue;
    if (current.has(file)) {
      result.changed.push(file);
      result.diffs.push(unifiedDiff(file, ours, theirs));
    } else {
      result.added.push(file);
      if (ours !== undefined) result.diffs.push(unifiedDiff(file, ours, theirs));
    }
  }
  result.dropped = config.core.files.filter((file) => !targetFiles.includes(file));
  result.missingSeams = (target.seams ?? []).filter((file) => !exists(file));
  try {
    result.own = await ownFilesChanged(root, from, to, [...config.core.files, ...targetFiles], fetchFile);
  } catch (error) {
    result.ownUnread = message(error);
  }

  const before = withLf(read(CONFIG_FILE));
  const yaml = new YamlText(before);
  yaml.set(['template'], to);
  const core = new YamlText(targetConfig).pairText(['core']);
  if (core) yaml.replacePair(['core'], core);
  const after = yaml.toString();
  result.diffs.push(unifiedDiff(CONFIG_FILE, before, after));

  if (options.dryRun) return result;
  for (const file of [...result.changed, ...result.added]) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), files.get(file)!);
  }
  writeFileSync(path.join(root, CONFIG_FILE), after);
  result.written = true;
  return result;
}

/** What upgrade did, would do (`dryRun`), or what stopped it, as lines to print. */
export function upgradeReport(result: UpgradeResult, options: { dryRun?: boolean } = {}): string[] {
  if (result.problems.length > 0) {
    return [`simpright upgrade found ${result.problems.length} problem(s):`, ...result.problems.map((problem) => `  - ${problem}`), ...result.hints];
  }
  if (result.from === result.to) return [`The core files are SimpRightTemplate ${result.to}'s already: nothing to do.`];
  const lines = [`${options.dryRun ? 'Would move' : 'Moved'} the core files from SimpRightTemplate ${result.from} to ${result.to}:`];
  const list = (label: string, files: string[]) => files.length > 0 && lines.push(`  ${label} (${files.length}): ${files.join(', ')}`);
  list('changed', result.changed);
  list('new in the core', result.added);
  if (result.changed.length + result.added.length === 0) lines.push('  no core file changes');
  list("no longer in the core (they stay, as your project's own)", result.dropped);
  lines.push(`  ${CONFIG_FILE}: template ${result.to}, and its core list as ${result.to} has it`);
  for (const seam of result.missingSeams) {
    lines.push(`  ${seam}: a seam the new core imports, which your project doesn't have yet: add it (the template's: https://github.com/${TEMPLATE_REPO}/blob/${result.to}/${seam})`);
  }
  const comparison = `https://github.com/${TEMPLATE_REPO}/compare/${result.from}...${result.to}`;
  const own = (replaceable: boolean) => result.own.filter((changed) => changed.replaceable === replaceable).map((changed) => changed.file);
  if (result.own.length > 0) {
    lines.push('Your own files that the template changed too, which upgrade leaves as they are:');
    list(`unchanged in your project, so you can copy ${result.to}'s`, own(true));
    list('to compare with yours, taking what you need', own(false));
    lines.push(`  the template's changes: ${comparison}`);
  } else if (result.ownUnread) {
    lines.push(`Couldn't list your own files that the template changed too (${result.ownUnread}). The template's changes: ${comparison}`);
  }
  if (options.dryRun) {
    lines.push('', ...result.diffs, `Nothing written (--dry-run). Without --dry-run, upgrade writes these changes.`);
    return lines;
  }
  lines.push(
    '',
    `Next: npm run typecheck (a seam the new version changed shows there), then npx simpright doctor. The release's notes: https://github.com/${TEMPLATE_REPO}/releases/tag/${result.to}`,
  );
  return lines;
}
