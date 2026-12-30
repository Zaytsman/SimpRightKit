// simpright doctor on a copy of the sample project, with one file broken per case.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { KIT, sampleProject, type Project } from '../../../test/helpers.ts';
import { apply } from '../src/apply.ts';
import { ConfigError, readConfig } from '../src/config.ts';
import { doctor, parseJsonc, type DoctorOptions, type DoctorResult } from '../src/doctor.ts';
import { currentKit, type Kit } from '../src/kit.ts';
import { skipWaits } from './waits.ts';

const SETUP = '.github/actions/setup/action.yml';
const SETUP_NODE = 'uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0';
const CLI = path.join(KIT, 'packages/simpright/dist/cli.js');
/** The kit packages' version, which the sample's node_modules has too. */
const VERSION = (JSON.parse(readFileSync(path.join(KIT, 'packages/simpright/package.json'), 'utf8')) as { version: string }).version;

/** Runs doctor (offline unless the options say otherwise) on a sample project changed by `change`. */
async function check(change: (project: Project) => void, options: DoctorOptions = { offline: true }): Promise<DoctorResult> {
  const project = sampleProject();
  try {
    change(project);
    return await doctor(project.root, readConfig(project.root), options);
  } finally {
    project.dispose();
  }
}

/** Turns the agents part on in the sample, which has it off, with the page inspector its UI agents need. */
const agentsOn = (p: Project) => {
  p.edit('simpright.yml', 'parts:\n  scenarios: true\n', 'parts:\n  scenarios: true\n  inspector: true\n  agents: true\n');
  p.edit('simpright.yml', '  runScenario: npx playwright test -g "{id}:"\n', '  runScenario: npx playwright test -g "{id}:"\n  inspectUi: npm run inspect:ui -- {path}\n');
};
/** The sample's .claude/settings.json with `marketplace` as the kit's marketplace's source and the plugin `enabled`. */
const settingsWith = (p: Project, source: Record<string, unknown>, enabled: boolean) =>
  p.write('.claude/settings.json', `${JSON.stringify({ extraKnownMarketplaces: { 'simpright-kit': { source } }, enabledPlugins: { 'simpright-qa@simpright-kit': enabled } }, null, 2)}\n`);

/** Each expected text is part of one problem; `unexpected` texts are part of none. */
function assertProblems(result: DoctorResult, expected: string[], unexpected: string[] = []) {
  for (const text of expected) assert.ok(result.problems.some((problem) => problem.includes(text)), `expected a problem with: ${text}\ngot:\n${result.problems.join('\n')}`);
  for (const text of unexpected) assert.ok(!result.problems.some((problem) => problem.includes(text)), `unexpected problem with: ${text}`);
}

interface Case {
  name: string;
  change: (project: Project) => void;
  expect: string[];
  unexpected?: string[];
}

const cases: Case[] = [
  // ci.node and the local actions
  {
    name: "a local action's literal Node version",
    change: (p) => p.edit(SETUP, 'node-version: ${{ inputs.node-version }}', 'node-version: 22'),
    expect: [`${SETUP}: sets up Node 22, but ci.node in simpright.yml is 24`],
  },
  {
    name: 'a workflow passes another Node version',
    change: (p) => p.edit('.github/workflows/pr-checks.yml', 'node-version: 24', 'node-version: 22'),
    expect: ['.github/workflows/pr-checks.yml (job verify): sets up Node 22, but ci.node in simpright.yml is 24'],
  },
  {
    name: 'a workflow leaves out a required input',
    change: (p) => p.edit('.github/workflows/pr-checks.yml', '        with:\n          node-version: 24\n', ''),
    expect: [`.github/workflows/pr-checks.yml (job verify): must pass node-version to ./.github/actions/setup (required in ${SETUP})`],
  },
  {
    name: 'nothing sets up Node',
    change: (p) => p.edit(SETUP, SETUP_NODE, 'uses: actions/cache@55cc8345863c7cc4c66a329aec7e433d2d1c52a9 # v6.1.0'),
    expect: ['simpright.yml: ci.node is 24, but no workflow or local action sets up Node (actions/setup-node)'],
  },
  {
    name: 'a step uses a local action that does not exist',
    change: (p) => p.edit('.github/workflows/playwright-run.yml', 'uses: ./.github/actions/publish-run', 'uses: ./.github/actions/publish-rnu'),
    expect: ["playwright-run.yml (job test): uses ./.github/actions/publish-rnu, but there's no local action there"],
  },
  {
    name: 'a step passes an input the action does not declare',
    change: (p) => p.edit('.github/workflows/playwright-run.yml', 'run-id: ${{ inputs.family }}', 'run: ${{ inputs.family }}'),
    expect: [
      'playwright-run.yml (job test): passes run to ./.github/actions/publish-run, which has no such input',
      'playwright-run.yml (job test): must pass run-id to ./.github/actions/publish-run',
    ],
  },
  {
    name: "an action.yml that isn't YAML",
    change: (p) => p.write('.github/actions/squash-pages/action.yml', 'name: [broken\n'),
    expect: ['.github/actions/squash-pages/action.yml: invalid YAML'],
    unexpected: ["there's no local action there"],
  },
  {
    name: "an input's default is another Node version",
    change: (p) => p.edit(SETUP, '    required: true\n', '    default: 22\n'),
    expect: [`${SETUP} (the default of its node-version input): sets up Node 22`],
  },
  {
    name: 'Node from an undeclared input',
    change: (p) => p.edit(SETUP, 'node-version: ${{ inputs.node-version }}', 'node-version: ${{ inputs.node }}'),
    expect: [`${SETUP}: sets up Node from inputs.node, which it doesn't declare`],
  },
  {
    name: 'Node from an optional input without a default',
    change: (p) => p.edit(SETUP, '    required: true\n', '    required: false\n'),
    expect: [`${SETUP}: sets up Node from its node-version input, which has no default and isn't required`],
  },
  {
    name: 'a direct setup-node step with another version',
    change: (p) => p.edit('.github/workflows/squash-pages.yml', '    steps:\n', `    steps:\n      - ${SETUP_NODE}\n        with:\n          node-version: 22\n`),
    expect: ['.github/workflows/squash-pages.yml: sets up Node 22, but ci.node in simpright.yml is 24'],
  },
  // The core
  {
    name: 'a core file imports app code (relative)',
    change: (p) => p.edit('src/core/base.ts', "import { label } from './helpers';", "import { label } from './helpers';\nimport { shopName } from '../app/index';"),
    expect: ["src/core/base.ts: imports ../app/index (src/app/index.ts), which isn't in core in simpright.yml"],
  },
  {
    name: 'a core file imports app code (alias)',
    change: (p) => p.edit('src/core/helpers.ts', '// A core file.', "// A core file.\nimport { shopName } from '@app';"),
    expect: ["src/core/helpers.ts: imports @app (src/app/index.ts), which isn't in core"],
  },
  {
    name: 'a core file imports an app type',
    change: (p) => p.edit('src/core/types.ts', '// A core file,', "import type { homePath } from '../app/pages/homePage';\n// A core file,"),
    expect: ["src/core/types.ts: imports ../app/pages/homePage (src/app/pages/homePage.ts), which isn't in core"],
  },
  {
    name: 'a core file re-exports app code',
    change: (p) => p.edit('src/core/helpers.ts', '// A core file.', "// A core file.\nexport * from '../app/productsClient';"),
    expect: ["src/core/helpers.ts: imports ../app/productsClient (src/app/productsClient.ts), which isn't in core"],
  },
  {
    name: 'a core file imports a file that does not exist',
    change: (p) => p.edit('src/core/base.ts', "from './helpers';", "from './helper';"),
    expect: ["src/core/base.ts: imports ./helper, which isn't a file in the repository"],
  },
  {
    name: 'a listed core file is missing',
    change: (p) => p.edit('simpright.yml', '    - src/core/helpers.ts\n', '    - src/core/helper.ts\n'),
    expect: ["simpright.yml: core: src/core/helper.ts doesn't exist", "src/core/base.ts: imports ./helpers (src/core/helpers.ts), which isn't in core"],
  },
  {
    name: 'a path listed as a core file and a seam',
    change: (p) => p.edit('simpright.yml', '    - src/config/project.ts\n', '    - src/config/project.ts\n    - src/core/types.ts\n'),
    expect: ['simpright.yml: core: src/core/types.ts is listed as a core file and as a seam'],
  },
  // The config
  {
    name: 'a path in simpright.yml that does not exist',
    change: (p) => p.edit('simpright.yml', 'pages: src/app/pages', 'pages: src/app/screens'),
    expect: ["simpright.yml: paths.pages: src/app/screens doesn't exist"],
  },
  {
    name: 'the Bugs page without paths.bugs',
    change: (p) => p.edit('simpright.yml', '  bugs: bugs\n', ''),
    expect: ['simpright.yml: parts.portal.bugs needs paths.bugs'],
  },
  {
    name: "portal.titleAccent isn't the end of the title",
    change: (p) => p.edit('simpright.yml', 'titleAccent: Shop', 'titleAccent: Store'),
    expect: ['simpright.yml: portal.titleAccent must be the end of portal.title (Sample Shop)'],
  },
  {
    name: "the kit's packages at different versions",
    change: (p) => p.write('node_modules/@simpright/portal/package.json', JSON.stringify({ name: '@simpright/portal', version: '9.9.9' })),
    expect: [`package.json: the kit's packages must share one version (one kit release): simpright ${VERSION}, @simpright/scenarios ${VERSION}, @simpright/portal 9.9.9`],
  },
  // The runs and their workflows
  {
    name: 'a caller publishes a family with no run',
    change: (p) => p.edit('.github/workflows/smoke.yml', 'family: smoke', 'family: smoky'),
    expect: [
      '.github/workflows/smoke.yml (job test): publishes the family smoky, which has no entry in simpright.yml runs',
      'simpright.yml runs: smoke: no workflow calls .github/workflows/playwright-run.yml with family smoke',
    ],
  },
  {
    name: 'two workflows run the same run',
    change: (p) => p.write('.github/workflows/zz-smoke.yml', p.read('.github/workflows/smoke.yml')),
    expect: ['.github/workflows/zz-smoke.yml (job test): runs smoke, which .github/workflows/smoke.yml runs too: one workflow per run'],
  },
  {
    name: "a caller's project differs from the run's",
    change: (p) => p.edit('.github/workflows/ui-regression.yml', 'project: ui', 'project: api'),
    expect: ["ui-regression.yml (job test): project is api, but the run's project is ui"],
  },
  {
    name: "a caller's grep differs from the run's",
    change: (p) => p.edit('.github/workflows/smoke.yml', "grep: '@smoke'", "grep: '@fast'"),
    expect: ["smoke.yml (job test): grep must be '@smoke', the run's grep"],
  },
  {
    name: "a caller's schedule differs from the run's",
    change: (p) => p.edit('.github/workflows/ui-regression.yml', "cron: '15 6 * * 1-5'", "cron: '0 6 * * 1-5'"),
    expect: ["ui-regression.yml (job test): schedules '0 6 * * 1-5', but the run's schedule is '15 6 * * 1-5'"],
  },
  {
    name: "a caller that can't be started by hand",
    change: (p) => p.edit('.github/workflows/api-regression.yml', '  workflow_dispatch:\n', ''),
    expect: ['api-regression.yml (job test): needs on: workflow_dispatch (every run can be started by hand)'],
  },
  {
    name: "a caller that doesn't publish the run's coverage",
    change: (p) => p.edit('.github/workflows/api-regression.yml', '      publish-latest-coverage: true\n', ''),
    expect: ['api-regression.yml (job test): publish-latest-coverage must be true (the run publishes its coverage)'],
  },
  {
    name: "an area picker that doesn't list every folder",
    change: (p) => p.edit('.github/workflows/custom-ui.yml', 'options: [all, cart, products]', 'options: [all, products]'),
    expect: ['custom-ui.yml (job test): the area input must be a choice of all, then the folders in tests/ui: cart, products (found all, products)'],
  },
  {
    name: "a caller keeps another number of runs than the run's keep",
    change: (p) => p.edit('.github/workflows/custom-ui.yml', 'default: 5', 'default: 7'),
    expect: ["custom-ui.yml (job test): keeps 7 runs, but the run's keep is 5"],
  },
  {
    name: "a caller doesn't pass every secret",
    change: (p) => p.edit('.github/workflows/ui-regression.yml', '      SHOP_PASSWORD: ${{ secrets.SHOP_PASSWORD }}\n', ''),
    expect: ['ui-regression.yml (job test): must pass the secrets SHOP_USER, SHOP_PASSWORD by name (ci.secrets; never secrets: inherit)'],
  },
  {
    name: 'the reusable workflow declares other secrets',
    change: (p) => p.edit('.github/workflows/playwright-run.yml', 'SHOP_PASSWORD: { required: true }', 'SHOP_TOKEN: { required: true }'),
    expect: ['.github/workflows/playwright-run.yml: declares the secrets SHOP_USER, SHOP_TOKEN, but ci.secrets in simpright.yml lists SHOP_USER, SHOP_PASSWORD'],
  },
  {
    name: 'two runs feed one trend',
    change: (p) => p.edit('simpright.yml', '    areaPicker: true\n    keep: 5\n', '    areaPicker: true\n    keep: 5\n    trend: ui\n'),
    expect: ['simpright.yml runs: custom-ui and ui-regression both feed the ui trend: one run per layer'],
  },
  {
    name: 'a health threshold missing for a trend',
    change: (p) => p.edit('simpright.yml', 'healthThreshold: { ui: 1, api: 1 }', 'healthThreshold: { ui: 1 }'),
    expect: ['simpright.yml: portal.healthThreshold has ui, but the runs feed the trends of ui, api'],
  },
  // The agents part
  {
    name: "an exemplar that doesn't exist",
    change: (p) => p.edit('simpright.yml', 'spec: tests/api/products/get-products.spec.ts', 'spec: tests/api/products/list-products.spec.ts'),
    expect: ["simpright.yml: agents.api.exemplars.spec: tests/api/products/list-products.spec.ts doesn't exist"],
  },
  {
    name: 'the agents part without its facts',
    change: (p) => {
      p.write('simpright.yml', p.read('simpright.yml').replace(/^# The QA agents' facts\.[\s\S]*?(?=^parts:)/m, ''));
      agentsOn(p);
    },
    expect: ['simpright.yml: parts.agents needs agents'],
  },
  {
    name: 'the agents part before apply wrote its files',
    change: agentsOn,
    expect: [".claude: the simpright-qa plugin's plain files are missing"],
  },
  {
    name: "the QA plugin enabled from the kit's marketplace, the way of kit 0.3.0",
    change: (p) => settingsWith(p, { source: 'github', repo: 'Zaytsman/SimpRightKit', ref: 'v0.3.0' }, true),
    expect: [".claude/settings.json: enables simpright-qa@simpright-kit, the kit's plugin from its marketplace: since kit 0.4.0 the agents are plain files in .claude/"],
  },
  {
    name: "a settings file that isn't strict JSON",
    change: (p) => p.write('.claude/settings.json', '{ "enabledPlugins": {}, }\n'),
    expect: ['.claude/settings.json: invalid JSON'],
  },
  // How the parts fit together
  {
    name: 'runs in a config from before kit 0.4.0, without parts.ci',
    change: (p) => p.edit('simpright.yml', '  ci: true\n', ''),
    expect: ['simpright.yml: parts.ci: since kit 0.4.0 simpright apply writes the workflows only with parts.ci: true'],
  },
  {
    name: 'runs and the portal with the CI part off',
    change: (p) => p.edit('simpright.yml', '  ci: true\n', '  ci: false\n'),
    expect: ['simpright.yml: runs need parts.ci', 'simpright.yml: parts.portal needs parts.ci'],
  },
  {
    name: 'the UI agents without the page inspector',
    change: (p) => {
      agentsOn(p);
      p.edit('simpright.yml', '  inspector: true\n', '');
    },
    expect: ['simpright.yml: agents.ui needs parts.inspector'],
  },
  {
    name: 'the inspector without its command',
    change: (p) => p.edit('simpright.yml', 'parts:\n  scenarios: true\n', 'parts:\n  scenarios: true\n  inspector: true\n'),
    expect: ['simpright.yml: parts.inspector needs commands.inspectUi'],
  },
];

describe('simpright doctor', () => {
  it('passes the sample project', async () => {
    const result = await check(() => {});
    assert.deepEqual(result.problems, []);
    assert.deepEqual(result.notes, [
      'Config OK: simpright.yml matches its schema, and every path it names exists.',
      `Kit OK: simpright, @simpright/scenarios, @simpright/portal at ${VERSION}.`,
      'Runs OK: 4 run(s), each with its workflow.',
      'Core OK: 4 file(s), the code importing only each other, 1 seam(s) and packages.',
    ]);
  });

  for (const testCase of cases) {
    it(`finds ${testCase.name}`, async () => assertProblems(await check(testCase.change), testCase.expect, testCase.unexpected));
  }

  it('accepts a local action named with a trailing slash', async () => {
    const result = await check((p) => p.edit('.github/workflows/pr-checks.yml', 'uses: ./.github/actions/setup\n', 'uses: ./.github/actions/setup/\n'));
    assert.deepEqual(result.problems, []);
  });

  it("doesn't require paths.appSource to exist: CI has no checkout of the app", async () => {
    const result = await check((p) => p.edit('simpright.yml', '  pages: src/app/pages\n', '  pages: src/app/pages\n  appSource: ../sample-app\n'));
    assert.deepEqual(result.problems, []);
  });

  /** doctor's notes about runs that select no automated scenario. */
  const noTests = (result: DoctorResult) => result.notes.filter((note) => note.startsWith('No tests:'));

  it('notes a run whose grep selects no automated scenario: it would test nothing', async () => {
    const result = await check((p) => {
      p.edit('test-scenarios/api/products/get-products.yml', '    tags: ["@smoke"]\n', '');
      p.edit('test-scenarios/ui/products/product-search.yml', '    tags: ["@smoke"]\n', '');
    });
    assert.deepEqual(result.problems, []);
    assert.deepEqual(noTests(result), [`No tests: smoke selects no automated scenario (its grep '@smoke' matches none of the 8 automated), so it passes with a warning (once the secrets in ci.secrets are set) and tests nothing until one does.`]);
  });

  it('notes the runs of a layer without an automated scenario, a scheduled one with its schedule', async () => {
    const result = await check((p) => p.remove('test-scenarios/api'));
    assert.deepEqual(result.problems, []);
    assert.deepEqual(noTests(result), ['No tests: api-regression selects no automated scenario (no API scenario is automated yet), so it passes with a warning (once the secrets in ci.secrets are set) and tests nothing until one is.']);
  });

  it('notes every run once when no scenario is automated, as after init removed the examples', async () => {
    const result = await check((p) => {
      p.remove('test-scenarios/api');
      p.remove('test-scenarios/ui');
    });
    assert.deepEqual(result.problems, []);
    assert.deepEqual(noTests(result), [
      'No tests: no scenario is automated yet, so every run (ui-regression, api-regression, smoke, custom-ui) passes with a warning (once the secrets in ci.secrets are set) and tests nothing until one is.',
    ]);
  });

  it("leaves the secrets out of the note when the tests read none", async () => {
    const result = await check((p) => {
      p.edit('simpright.yml', '  secrets: [SHOP_USER, SHOP_PASSWORD]', '  secrets: []');
      p.remove('test-scenarios/api');
    });
    assert.match(noTests(result).join('\n'), /so it passes with a warning and tests nothing until one is\.$/);
  });

  it('reads a run by its paths, and leaves runs alone without the scenarios part', async () => {
    const byPaths = await check((p) => p.edit('simpright.yml', "    grep: '@smoke'\n", "    paths: tests/api/carts\n"));
    assert.deepEqual(noTests(byPaths), [`No tests: smoke selects no automated scenario (its paths 'tests/api/carts' match none of the 8 automated), so it passes with a warning (once the secrets in ci.secrets are set) and tests nothing until one does.`]);
    const withoutPart = await check((p) => {
      p.edit('simpright.yml', 'parts:\n  scenarios: true\n  ci: true\n  portal: { testCases: true, bugs: true }\n', 'parts:\n  scenarios: false\n  ci: true\n  portal: {}\n');
      p.remove('test-scenarios/api');
    });
    assert.deepEqual(withoutPart.problems, []);
    assert.deepEqual(noTests(withoutPart), []);
  });

  it("skips imports in comments and doesn't scan the core's documents", async () => {
    const result = await check((p) => {
      p.edit('src/core/base.ts', "import { label } from './helpers';", "import { label } from './helpers';\n// import { shopName } from '../app/index';\n/* import { homePath } from '../app/pages/homePage'; */");
      p.write('docs/conventions.md', "Examples: `import { a } from '../src/app/index'` and `import { b } from './missing'`.\n");
    });
    assert.deepEqual(result.problems, []);
  });

  it('stops after a problem in the config itself', async () => {
    const result = await check((p) => {
      p.edit('simpright.yml', 'pages: src/app/pages', 'pages: src/app/screens');
      p.edit('.github/workflows/smoke.yml', 'family: smoke', 'family: smoky');
    });
    assert.equal(result.problems.length, 1);
    assert.deepEqual(result.notes, []);
  });

  it("reports simpright.yml that doesn't match its schema", () => {
    const project = sampleProject();
    try {
      project.edit('simpright.yml', 'roles: [default, guest]', 'roles: []');
      assert.throws(() => readConfig(project.root), (error) => error instanceof ConfigError && error.problems.includes('simpright.yml: /roles must NOT have fewer than 1 items'));
    } finally {
      project.dispose();
    }
  });

  it('says where the keys of the layout before kit 0.3.0 went', () => {
    const project = sampleProject();
    try {
      project.edit('simpright.yml', 'roles: [default, guest]\n', 'roles: [default, guest]\n\nliveApi:\n  writes: ask\n\nui: {}\n');
      assert.throws(
        () => readConfig(project.root),
        (error) => {
          assert.ok(error instanceof ConfigError);
          assert.deepEqual(error.problems, ['simpright.yml: ui moved to agents.ui in kit 0.3.0', 'simpright.yml: liveApi moved to agents.liveApi in kit 0.3.0']);
          return true;
        },
      );
    } finally {
      project.dispose();
    }
  });
});

describe("simpright doctor: the files apply generates and the kit's actions", () => {
  const COMMIT = 'b'.repeat(40);
  const RELEASE: Kit = { ...currentKit(), version: VERSION, commit: COMMIT };
  const SQUASH = '.github/workflows/squash-gh-pages.yml';
  const SQUASH_PIN = `squash-pages@${COMMIT} # v${VERSION}`;

  /** Doctor on a sample project changed by `before`, after its first apply (with `applyKit`), changed by `change`, with `doctorKit`. */
  async function checkApplied(change: (project: Project) => void, { applyKit = RELEASE, doctorKit = RELEASE, before = (_project: Project) => {} } = {}): Promise<DoctorResult> {
    const project = sampleProject();
    try {
      project.remove('.github');
      before(project);
      apply(project.root, readConfig(project.root), { kit: applyKit, kitRef: applyKit.commit ?? COMMIT });
      change(project);
      return await doctor(project.root, readConfig(project.root), { offline: true, kit: doctorKit });
    } finally {
      project.dispose();
    }
  }

  it('passes the sample project after apply', async () => {
    const result = await checkApplied(() => {});
    assert.deepEqual(result.problems, []);
    // The kit's steps: setup, run-tests and publish-run; setup in pr-checks; setup and publish-pages; setup and
    // submit-scenario; squash-pages.
    assert.ok(result.notes.includes(`Kit actions OK: 9 step(s) at v${VERSION}, commit bbbbbbb.`), result.notes.join('\n'));
    assert.ok(result.notes.includes('Generated OK: 20 file(s) as simpright apply writes them (.simpright/state.json).'), result.notes.join('\n'));
    assert.ok(result.notes.includes("Package OK: package.json has the kit's packages and scripts as simpright apply writes them."), result.notes.join('\n'));
  });

  it('passes a project without secrets, whose callers pass none, and still finds secrets: inherit', async () => {
    const noSecrets = (p: Project) => p.edit('simpright.yml', 'secrets: [SHOP_USER, SHOP_PASSWORD]', 'secrets: []');
    assert.deepEqual((await checkApplied(() => {}, { before: noSecrets })).problems, []);
    const caller = '.github/workflows/ui-regression.yml';
    const inherit = (p: Project) => p.edit(caller, '    uses: ./.github/workflows/playwright-run.yml\n', '    uses: ./.github/workflows/playwright-run.yml\n    secrets: inherit\n');
    const result = await checkApplied(inherit, { before: noSecrets });
    assert.ok(result.problems.includes(`${caller} (job tests): must pass the secrets none by name (ci.secrets; never secrets: inherit)`), result.problems.join('\n'));
  });

  const applied: Case[] = [
    { name: 'a generated file changed by hand', change: (p) => p.edit('.github/workflows/pr-checks.yml', 'timeout-minutes: 15', 'timeout-minutes: 20'), expect: [`.github/workflows/pr-checks.yml: differs from what simpright apply writes (kit ${VERSION})`] },
    { name: 'a generated file deleted', change: (p) => p.remove(SQUASH), expect: [`${SQUASH}: missing: simpright apply writes it`] },
    {
      name: 'a new test folder before apply ran again',
      change: (p) => p.write('tests/ui/checkout/checkout.spec.ts', ''),
      expect: ['.github/workflows/custom-ui.yml: differs from what simpright apply writes', 'the area input must be a choice of all, then the folders in tests/ui: cart, checkout, products'],
    },
    {
      name: 'a removed run whose workflow is left',
      change: (p) => p.edit('simpright.yml', "  - id: smoke\n    label: Smoke\n    note: UI + API\n    project: all\n    grep: '@smoke'\n", ''),
      expect: ['.github/workflows/smoke.yml: simpright apply no longer writes it', 'publishes the family smoke, which has no entry in simpright.yml runs'],
    },
    { name: 'a part apply needs more for', change: (p) => p.edit('simpright.yml', 'parts:\n  scenarios: true\n', 'parts:\n  scenarios: true\n  wiki: true\n'), expect: ['simpright.yml: parts.wiki needs paths.wiki'] },
    { name: "a kit action pinned to a tag", change: (p) => p.edit(SQUASH, SQUASH_PIN, 'squash-pages@v1'), expect: [`${SQUASH}: uses Zaytsman/SimpRightKit/actions/squash-pages@v1: pin the kit's actions to a full commit SHA`], unexpected: ['differs from what'] },
    { name: 'a kit action pinned without its version', change: (p) => p.edit(SQUASH, SQUASH_PIN, `squash-pages@${COMMIT}`), expect: [`without its version in a comment (# v${VERSION})`] },
    { name: "the kit's actions at two releases", change: (p) => p.edit(SQUASH, SQUASH_PIN, `squash-pages@${'c'.repeat(40)} # v${VERSION}`), expect: ["the kit's actions are pinned at more than one release"] },
    { name: 'a kit action input the action lacks', change: (p) => p.edit(SQUASH, 'token: ${{ github.token }}', 'tokn: ${{ github.token }}'), expect: [`${SQUASH} (job squash): passes tokn to Zaytsman/SimpRightKit/actions/squash-pages, which has no such input (the kit's actions/squash-pages/action.yml)`, 'must pass token to Zaytsman/SimpRightKit/actions/squash-pages'] },
    { name: 'a kit action that the kit lacks', change: (p) => p.edit(SQUASH, SQUASH_PIN, `squash-pagez@${COMMIT} # v${VERSION}`), expect: [`uses Zaytsman/SimpRightKit/actions/squash-pagez@${COMMIT}, but kit ${VERSION} has no such action`] },
    { name: "another Node version through the kit's setup", change: (p) => p.edit('.github/workflows/pr-checks.yml', 'node-version: 24', 'node-version: 22'), expect: ['.github/workflows/pr-checks.yml (job verify): sets up Node 22, but ci.node in simpright.yml is 24'] },
    {
      name: "a kit script changed by hand",
      change: (p) => p.edit('package.json', '"doctor": "simpright doctor"', '"doctor": "simpright doctor --offline"'),
      expect: ['package.json: scripts.doctor: is "simpright doctor --offline", but simpright apply writes "simpright doctor"'],
    },
    {
      name: "a kit package pinned at another version than the installed one",
      change: (p) => p.edit('package.json', '"simpright": "file:../../packages/simpright"', '"simpright": "0.0.1"'),
      expect: [`package.json: devDependencies.simpright: pins 0.0.1, but the installed kit is ${VERSION}: run npm install`],
    },
  ];
  for (const testCase of applied) {
    it(`finds ${testCase.name}`, async () => assertProblems(await checkApplied(testCase.change), testCase.expect, testCase.unexpected));
  }

  it("finds the kit's actions pinned at another release than the installed packages", async () => {
    const result = await checkApplied(() => {}, { applyKit: { ...RELEASE, version: '0.0.9' } });
    assertProblems(result, [`the kit's actions are pinned at v0.0.9, but the installed kit is ${VERSION}`]);
  });

  it("finds the kit's actions pinned at a commit that isn't the release's", async () => {
    const result = await checkApplied(() => {}, { doctorKit: { ...RELEASE, commit: 'c'.repeat(40) } });
    assertProblems(result, [`the kit's actions are pinned at bbbbbbb, but kit ${VERSION} is commit ccccccc`]);
  });

  it('passes the agents part after apply', async () => {
    const result = await checkApplied(() => {}, { before: agentsOn });
    assert.deepEqual(result.problems, []);
    assert.ok(result.notes.includes("Agents OK: .claude/ has the simpright-qa plugin's 14 skill(s) and 9 agent(s)."), result.notes.join('\n'));
    assert.ok(result.notes.some((note) => /^Generated OK: \d+ file\(s\)/.test(note) && !note.startsWith('Generated OK: 9 ')), result.notes.join('\n'));
  });

  it('finds a plain file of the QA plugin changed by hand, and says to run apply', async () => {
    const file = '.claude/agents/simpright-qa-test-reviewer.md';
    const result = await checkApplied((p) => p.write(file, `${p.read(file)}\nAlso check the comments.\n`), { before: agentsOn });
    assertProblems(result, [`${file}: differs from what simpright apply writes (kit ${VERSION})`]);
    assert.ok(result.hints.some((hint) => hint.includes("the plugins' files in .claude/")), result.hints.join('\n'));
  });
});

describe('simpright doctor: the template check', () => {
  const withTemplate = (p: Project) => p.edit('simpright.yml', 'project:\n  language', 'template: v0.1.0\n\nproject:\n  language');
  /** A fetch that answers from `files` (path → text; missing: 404) and records the URLs it was asked for. */
  const stubFetch = (files: Record<string, string>, urls: string[] = []) =>
    (async (url: string | URL | Request) => {
      urls.push(String(url));
      const file = String(url).replace(/^https:\/\/raw\.githubusercontent\.com\/Zaytsman\/SimpRightTemplate\/refs\/tags\/v0\.1\.0\//, '');
      const text = files[file];
      return text === undefined ? new Response('404: Not Found', { status: 404 }) : new Response(text);
    }) as typeof fetch;
  const sampleCore = () => {
    const core = ['src/core/base.ts', 'src/core/helpers.ts', 'src/core/types.ts', 'docs/conventions.md'];
    return Object.fromEntries(core.map((file) => [file, readFileSync(path.join(KIT, 'examples/sample-project', file), 'utf8').replace(/\r\n/g, '\n')]));
  };

  it("compares the core files with the template's at the recorded tag", async () => {
    const urls: string[] = [];
    const result = await check(withTemplate, { fetch: stubFetch(sampleCore(), urls) });
    assert.deepEqual(result.problems, []);
    assert.ok(result.notes.includes('Template OK: 4 core file(s) match SimpRightTemplate v0.1.0.'));
    assert.ok(urls.includes('https://raw.githubusercontent.com/Zaytsman/SimpRightTemplate/refs/tags/v0.1.0/src/core/base.ts'));
  });

  it('finds a file that differs or is missing on either side', async () => {
    const files = { ...sampleCore(), 'src/core/base.ts': 'changed\n' };
    delete (files as Record<string, string>)['src/core/helpers.ts'];
    const result = await check((p) => {
      withTemplate(p);
      p.remove('src/core/types.ts');
    }, { fetch: stubFetch(files) });
    assertProblems(result, ['src/core/base.ts: differs (SimpRightTemplate v0.1.0)', 'src/core/helpers.ts: missing in the template (SimpRightTemplate v0.1.0)']);
    assert.ok(result.hints.some((hint) => hint.startsWith('Core files stay as SimpRightTemplate v0.1.0 ships them: undo the change')));
  });

  it('names an unknown tag once', async () => {
    const result = await check(withTemplate, { fetch: stubFetch({}) });
    assert.deepEqual(result.problems, ['simpright.yml template: SimpRightTemplate has no tag v0.1.0, or none of the core files']);
  });

  it("says when it can't read the template", async (t) => {
    skipWaits(t);
    const result = await check(withTemplate, { fetch: (async () => { throw new Error('getaddrinfo ENOTFOUND'); }) as typeof fetch });
    assert.deepEqual(result.problems, ["simpright.yml template: couldn't read SimpRightTemplate v0.1.0: getaddrinfo ENOTFOUND"]);
  });

  it('leaves the check out with --offline', async () => {
    const result = await check(withTemplate, { offline: true, fetch: (async () => assert.fail('no fetch offline')) as typeof fetch });
    assert.ok(result.notes.includes('Template: not checked (--offline).'));
  });
});

describe('parseJsonc', () => {
  it('drops comments and trailing commas, but not inside strings', () => {
    const text = '{\n  // a comment\n  "a": "./src/*", /* another */ "b": ["http://x/y", "a,]"],\n}';
    assert.deepEqual(parseJsonc(text), { a: './src/*', b: ['http://x/y', 'a,]'] });
  });
});

describe('the simpright command', () => {
  const run = (args: string[]) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

  it('exits with 0, 1 or 2', () => {
    const project = sampleProject();
    try {
      const ok = run(['doctor', '--offline', '--root', project.root]);
      assert.equal(ok.status, 0, ok.stderr);
      assert.match(ok.stdout, /^Config OK/);
      project.edit('simpright.yml', 'pages: src/app/pages', 'pages: src/app/screens');
      const failed = run(['doctor', '--offline', '--root', project.root]);
      assert.equal(failed.status, 1);
      assert.match(failed.stderr, /simpright doctor found 1 problem\(s\):\n {2}- simpright\.yml: paths\.pages/);
      assert.equal(run(['doctr']).status, 2);
      assert.equal(run(['doctor', '--root', path.join(project.root, 'src')]).status, 1);
    } finally {
      project.dispose();
    }
  });
});
