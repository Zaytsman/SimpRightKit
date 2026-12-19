#!/usr/bin/env node
// The simpright-scenarios command: `validate` checks the scenarios, bugs and specs (src/validate.ts lists the checks);
// `check-step-titles` checks the step titles of a run against the scenarios (src/step-titles.ts); `add` adds a requested
// scenario to its file (src/add.ts). Exits with 0 when everything checks out, 1 when something doesn't, and 2 on a usage
// error; `add` exits with 3 when the project was invalid before the request.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ConfigError, projectRoot, readConfig, UsageError } from 'simpright/config';
import { addScenario } from './add.ts';
import { checkStepTitles } from './step-titles.ts';
import { validateScenarios } from './validate.ts';

const USAGE = `usage: simpright-scenarios validate [--root <dir>]
       simpright-scenarios check-step-titles [<results.json>] [--root <dir>]
       simpright-scenarios add --file <scenario file> --request <yaml file> [--taken <ID,ID>] [--json] [--root <dir>]
  validate           check the bug files, the scenario files and their links to the specs; prints the next free IDs
  check-step-titles  check that every test's steps are its scenario's, verbatim, in a Playwright JSON report
                     (default: test-results/results.json)
  add                add the one scenario in the request, a file in the scenario files' format, to the scenario file (a
                     new one too), as a manual scenario with the next free ID; --taken names IDs it must not use,
                     --json prints the result as JSON
  --root             the project's folder (default: the nearest folder up with simpright.yml)`;

const version = () => (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;

function main(argv: string[]): number {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { root: { type: 'string' }, file: { type: 'string' }, request: { type: 'string' }, taken: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } },
  });
  if (values.version) {
    console.log(version());
    return 0;
  }
  const [command, ...rest] = positionals;
  if (values.help || command === undefined || command === 'help') {
    console.log(USAGE);
    return values.help || command === 'help' ? 0 : 2;
  }

  if (command !== 'add') {
    const option = (['file', 'request', 'taken', 'json'] as const).find((name) => values[name] !== undefined);
    if (option) throw new UsageError(`--${option} is an option of add.`);
  }

  if (command === 'validate') {
    if (rest.length > 0) throw new UsageError(`Unexpected argument '${rest[0]}'.`);
    const root = projectRoot(values.root);
    const { problems, notes } = validateScenarios(root, readConfig(root));
    if (problems.length > 0) {
      console.error(`Scenario validation failed with ${problems.length} error(s):`);
      for (const problem of problems) console.error(`  - ${problem}`);
      return 1;
    }
    for (const note of notes) console.log(note);
    return 0;
  }

  if (command === 'check-step-titles') {
    if (rest.length > 1) throw new UsageError(`Unexpected argument '${rest[1]}'.`);
    const root = projectRoot(values.root);
    const reportFile = path.resolve(root, rest[0] ?? 'test-results/results.json');
    const result = checkStepTitles(root, readConfig(root), reportFile);
    for (const { text, annotation } of result.mismatches) {
      console.log(text);
      if (process.env.GITHUB_ACTIONS === 'true') console.log(annotation);
    }
    console.log(`${result.matched} tests with every step title verbatim, ${result.mismatches.length} with a mismatch (${reportFile}).`);
    return result.mismatches.length > 0 ? 1 : 0;
  }

  if (command === 'add') {
    if (rest.length > 0) throw new UsageError(`Unexpected argument '${rest[0]}'.`);
    if (!values.file || !values.request) throw new UsageError('add needs --file and --request.');
    const root = projectRoot(values.root);
    const result = addScenario(root, { file: values.file, yaml: readFileSync(values.request, 'utf8'), taken: values.taken?.split(',').filter(Boolean) });
    const { added, problems, projectProblems } = result;
    if (values.json) console.log(JSON.stringify(result));
    else if (added) {
      console.log(`Added ${added.id} to ${added.file}${added.newFile ? ' (a new file)' : ''}${added.newArea ? `, and the area ${added.newArea} to simpright.yml` : ''}.`);
    } else {
      console.error(projectProblems.length > 0 ? 'The project was invalid before the request, so nothing was added:' : 'The request has a problem, so nothing was added:');
      for (const problem of [...projectProblems, ...problems]) console.error(`  - ${problem}`);
    }
    return added ? 0 : projectProblems.length > 0 ? 3 : 1;
  }

  throw new UsageError(`Unknown command '${command}'.`);
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(`Scenario validation failed with ${error.problems.length} error(s):`);
    for (const problem of error.problems) console.error(`  - ${problem}`);
    process.exitCode = 1;
  } else if (error instanceof UsageError || (error as { code?: string }).code?.startsWith('ERR_PARSE_ARGS')) {
    console.error(`${(error as Error).message}\n${USAGE}`);
    process.exitCode = 2;
  } else {
    throw error;
  }
}
