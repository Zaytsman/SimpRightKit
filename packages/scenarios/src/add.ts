// `simpright-scenarios add`: adds a scenario someone asked for (the portal's Submit Scenario page writes the request) to
// the project's files. The request is a scenario file's path and its YAML, with one scenario. It's text from anyone who
// can open an issue, so only what a request may set is taken from it, and the path is checked part by part:
// - the layer is one of simpright.yml's, the area one of its areas or a new kebab-case name, the file's name matches the
//   layer's ids.fileNames pattern (any kebab-case name when there's none);
// - the scenario's name, ref, role, preconditions and steps are the request's; its ID is the layer's next free one (or
//   the next one that isn't in `taken`), and its status is manual.
// An existing file keeps every byte it has, its suite and tags included, and gets the scenario at its end. A new one gets
// the schema comment, the request's suite and the area's tag. A new area is added to ids.areas in simpright.yml.
//
// The project's validator decides: it runs before the change, so that a project that's already broken isn't blamed on
// the request, and after it. When either fails, the files are as they were.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CONFIG_FILE, readConfig, suiteTag, type Config } from 'simpright/config';
import { isMap, isSeq, parse, parseDocument, stringify, type Node } from 'yaml';
import { KEBAB_CASE, SCENARIO_SCHEMA_FILE, schemaProblems, validateScenarios } from './validate.ts';

/** What a request's scenario may have. The ID and the status are the preview's: they're set here, whatever it says. */
const REQUEST_KEYS = ['id', 'name', 'ref', 'status', 'role', 'preconditions', 'steps'];

export interface AddRequest {
  /** The scenario file, from the project's root: <scenarios>/<layer>/<area>/<name>.yml. */
  file: string;
  /** The request's YAML: suite, tags and one scenario, as in a scenario file. */
  yaml: string;
  /** IDs that other open requests hold. */
  taken?: string[];
}

export interface Added {
  id: string;
  name: string;
  layer: string;
  file: string;
  /** Whether the scenario file is new. */
  newFile: boolean;
  /** The area added to simpright.yml, when the request brought a new one. */
  newArea?: string;
}

export interface AddResult {
  /** What was added; undefined when something is wrong, and then no file changed. */
  added?: Added;
  /** What's wrong with the request. */
  problems: string[];
  /** What was wrong with the project before the request. */
  projectProblems: string[];
}

interface RequestedScenario {
  name: string;
  ref?: string | string[];
  role?: string;
  preconditions?: string[];
  steps: string[];
}

/** The text on one line, as a scenario file has it. */
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
/** A value with its texts on one line each; anything that isn't text stays, for the schema to report. */
const tidy = (value: unknown): unknown => (typeof value === 'string' ? oneLine(value) : Array.isArray(value) ? value.map(tidy) : value);

/** The request's suite and scenario, or what's wrong with them. */
function readRequest(yaml: string): { suite?: string; scenario?: RequestedScenario; problems: string[] } {
  let doc: unknown;
  try {
    doc = parse(yaml);
  } catch (error) {
    return { problems: [`The scenario isn't valid YAML: ${(error as Error).message.split('\n')[0]}`] };
  }
  const { suite, scenarios } = (doc !== null && typeof doc === 'object' ? doc : {}) as { suite?: unknown; scenarios?: unknown };
  const [scenario, ...others] = Array.isArray(scenarios) ? (scenarios as unknown[]) : [];
  if (scenario === null || typeof scenario !== 'object' || others.length > 0) {
    return { problems: ['The request needs `scenarios` with exactly one scenario.'] };
  }
  const problems = Object.keys(scenario)
    .filter((key) => !REQUEST_KEYS.includes(key))
    .map((key) => `${key}: a request can't set it (it can set name, ref, role, preconditions and steps)`);
  const { name, ref, role, preconditions, steps } = scenario as Record<string, unknown>;
  const taken = Object.fromEntries(
    Object.entries({ name, ref, role, preconditions, steps })
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => [key, tidy(value)]),
  );
  // The schema's own checks, on a file with this scenario alone, so that a message names the scenario's key only.
  const alone = { suite: 'x', tags: ['@x'], scenarios: [{ id: 'X-1', status: 'manual', ...taken }] };
  problems.push(...schemaProblems(alone, SCENARIO_SCHEMA_FILE).map((problem) => problem.replace(/^\/scenarios\/0\/?/, '')));
  if (problems.length > 0) return { problems };
  return { suite: typeof suite === 'string' ? oneLine(suite) : undefined, scenario: taken as unknown as RequestedScenario, problems };
}

/** The parts of a scenario file's path, or what's wrong with it. */
function readPath(config: Config, file: string): { layer: string; area: string; name: string; problems: string[] } {
  const { paths, ids } = config;
  const [layer = '', area = '', fileName = '', ...rest] = file.startsWith(`${paths.scenarios}/`) ? file.slice(paths.scenarios.length + 1).split('/') : [];
  const name = fileName.replace(/\.yml$/, '');
  const problems: string[] = [];
  if (!Object.hasOwn(ids.layers, layer) || rest.length > 0 || name === fileName) {
    problems.push(`The file must be ${paths.scenarios}/<layer>/<tag>/<name>.yml, with one of the layers ${Object.keys(ids.layers).join(', ')}.`);
  } else {
    const kebab = new RegExp(KEBAB_CASE);
    const pattern = ids.fileNames?.[layer]?.replaceAll('{area}', area);
    if (!kebab.test(area)) problems.push(`The tag's name must be lower-case words joined by hyphens, such as gift-cards.`);
    else if (!kebab.test(name) || (pattern && !new RegExp(pattern).test(name))) {
      problems.push(`The file's name ${JSON.stringify(name)} must ${pattern ? `match ${pattern} (${CONFIG_FILE} ids.fileNames.${layer})` : 'be lower-case words joined by hyphens'}.`);
    }
  }
  return { layer, area, name, problems };
}

/** A text as a YAML value on one line. */
const scalar = (text: string) => stringify(text, { lineWidth: 0 }).trimEnd();

/** The scenario as a list item, its dash at `indent`. */
function scenarioLines(id: string, scenario: RequestedScenario, indent: number): string[] {
  const pad = ' '.repeat(indent);
  const list = (key: string, items: string[] | undefined) => (items ? [`${pad}  ${key}:`, ...items.map((item) => `${pad}    - ${scalar(item)}`)] : []);
  const { ref } = scenario;
  return [
    `${pad}- id: ${id}`,
    `${pad}  name: ${scalar(scenario.name)}`,
    ...(Array.isArray(ref) ? list('ref', ref) : ref ? [`${pad}  ref: ${scalar(ref)}`] : []),
    `${pad}  status: manual`,
    ...(scenario.role ? [`${pad}  role: ${scalar(scenario.role)}`] : []),
    ...list('preconditions', scenario.preconditions),
    ...list('steps', scenario.steps),
  ];
}

/** The column of the first item's dash in the file's scenarios. */
function itemIndent(source: string): number {
  const list = parseDocument(source).get('scenarios');
  const first = isSeq(list) ? list.items[0] : undefined;
  if (!isMap(first) || !first.range) return 2;
  const line = source.slice(source.lastIndexOf('\n', first.range[0]) + 1, first.range[0]);
  return /^(\s*)-\s+$/.exec(line)?.[1]?.length ?? 2;
}

/** simpright.yml's text with `area` at the end of ids.areas; the comments and the rest of the file stay as they are. */
function withArea(source: string, area: string): string {
  const areas = parseDocument(source).getIn(['ids', 'areas']);
  const last = isSeq(areas) ? (areas.items.at(-1) as Node | undefined) : undefined;
  if (!isSeq(areas) || !last?.range) throw new Error(`${CONFIG_FILE}: ids.areas isn't a list`);
  const at = last.range[1];
  const lineStart = source.lastIndexOf('\n', last.range[0]) + 1;
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  if (areas.flow) return `${source.slice(0, at)}, ${area}${source.slice(at)}`;
  // After the last item's line, its comment included.
  const lineEnd = source.indexOf('\n', at) === -1 ? source.length : source.indexOf('\n', at) + 1;
  const dash = /^\s*-\s+/.exec(source.slice(lineStart, last.range[0]))?.[0] ?? '  - ';
  return `${source.slice(0, lineEnd)}${source.slice(0, lineEnd).endsWith('\n') ? '' : eol}${dash}${area}${eol}${source.slice(lineEnd)}`;
}

/** Adds the request's scenario to the project in `root`; see the top of this file. */
export function addScenario(root: string, request: AddRequest): AddResult {
  const config = readConfig(root);
  const before = validateScenarios(root, config);
  if (before.problems.length > 0) return { problems: [], projectProblems: before.problems };

  const { layer, area, problems: pathProblems } = readPath(config, request.file);
  const { suite, scenario, problems: scenarioProblems } = readRequest(request.yaml);
  const problems = [...pathProblems, ...scenarioProblems];
  const target = path.join(root, request.file);
  const newFile = pathProblems.length === 0 && !existsSync(target);
  if (newFile && scenario && !suite) problems.push("A new suite needs its name: the request's `suite`.");
  if (problems.length > 0 || !scenario) return { problems, projectProblems: [] };

  const { prefix, digits } = config.ids.layers[layer]!;
  const taken = new Set(request.taken ?? []);
  const idOf = (n: number) => `${prefix}-${String(n).padStart(digits, '0')}`;
  let number = before.nextNumbers[layer]!;
  while (taken.has(idOf(number))) number++;
  const id = idOf(number);
  if (String(number).length > digits) {
    return { problems: [], projectProblems: [`${CONFIG_FILE}: ids.layers.${layer} has no free ID left: ${prefix} has ${digits} digits`] };
  }

  /** File -> its text before, or undefined for a new one. */
  const changed = new Map<string, string | undefined>();
  /** The first folder made for a new file, if any. */
  let newFolder: string | undefined;
  const write = (file: string, text: string) => {
    changed.set(file, existsSync(file) ? readFileSync(file, 'utf8') : undefined);
    writeFileSync(file, text);
  };

  if (newFile) {
    const folder = path.dirname(target);
    const schema = path.relative(folder, path.join(root, config.paths.scenarioSchema)).split(path.sep).join('/');
    const lines = [`# yaml-language-server: $schema=${schema}`, `suite: ${scalar(suite!)}`, `tags: ["${suiteTag(layer, area)}"]`, 'scenarios:', ...scenarioLines(id, scenario, 2)];
    newFolder = mkdirSync(folder, { recursive: true });
    write(target, `${lines.join('\n')}\n`);
  } else {
    const source = readFileSync(target, 'utf8');
    const names = (parse(source) as { scenarios: { id: string; name: string }[] }).scenarios;
    const same = names.find((other) => other.name.toLowerCase() === scenario.name.toLowerCase());
    if (same) return { problems: [`${same.id} in this suite already has the name ${JSON.stringify(same.name)}.`], projectProblems: [] };
    const eol = source.includes('\r\n') ? '\r\n' : '\n';
    write(target, `${source}${source.endsWith('\n') ? '' : eol}${scenarioLines(id, scenario, itemIndent(source)).join(eol)}${eol}`);
  }
  const newArea = config.ids.areas.includes(area) ? undefined : area;
  if (newArea) {
    const configFile = path.join(root, CONFIG_FILE);
    write(configFile, withArea(readFileSync(configFile, 'utf8'), newArea));
  }

  const after = validateScenarios(root, readConfig(root));
  if (after.problems.length > 0) {
    for (const [file, text] of changed) {
      if (text === undefined) rmSync(file);
      else writeFileSync(file, text);
    }
    if (newFolder) rmSync(newFolder, { recursive: true });
    return { problems: after.problems.map((problem) => problem.replace(`${request.file} ${id}: `, '')), projectProblems: [] };
  }
  return { added: { id, name: scenario.name, layer, file: request.file, newFile, ...(newArea ? { newArea } : {}) }, problems: [], projectProblems: [] };
}
