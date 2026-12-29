// `simpright doctor`: checks that a project's setup is consistent. The scenarios and bugs have their own check
// (`simpright-scenarios validate`); this one covers the rest:
// - simpright.yml matches simpright.schema.json (readConfig), and every path it names exists (except
//   paths.coverageSummary, which a test run generates, and paths.appSource, a checkout CI doesn't have); the parts it
//   turns on fit together (src/parts.ts: runs need parts.ci, the portal needs runs and a portal section, the agents
//   need their facts, ...); portal.titleAccent is the end of portal.title;
// - the kit's packages that are installed share one version (one kit release);
// - every run (runs) has exactly one caller of .github/workflows/playwright-run.yml, with the run's id as its
//   family, and the caller matches the run: project, grep, paths, schedule, a manual start (workflow_dispatch),
//   coverage publishing and the runs it keeps; an areaPicker run's area input offers all plus the folders of its
//   project's tests; a run with a trend runs that layer, one run per layer, with a portal.healthThreshold for each;
// - with the scenarios part, a note (not a problem: a new project has no tests yet) for each run that selects no
//   automated scenario, by its project, grep and paths: such a run tests nothing and passes with a warning;
// - the reusable workflow declares exactly ci.secrets, and its callers pass them by name;
// - every workflow step that uses a local action (./.github/actions/<name>) or one of the kit's actions
//   (Zaytsman/SimpRightKit/actions/<name>) finds it, and passes the action's required inputs and no inputs it doesn't
//   declare; the kit's actions are pinned to a full commit SHA with the version in a comment, all at one version: the
//   installed kit's, at its release commit when this simpright knows it (a published package);
// - every actions/setup-node step, in a workflow or in an action it uses, sets up ci.node (an action's step that reads
//   the version from an input: as each workflow step that uses the action passes it), and at least one does;
// - when simpright apply has run (.simpright/state.json), the files it generates (the CI part's workflows, the
//   plugins' plain files in .claude/) are what it would write now, apart from the pins, none it no longer writes is
//   left, and the kit's entries in package.json are what it writes (a pin the installed kit doesn't match says to run
//   npm install);
// - with parts.agents, .claude/ has the simpright-qa plugin's plain skills and agents; .claude/settings.json doesn't
//   enable the plugin from the kit's marketplace (kit 0.3.0's way: apply removes the entries it wrote);
// - every core file and seam (core) exists, and a core code file imports only core files, the seams and packages
//   (relative imports and the tsconfig.json path aliases are followed; comments are skipped; a document such as
//   the conventions isn't scanned);
// - the core files equal SimpRightTemplate's at the version simpright.yml records (template), read from
//   raw.githubusercontent.com (the template is public: no token); --offline leaves this out.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { CONFIG_FILE, ConfigError, type Config, type Run } from './config.ts';
import { generateCi, type GeneratedFile } from './generate.ts';
import { currentKit, KIT_ACTIONS, type Kit } from './kit.ts';
import { kitEntries, PACKAGE_FILE, type Section } from './package-json.ts';
import { partProblems } from './parts.ts';
import { AGENTS_PLUGIN, plainFiles, pluginFiles } from './plain.ts';
import { entriesOf, PLUGIN, readSettings, SETTINGS_FILE } from './settings.ts';
import { filesUnder, readState, STATE_FILE, withLf, withoutRefs, type State } from './state.ts';
import { EXEMPLARS_DIR, fetchTemplateFile, TEMPLATE_REPO } from './template.ts';
import {
  ACTIONS_DIR,
  callersOf,
  readActions,
  readWorkflows,
  TEST_WORKFLOW,
  type LocalAction,
  type Workflow,
  type WorkflowJob,
} from './workflows.ts';

export { TEMPLATE_REPO } from './template.ts';
/** The kit's packages: one release gives them one version. */
export const KIT_PACKAGES = ['simpright', '@simpright/scenarios', '@simpright/portal'];
/** Runs a family keeps on the portal when its entry has no keep (the schema's default). */
const DEFAULT_KEEP = 10;

export interface DoctorOptions {
  /** Leave out the template check, the only one that needs the network. */
  offline?: boolean;
  /** Reads the template's files (tests pass a stub); the global fetch by default. */
  fetch?: typeof fetch;
  /** The kit release this simpright belongs to (tests pass their own); this package's by default. */
  kit?: Kit;
}

export interface DoctorResult {
  /** What's wrong, as "<where>: <what>" lines; empty when the setup is consistent. */
  problems: string[];
  /** How to fix a kind of problem found, printed after the problems. */
  hints: string[];
  /** One line per check that passed (or was left out). */
  notes: string[];
}

/** Checks the project in `root`, whose simpright.yml readConfig() has read; see the top of this file. */
export async function doctor(root: string, config: Config, options: DoctorOptions = {}): Promise<DoctorResult> {
  const result: DoctorResult = { problems: [], hints: [], notes: [] };
  const fail = (where: string, message: string) => result.problems.push(`${where}: ${message}`);
  const exists = (file: string) => existsSync(path.join(root, file));
  const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

  const state = readState(root);
  checkConfig(config, exists, fail, Object.keys(state?.files ?? {}));
  // The other checks read the files the config names.
  if (result.problems.length > 0) return result;
  result.notes.push(`Config OK: ${CONFIG_FILE} matches its schema, and every path it names exists.`);

  const kit = options.kit ?? currentKit();
  const installed = checkKitVersions(root, fail);
  if (installed) result.notes.push(`Kit OK: ${installed.names.join(', ')} at ${installed.version}.`);

  const before = result.problems.length;
  checkRunsAndWorkflows(root, config, kit, exists, fail);
  if (config.runs && result.problems.length === before) result.notes.push(`Runs OK: ${config.runs.length} run(s), each with its workflow.`);
  result.notes.push(...runsWithoutTests(root, config, read));

  if (config.runs || config.ci) {
    const beforePins = result.problems.length;
    const pins = checkKitPins(root, installed?.version ?? kit.version, kit, read, fail);
    if (pins && result.problems.length === beforePins) result.notes.push(`Kit actions OK: ${pins.steps} step(s) at ${pins.version}, commit ${pins.ref.slice(0, 7)}.`);
  }

  const beforeGenerated = result.problems.length;
  const generated = checkGenerated(root, config, kit, state, exists, read, fail);
  if (generated !== undefined) {
    if (result.problems.length === beforeGenerated) {
      if (generated > 0) result.notes.push(`Generated OK: ${generated} file(s) as simpright apply writes them (${STATE_FILE}).`);
    } else {
      result.hints.push(`Run simpright apply: it writes the CI part's workflows and the plugins' files in .claude/ from ${CONFIG_FILE} (a changed config, a new test folder or a new kit version changes them).`);
    }
  }

  const beforeAgents = result.problems.length;
  const agents = checkAgentsPart(root, config, kit, state, exists, fail);
  if (result.problems.length > beforeAgents) {
    result.hints.push(`Run simpright apply: it writes the ${AGENTS_PLUGIN} plugin into .claude/ as plain skills and agents (parts.agents), and removes the ${SETTINGS_FILE} entries it wrote before kit 0.4.0.`);
  } else if (agents) {
    result.notes.push(agents);
  }
  const atExemplars = (['api', 'ui'] as const).flatMap((layer) =>
    Object.entries(config.agents?.[layer]?.exemplars ?? {})
      .filter(([, file]) => file.startsWith(`${EXEMPLARS_DIR}/`))
      .map(([key]) => `agents.${layer}.exemplars.${key}`),
  );
  if (atExemplars.length > 0) {
    result.notes.push(
      `Exemplars: ${atExemplars.length} still point into ${EXEMPLARS_DIR}/ (the template's examples, which simpright init kept): point them at your own files once they exist, then delete the folder.`,
    );
  }

  if (state?.packageJson) {
    const beforePackage = result.problems.length;
    checkPackageJson(config, installed?.version ?? kit.version, exists, read, fail);
    if (result.problems.length === beforePackage) result.notes.push(`Package OK: ${PACKAGE_FILE} has the kit's packages and scripts as simpright apply writes them.`);
  }

  const { core } = config;
  if (core) {
    const beforeCore = result.problems.length;
    checkCore(root, core, exists, read, fail);
    if (result.problems.length === beforeCore) {
      result.notes.push(`Core OK: ${core.files.length} file(s), the code importing only each other, ${core.seams?.length ?? 0} seam(s) and packages.`);
    }
  }

  if (config.template && core) {
    if (options.offline) {
      result.notes.push(`Template: not checked (--offline).`);
    } else {
      const outcome = await checkTemplate(config.template, core.files, exists, read, options.fetch ?? fetch);
      result.problems.push(...outcome.problems);
      if (outcome.problems.length > 0) {
        result.hints.push(coreChangedHint(config.template));
      } else {
        result.notes.push(`Template OK: ${core.files.length} core file(s) match SimpRightTemplate ${config.template}.`);
      }
    }
  }
  return result;
}

type Fail = (where: string, message: string) => void;
type Exists = (file: string) => boolean;
type Read = (file: string) => string;

const sameItems = (a: string[], b: string[]) => [...a].sort().join('\n') === [...b].sort().join('\n');
const listOf = (items: string[]) => items.join(', ') || 'none';

// --- The config ---

function checkConfig(config: Config, exists: Exists, fail: Fail, recorded: string[]): void {
  const { paths } = config;
  const configPaths: [string, string][] = [
    ...config.project.conventions.map((file, i): [string, string] => [`project.conventions[${i}]`, file]),
    ...Object.entries(paths)
      .filter(([key]) => key !== 'coverageSummary' && key !== 'appSource')
      .map(([key, file]): [string, string] => [`paths.${key}`, file]),
    ...Object.entries(config.agents?.api?.exemplars ?? {}).map(([key, file]): [string, string] => [`agents.api.exemplars.${key}`, file]),
    ...Object.entries(config.agents?.ui?.exemplars ?? {}).map(([key, file]): [string, string] => [`agents.ui.exemplars.${key}`, file]),
  ];
  for (const [key, file] of configPaths) {
    if (!exists(file)) fail(CONFIG_FILE, `${key}: ${file} doesn't exist`);
  }
  for (const problem of partProblems(config, recorded)) fail(CONFIG_FILE, problem.slice(`${CONFIG_FILE}: `.length));
  const accent = config.portal?.titleAccent;
  if (accent && !config.portal?.title.endsWith(accent)) {
    fail(CONFIG_FILE, `portal.titleAccent must be the end of portal.title (${config.portal?.title})`);
  }
}

// --- The kit's packages ---

/** The kit's packages installed for the project (resolved from it, as Node would) and their one version, when they agree. */
function checkKitVersions(root: string, fail: Fail): { names: string[]; version: string } | undefined {
  const require = createRequire(path.join(root, 'package.json'));
  const installed = KIT_PACKAGES.flatMap((name) => {
    try {
      const file = require.resolve(`${name}/package.json`);
      return [{ name, version: String((JSON.parse(readFileSync(file, 'utf8')) as { version?: unknown }).version) }];
    } catch {
      return [];
    }
  });
  if (installed.length === 0) return undefined;
  const versions = new Set(installed.map(({ version }) => version));
  if (versions.size > 1) {
    fail('package.json', `the kit's packages must share one version (one kit release): ${installed.map(({ name, version }) => `${name} ${version}`).join(', ')}`);
    return undefined;
  }
  return { names: installed.map(({ name }) => name), version: installed[0]!.version };
}

/** A step that uses one of the kit's actions: the action, its ref and the comment after it (the version). */
const KIT_USES = /^\s*(?:-\s+)?uses:\s*(Zaytsman\/SimpRightKit\/actions\/[\w.-]+)@(\S+?)(?:[ \t]+#[ \t]*(\S+))?[ \t]*$/gm;

/**
 * Checks the pins of the kit's actions in the workflows (read as text: the version is a comment): each a full commit
 * SHA with its version, all one release, the installed kit's (`version`), at its commit when `kit` knows it. Returns
 * the steps and their pin, or undefined when no workflow uses the kit's actions.
 */
function checkKitPins(root: string, version: string, kit: Kit, read: Read, fail: Fail): { steps: number; ref: string; version: string } | undefined {
  const dir = path.join(root, '.github/workflows');
  if (!existsSync(dir)) return undefined;
  const pins = new Map<string, string>();
  let steps = 0;
  for (const name of readdirSync(dir).filter((file) => /\.ya?ml$/.test(file)).sort()) {
    const file = `.github/workflows/${name}`;
    for (const [, action, ref, comment] of read(file).replace(/\r\n/g, '\n').matchAll(KIT_USES)) {
      steps++;
      if (!/^[0-9a-f]{40}$/.test(ref!)) {
        fail(file, `uses ${action}@${ref}: pin the kit's actions to a full commit SHA, with the version in a comment`);
      } else if (!comment) {
        fail(file, `uses ${action}@${ref} without its version in a comment (# v${version})`);
      } else {
        pins.set(`${ref} ${comment}`, file);
      }
    }
  }
  if (steps === 0) return undefined;
  if (pins.size > 1) {
    fail('.github/workflows', `the kit's actions are pinned at more than one release: ${[...pins].map(([pin, file]) => `${pin} (${file})`).join(', ')}`);
    return undefined;
  }
  const [only] = [...pins.keys()];
  if (!only) return undefined;
  const [ref = '', comment = ''] = only.split(' ');
  if (comment !== `v${version}`) {
    fail('.github/workflows', `the kit's actions are pinned at ${comment}, but the installed kit is ${version}: one kit release (simpright apply writes the pins)`);
  } else if (kit.commit && kit.version === version && ref !== kit.commit) {
    fail('.github/workflows', `the kit's actions are pinned at ${ref.slice(0, 7)}, but kit ${version} is commit ${kit.commit.slice(0, 7)}`);
  }
  return { steps, ref, version: comment };
}

/**
 * When simpright apply has run (.simpright/state.json), checks that the files it generates (the CI part's, the
 * plugins' plain files) are what it would write now (apart from the pins) and that none it no longer writes is left.
 * Returns the number of generated files, or undefined when apply hasn't run here.
 */
function checkGenerated(root: string, config: Config, kit: Kit, state: State | undefined, exists: Exists, read: Read, fail: Fail): number | undefined {
  if (!state) return undefined;
  let files: GeneratedFile[];
  try {
    // The pins don't count, so any commit does.
    files = [...(config.parts?.ci ? generateCi(root, config, { kit, kitRef: '0'.repeat(40) }) : []), ...pluginFiles(config, kit)];
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    for (const problem of error.problems) {
      const at = problem.indexOf(': ');
      fail(problem.slice(0, at), problem.slice(at + 2));
    }
    return 0;
  }
  for (const { file, text } of files) {
    if (!exists(file)) fail(file, 'missing: simpright apply writes it');
    else if (withoutRefs(read(file)) !== withoutRefs(text)) fail(file, `differs from what simpright apply writes (kit ${kit.version})`);
  }
  for (const file of Object.keys(state.files)) {
    if (!files.some((generated) => generated.file === file) && exists(file)) fail(file, 'simpright apply no longer writes it (it removes it)');
  }
  return files.length;
}

// --- The agents part ---

/**
 * Checks the agents part: .claude/settings.json doesn't enable the QA plugin from the kit's marketplace (kit 0.3.0's
 * way, which needs an install and a trusted folder), and with parts.agents, before apply has run here, the plugin's
 * plain files exist (after it, checkGenerated compares them). Returns the note for a passed check when parts.agents is on.
 */
function checkAgentsPart(root: string, config: Config, kit: Kit, state: State | undefined, exists: Exists, fail: Fail): string | undefined {
  let settings: ReturnType<typeof readSettings>;
  try {
    settings = readSettings(root);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    for (const problem of error.problems) {
      const at = problem.indexOf(': ');
      fail(problem.slice(0, at), problem.slice(at + 2));
    }
    return undefined;
  }
  if (entriesOf(settings?.settings).plugin === true) {
    fail(SETTINGS_FILE, `enables ${PLUGIN}, the kit's plugin from its marketplace: since kit 0.4.0 the agents are plain files in .claude/, which load without an install or a trusted folder`);
  }
  if (!config.parts?.agents) return undefined;
  const files = kit.plugins ? plainFiles(path.join(kit.plugins, AGENTS_PLUGIN)) : [];
  if (!state) {
    const missing = files.filter(({ file }) => !exists(file));
    if (missing.length > 0) fail('.claude', `the ${AGENTS_PLUGIN} plugin's plain files are missing (${missing.length} of ${files.length}): parts.agents needs them`);
  }
  const count = (folder: string) => new Set(files.filter(({ file }) => file.startsWith(folder)).map(({ file }) => file.split('/')[2])).size;
  return `Agents OK: .claude/ has the ${AGENTS_PLUGIN} plugin's ${count('.claude/skills/')} skill(s) and ${count('.claude/agents/')} agent(s).`;
}

// --- package.json ---

/**
 * Checks the kit's entries in package.json (once apply has written them): the packages at the installed kit's version
 * (a kit package from a local folder, file: or link:, counts) and the scripts as apply writes them.
 */
function checkPackageJson(config: Config, version: string, exists: Exists, read: Read, fail: Fail): void {
  if (!exists(PACKAGE_FILE)) return;
  const json = JSON.parse(read(PACKAGE_FILE)) as Partial<Record<Section, Record<string, string>>>;
  const wanted = kitEntries(config, version);
  for (const [name, value] of Object.entries(wanted.devDependencies)) {
    const now = json.devDependencies?.[name];
    if (now === value || /^(?:file|link):/.test(now ?? '')) continue;
    fail(PACKAGE_FILE, now === undefined ? `devDependencies.${name}: missing: simpright apply adds it (${value})` : `devDependencies.${name}: pins ${now}, but the installed kit is ${version}: run npm install (for the pinned version) or simpright apply (for the installed one)`);
  }
  for (const [name, value] of Object.entries(wanted.scripts)) {
    const now = json.scripts?.[name];
    if (now !== value) fail(PACKAGE_FILE, `scripts.${name}: ${now === undefined ? 'missing' : `is ${JSON.stringify(now)}`}, but simpright apply writes ${JSON.stringify(value)}`);
  }
}

// --- Runs and workflows ---

/** A workflow expression such as ${{ inputs.grep }}: a value someone picks when they start the run. */
const EXPRESSION = /^\$\{\{[\s\S]*\}\}$/;
/** A step value that is just one of the action's inputs: ${{ inputs.<name> }}. */
const INPUT_VALUE = /^\$\{\{\s*inputs\.([A-Za-z_][\w-]*)\s*\}\}$/;

/**
 * The action a step uses, as the actions map names it: a local one as `./.github/actions/<name>` (without a trailing
 * slash), a kit one as `Zaytsman/SimpRightKit/actions/<name>` (without its @<ref>); undefined for any other step.
 */
const actionOf = (uses: string | undefined) =>
  uses?.startsWith('./') ? uses.replace(/\/+$/, '') : uses?.startsWith(KIT_ACTIONS) ? uses.replace(/@.*$/, '') : undefined;

function checkRunsAndWorkflows(root: string, config: Config, kit: Kit, exists: Exists, fail: Fail): void {
  const { runs, paths } = config;

  /** The folders directly under `dir` (relative to the project root), sorted. */
  const listFolders = (dir: string): string[] => {
    if (!exists(dir)) return [];
    return readdirSync(path.join(root, dir), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  };

  /** Checks a caller of the test workflow (`job` in `workflow`) against its run. */
  const checkCaller = (where: string, run: Run, workflow: Workflow, job: WorkflowJob, defaultKeep: unknown): void => {
    const settings = job.with ?? {};
    const on = workflow.on ?? {};
    // An empty grep or paths means none, as in playwright-run.yml.
    const grep = settings.grep === '' ? undefined : settings.grep;
    const specPaths = settings.paths === '' ? undefined : settings.paths;
    if (settings.project !== run.project) fail(where, `project is ${String(settings.project)}, but the run's project is ${run.project}`);
    if (run.grep !== undefined ? grep !== run.grep : grep !== undefined && !EXPRESSION.test(String(grep))) {
      fail(where, run.grep !== undefined ? `grep must be '${run.grep}', the run's grep` : `grep is '${String(grep)}', but the run has none (only an input may set one)`);
    }
    // Without a portal nothing is published, so the coverage and the runs kept don't apply.
    const portal = Boolean(config.parts?.portal);
    if (portal && Boolean(settings['publish-latest-coverage']) !== Boolean(run.publishCoverage)) {
      fail(where, `publish-latest-coverage must be ${run.publishCoverage ? 'true (the run publishes its coverage)' : 'left out (the run has no publishCoverage)'}`);
    }
    const crons = (on.schedule ?? []).map((entry) => entry.cron);
    if (!sameItems(crons, run.schedule ? [run.schedule] : [])) {
      fail(where, `schedules ${listOf(crons.map((cron) => `'${cron}'`))}, but the run's schedule is ${run.schedule ? `'${run.schedule}'` : 'none'}`);
    }
    if (!('workflow_dispatch' in on)) fail(where, 'needs on: workflow_dispatch (every run can be started by hand)');

    const inputs = on.workflow_dispatch?.inputs ?? {};
    if (run.areaPicker) {
      const testsDir = run.project === 'all' ? undefined : paths[`${run.project}Tests`];
      const folders = testsDir ? listFolders(testsDir) : [];
      const options = inputs.area?.type === 'choice' ? (inputs.area.options ?? []) : [];
      if (options[0] !== 'all' || !sameItems(options.slice(1), folders)) {
        fail(where, `the area input must be a choice of all, then the folders in ${testsDir ?? 'the tests'}: ${listOf(folders)} (found ${listOf(options)})`);
      }
      if (!String(specPaths ?? '').includes('inputs.area')) fail(where, 'paths must come from the area input');
    } else {
      if (inputs.area) fail(where, 'has an area input, but the run has no areaPicker');
      if (specPaths !== run.paths) {
        fail(where, run.paths ? `paths must be '${run.paths}', the run's paths` : `paths is '${String(specPaths)}', but the run has none`);
      }
    }

    // No keep-runs: the reusable workflow's default; an expression: the default of the input it reads.
    const keepSetting = settings['keep-runs'];
    const keep =
      keepSetting === undefined
        ? defaultKeep
        : typeof keepSetting === 'number'
          ? keepSetting
          : String(keepSetting).includes('inputs.keep-runs')
            ? inputs['keep-runs']?.default
            : undefined;
    if (portal && Number(keep) !== (run.keep ?? DEFAULT_KEEP)) {
      fail(where, `keeps ${String(keep)} runs, but the run's keep is ${run.keep ?? DEFAULT_KEEP}`);
    }

    const secrets = config.ci?.secrets;
    // No secrets: block passes none, which is right when ci.secrets is empty; `secrets: inherit` is never right.
    const passed = job.secrets === undefined ? [] : typeof job.secrets === 'object' && job.secrets !== null ? Object.keys(job.secrets) : undefined;
    if (secrets && (passed === undefined || !sameItems(passed, secrets))) {
      fail(where, `must pass the secrets ${listOf(secrets)} by name (ci.secrets; never secrets: inherit)`);
    }
  };

  // A project without runs or ci may have no workflows at all.
  const invalidYaml = (file: string, error: Error) => fail(file, `invalid YAML: ${error.message}`);
  const workflows = runs || config.ci ? readWorkflows(root, invalidYaml) : new Map<string, Workflow>();
  const actions = readActions(root, invalidYaml);
  // The kit's actions the workflows use, as this simpright's kit release declares them.
  for (const workflow of workflows.values()) {
    for (const job of Object.values(workflow.jobs ?? {})) {
      for (const step of job.steps ?? []) {
        const ref = actionOf(step.uses);
        const action = ref?.startsWith(KIT_ACTIONS) ? kit.actions[ref.slice(KIT_ACTIONS.length)] : undefined;
        if (ref && action) actions.set(ref, { file: `the kit's actions/${ref.slice(KIT_ACTIONS.length)}/action.yml`, action });
      }
    }
  }
  if (runs) {
    const runsAt = `${CONFIG_FILE} runs`;

    /** Layer → the run that feeds its trend. */
    const trends = new Map<string, string>();
    for (const [i, run] of runs.entries()) {
      if (runs.findIndex((other) => other.id === run.id) !== i) fail(runsAt, `${run.id} is listed twice`);
      if (run.areaPicker && run.project === 'all') fail(runsAt, `${run.id}: an areaPicker run needs project ui or api`);
      if (run.areaPicker && run.paths) fail(runsAt, `${run.id}: an areaPicker run takes its paths from the area input, so it has no paths`);
      if (!run.trend) continue;
      if (run.trend !== run.project) fail(runsAt, `${run.id}: trend ${run.trend} needs project ${run.trend}`);
      const other = trends.get(run.trend);
      if (other) fail(runsAt, `${run.id} and ${other} both feed the ${run.trend} trend: one run per layer`);
      trends.set(run.trend, run.id);
    }
    const thresholds = config.portal?.healthThreshold;
    if (thresholds && !sameItems(Object.keys(thresholds), [...trends.keys()])) {
      fail(CONFIG_FILE, `portal.healthThreshold has ${listOf(Object.keys(thresholds))}, but the runs feed the trends of ${listOf([...trends.keys()])}`);
    }

    const call = workflows.get(TEST_WORKFLOW)?.on?.workflow_call;
    if (!call) {
      fail(CONFIG_FILE, `runs needs ${TEST_WORKFLOW}, a reusable workflow (on: workflow_call)`);
    } else if (config.ci && !sameItems(Object.keys(call.secrets ?? {}), config.ci.secrets)) {
      fail(TEST_WORKFLOW, `declares the secrets ${listOf(Object.keys(call.secrets ?? {}))}, but ci.secrets in ${CONFIG_FILE} lists ${listOf(config.ci.secrets)}`);
    }

    /** Run ID → the workflow that runs it. */
    const callers = new Map<string, string>();
    for (const { file, name, workflow, job, family } of callersOf(workflows)) {
      const where = `${file} (job ${name})`;
      const run = runs.find((entry) => entry.id === family);
      if (!run) {
        fail(where, `publishes the family ${String(family)}, which has no entry in ${CONFIG_FILE} runs`);
      } else if (callers.has(run.id)) {
        fail(where, `runs ${run.id}, which ${callers.get(run.id)} runs too: one workflow per run`);
      } else {
        callers.set(run.id, file);
        checkCaller(where, run, workflow, job, call?.inputs?.['keep-runs']?.default);
      }
    }
    for (const run of runs) {
      if (!callers.has(run.id)) fail(runsAt, `${run.id}: no workflow calls ${TEST_WORKFLOW} with family ${run.id}`);
    }
  }
  checkActionSteps(workflows, actions, kit, exists, fail);
  if (config.ci) checkNodeVersion(config.ci.node, workflows, actions, fail);
}

/** An automated scenario as a run selects it: its layer, the titles and tags --grep matches, and its spec. */
interface AutomatedScenario {
  layer: string;
  title: string;
  spec: string;
}

const stringsOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

/**
 * The automated scenarios in the scenario files (paths.scenarios/<layer>/), or undefined without the scenarios part.
 * Their specs follow them (the conventions): test.describe('<the file's tags> - <suite>'), then
 * test('<ID>: <name>', { tag: <the scenario's tags> }), and Playwright's --grep matches those titles and the tags.
 * A file that doesn't parse is skipped: simpright-scenarios validate reports it.
 */
function automatedScenarios(root: string, config: Config, read: Read): AutomatedScenario[] | undefined {
  if (!config.parts?.scenarios) return undefined;
  const found: AutomatedScenario[] = [];
  for (const layer of Object.keys(config.ids.layers)) {
    for (const file of filesUnder(root, `${config.paths.scenarios}/${layer}`).filter((name) => /\.ya?ml$/.test(name))) {
      let doc: { suite?: unknown; tags?: unknown; scenarios?: unknown } | null;
      try {
        doc = parseYaml(read(file)) as typeof doc;
      } catch {
        continue;
      }
      const fileTags = stringsOf(doc?.tags).join(' ');
      for (const scenario of Array.isArray(doc?.scenarios) ? (doc.scenarios as Record<string, unknown>[]) : []) {
        if (scenario?.status !== 'automated') continue;
        const tags = stringsOf(scenario.tags).join(' ');
        found.push({ layer, title: `${fileTags} - ${String(doc?.suite ?? '')} ${String(scenario.id)}: ${String(scenario.name)} ${tags}`, spec: String(scenario.automatedIn ?? '') });
      }
    }
  }
  return found;
}

/** Playwright reads a grep and a file filter as regular expressions; one that isn't valid is taken as text. */
function matches(pattern: string, text: string): boolean {
  try {
    return new RegExp(pattern).test(text);
  } catch {
    return text.includes(pattern);
  }
}

/** Whether `run` runs the scenario's test: its project, its paths (file filters on the spec) and its grep. */
function selects(run: Run, scenario: AutomatedScenario): boolean {
  if (run.project !== 'all' && run.project !== scenario.layer) return false;
  const filters = run.paths?.split(/\s+/).filter(Boolean) ?? [];
  if (filters.length > 0 && !filters.some((filter) => matches(filter, scenario.spec))) return false;
  return run.grep === undefined || matches(run.grep, scenario.title);
}

/**
 * A note for each run that selects no automated scenario (an areaPicker run as with its default area, all): it tests
 * nothing, and passes with a warning (actions/run-tests). With ci.secrets it passes only once they're set: the tests'
 * config reads the users' values before Playwright looks for tests. A note, not a problem: a new project has no tests yet.
 */
function runsWithoutTests(root: string, config: Config, read: Read): string[] {
  const runs = config.runs ?? [];
  const scenarios = runs.length > 0 ? automatedScenarios(root, config, read) : undefined;
  if (!scenarios) return [];
  const empty = runs.filter((run) => !scenarios.some((scenario) => selects(run, scenario)));
  if (empty.length === 0) return [];
  const passes = `passes with a warning${config.ci?.secrets.length ? ' (once the secrets in ci.secrets are set)' : ''}`;
  if (scenarios.length === 0) {
    return [`No tests: no scenario is automated yet, so every run (${listOf(empty.map((run) => run.id))}) ${passes} and tests nothing until one is.`];
  }
  return empty.map((run) => {
    const layers = run.project === 'all' ? Object.keys(config.ids.layers) : [run.project];
    const inLayers = scenarios.filter((scenario) => layers.includes(scenario.layer)).length;
    if (inLayers === 0) {
      return `No tests: ${run.id} selects no automated scenario (no ${layers.map((layer) => layer.toUpperCase()).join(' or ')} scenario is automated yet), so it ${passes} and tests nothing until one is.`;
    }
    const filters = [run.grep !== undefined ? `its grep '${run.grep}'` : '', run.paths ? `its paths '${run.paths}'` : ''].filter(Boolean).join(' and ');
    const verb = run.grep !== undefined && !run.paths ? 'matches' : 'match';
    return `No tests: ${run.id} selects no automated scenario (${filters} ${verb} none of the ${inLayers} automated), so it ${passes} and tests nothing until one does.`;
  });
}

/** Checks every workflow step that uses a local or a kit action: the action exists, and gets its required inputs and no others. */
function checkActionSteps(workflows: Map<string, Workflow>, actions: Map<string, LocalAction>, kit: Kit, exists: Exists, fail: Fail): void {
  for (const [file, workflow] of workflows) {
    for (const [name, job] of Object.entries(workflow.jobs ?? {})) {
      for (const step of job.steps ?? []) {
        const ref = actionOf(step.uses);
        if (!ref) continue;
        const where = `${file} (job ${name})`;
        const local = actions.get(ref);
        if (!local) {
          if (ref.startsWith(KIT_ACTIONS)) {
            fail(where, `uses ${String(step.uses)}, but kit ${kit.version} has no such action (it has ${listOf(Object.keys(kit.actions))})`);
          } else if (!['action.yml', 'action.yaml'].some((fileName) => exists(`${ref.slice(2)}/${fileName}`))) {
            // An action.yml that isn't valid YAML has its own error.
            fail(where, `uses ${String(step.uses)}, but there's no local action there (${ACTIONS_DIR}/<name>/action.yml)`);
          }
          continue;
        }
        const declared = local.action.inputs ?? {};
        const passed = Object.keys(step.with ?? {});
        const unknown = passed.filter((input) => !Object.hasOwn(declared, input));
        if (unknown.length > 0) fail(where, `passes ${listOf(unknown)} to ${ref}, which has no such input (${local.file})`);
        const missing = Object.entries(declared)
          .filter(([input, spec]) => spec?.required && spec.default === undefined && !passed.includes(input))
          .map(([input]) => input);
        if (missing.length > 0) fail(where, `must pass ${listOf(missing)} to ${ref} (required in ${local.file})`);
      }
    }
  }
}

/**
 * Checks that every actions/setup-node step sets up ci.node: in a workflow by its node-version; in an action a workflow
 * uses (a local one, or the kit's) by its node-version or, when that is one of the action's inputs, by what each
 * workflow step that uses the action passes (or the input's default). Some step must set up Node, so the check never
 * passes with nothing to check.
 */
function checkNodeVersion(node: number, workflows: Map<string, Workflow>, actions: Map<string, LocalAction>, fail: Fail): void {
  let setupSteps = 0;
  const check = (where: string, version: unknown) => {
    if (version === undefined || version === null || version === '') {
      fail(where, `sets up Node without a node-version, but ci.node in ${CONFIG_FILE} is ${node}`);
    } else if (String(version) !== String(node)) {
      fail(where, `sets up Node ${String(version)}, but ci.node in ${CONFIG_FILE} is ${node}`);
    }
  };

  /** Local action → the input its setup-node step reads the version from. */
  const versionInputs = new Map<string, string>();
  for (const [ref, { file, action }] of actions) {
    for (const step of action.runs?.steps ?? []) {
      if (!step.uses?.startsWith('actions/setup-node@')) continue;
      setupSteps++;
      const version = step.with?.['node-version'];
      const input = INPUT_VALUE.exec(String(version ?? ''))?.[1];
      if (!input) {
        check(file, version);
        continue;
      }
      const spec = action.inputs?.[input];
      if (!spec) {
        fail(file, `sets up Node from inputs.${input}, which it doesn't declare`);
      } else if (spec.default !== undefined) {
        check(`${file} (the default of its ${input} input)`, spec.default);
      } else if (!spec.required) {
        fail(file, `sets up Node from its ${input} input, which has no default and isn't required`);
      }
      versionInputs.set(ref, input);
    }
  }
  for (const [file, workflow] of workflows) {
    for (const [name, job] of Object.entries(workflow.jobs ?? {})) {
      for (const step of job.steps ?? []) {
        if (step.uses?.startsWith('actions/setup-node@')) {
          setupSteps++;
          check(file, step.with?.['node-version']);
        }
        const ref = actionOf(step.uses);
        const input = ref ? versionInputs.get(ref) : undefined;
        // Left out, the input's default applies (checked above); a missing required input is checkActionSteps'.
        if (input && step.with?.[input] !== undefined) check(`${file} (job ${name})`, step.with[input]);
      }
    }
  }
  if (setupSteps === 0) fail(CONFIG_FILE, `ci.node is ${node}, but no workflow or local action sets up Node (actions/setup-node)`);
}

// --- The core ---

/** The module of every import: `from '...'` (imports and re-exports), `import '...'`, `import('...')`, `require('...')`. */
const IMPORT = /(?:\bfrom|\bimport(?:\s*\()?|\brequire\s*\()\s*(['"])([^'"\r\n]+)\1/g;
/** What an import's path may leave out, tried in this order. */
const SOURCE_SUFFIXES = ['', '.ts', '.mts', '.tsx', '.js', '.mjs', '/index.ts'];
/** The core files whose imports are checked: code, not documents such as the conventions (their examples show imports). */
const CODE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;

/** `source` without its comments, so a module named in a comment isn't taken for an import (a `//` after `:` is a URL). */
function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** JSON with comments and trailing commas, as tsconfig.json allows: both are dropped outside strings before parsing. */
export function parseJsonc(text: string): unknown {
  let json = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      const end = /"(?:\\.|[^"\\])*"/y;
      end.lastIndex = i;
      const string = end.exec(text)?.[0] ?? text.slice(i);
      json += string;
      i += string.length - 1;
    } else if (char === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      json += '\n';
    } else if (char === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      i = close < 0 ? text.length : close + 1;
    } else {
      json += char;
    }
  }
  // A string is kept as it is; a comma before a closing bracket goes.
  return JSON.parse(json.replace(/("(?:\\.|[^"\\])*")|,(\s*[}\]])/g, (_match, string?: string, close?: string) => string ?? close ?? ''));
}

function checkCore(root: string, core: NonNullable<Config['core']>, exists: Exists, read: Read, fail: Fail): void {
  const coreFiles = new Set(core.files);
  const seams = new Set(core.seams ?? []);
  for (const file of [...coreFiles, ...seams]) {
    if (!exists(file)) fail(CONFIG_FILE, `core: ${file} doesn't exist`);
  }
  for (const seam of seams) {
    if (coreFiles.has(seam)) fail(CONFIG_FILE, `core: ${seam} is listed as a core file and as a seam`);
  }

  // tsconfig.json's path aliases with their first target: `@fixtures` → `./src/fixtures/index.ts`, `@api/*` → `./src/api/*`.
  const { compilerOptions } = (exists('tsconfig.json') ? parseJsonc(read('tsconfig.json')) : {}) as { compilerOptions?: { paths?: Record<string, string[]> } };
  const aliases = Object.entries(compilerOptions?.paths ?? {}).flatMap(([alias, [target]]): [string, string][] => (target ? [[alias, target]] : []));

  /** The project file `specifier` resolves to from `file`; `undefined` for a package, `null` when no file matches. */
  const resolveImport = (file: string, specifier: string): string | null | undefined => {
    let target: string | undefined;
    if (specifier.startsWith('.')) {
      target = path.posix.join(path.posix.dirname(file), specifier);
    } else {
      const alias = aliases.find(([name]) => (name.endsWith('/*') ? specifier.startsWith(name.slice(0, -1)) : specifier === name));
      if (!alias) return undefined;
      const [name, aliasTarget] = alias;
      target = path.posix.normalize(name.endsWith('/*') ? aliasTarget.slice(0, -1) + specifier.slice(name.length - 1) : aliasTarget);
    }
    return SOURCE_SUFFIXES.map((suffix) => target + suffix).find((candidate) => exists(candidate) && statSync(path.join(root, candidate)).isFile()) ?? null;
  };

  for (const file of coreFiles) {
    if (!exists(file) || !CODE_FILE.test(file)) continue;
    for (const [, , specifier] of withoutComments(read(file)).matchAll(IMPORT)) {
      if (!specifier) continue;
      const target = resolveImport(file, specifier);
      if (target === null) {
        fail(file, `imports ${specifier}, which isn't a file in the repository`);
      } else if (target !== undefined && !coreFiles.has(target) && !seams.has(target)) {
        fail(file, `imports ${specifier} (${target}), which isn't in core in ${CONFIG_FILE}: a core file imports only core files, the seams and packages`);
      }
    }
  }
}

// --- The template ---

/** What to do about a core file that isn't the template's at `version` (doctor's and upgrade's hint). */
export function coreChangedHint(version: string): string {
  return `Core files stay as SimpRightTemplate ${version} ships them: undo the change, or move the code into the project's own files. A change the core itself needs goes into the template first (https://github.com/${TEMPLATE_REPO}), in a version that template in ${CONFIG_FILE} then names.`;
}

/** Compares every core file with the template's copy at `version` (simpright upgrade checks the core with it too). */
export async function checkTemplate(version: string, files: string[], exists: Exists, read: Read, fetchFile: typeof fetch): Promise<{ problems: string[] }> {
  /** What's wrong with `file`, or undefined when both copies match. */
  const compareFile = async (file: string): Promise<string | undefined> => {
    const ours = exists(file) ? withLf(read(file)) : undefined;
    const theirs = await fetchTemplateFile(version, file, fetchFile);
    if (theirs === undefined) return 'missing in the template';
    if (ours === undefined) return 'missing here';
    return ours === theirs ? undefined : 'differs';
  };

  let results: (string | undefined)[];
  try {
    results = await Promise.all(files.map(compareFile));
  } catch (error) {
    return { problems: [`${CONFIG_FILE} template: couldn't read SimpRightTemplate ${version}: ${error instanceof Error ? error.message : String(error)}`] };
  }
  if (files.length > 0 && results.every((outcome) => outcome === 'missing in the template')) {
    return { problems: [`${CONFIG_FILE} template: SimpRightTemplate has no tag ${version}, or none of the core files`] };
  }
  return { problems: files.flatMap((file, i) => (results[i] ? [`${file}: ${results[i]} (SimpRightTemplate ${version})`] : [])) };
}
