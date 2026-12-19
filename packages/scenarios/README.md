# @simpright/scenarios

Test scenarios and bugs as YAML files, part of the [SimpRight Kit](https://github.com/Zaytsman/SimpRightKit). A scenario file is the source of truth for what gets automated. This package holds the schemas of scenario and bug files, a validator that keeps them and the Playwright specs in sync, and a check of a run's step titles.

```bash
npm install --save-dev @simpright/scenarios
npx simpright-scenarios validate [--root <dir>]
npx simpright-scenarios check-step-titles [<results.json>] [--root <dir>]
npx simpright-scenarios add --file <scenario file> --request <yaml file> [--taken <ID,ID>] [--json] [--root <dir>]
```

Exits with 0 when everything checks out, 1 when something doesn't, and 2 on a usage error.

## What it needs

- Node.js 22 or later, and [`simpright`](../simpright) at the same kit version: it reads `simpright.yml` through it.
- In `simpright.yml` ([the reference](../../docs/simpright-yml.md)): `paths.scenarios`, `paths.scenarioSchema` and `paths.tests`; `ids` (the layers' prefixes and digits, the areas, the file-name patterns) and `roles`; for bugs, `paths.bugs`, `paths.bugSchema` and `ids.bugs`; and a layer's known-issue line from `agents.<layer>.knownIssue` when the project has the agents' facts.
- For `check-step-titles`: a Playwright JSON report of a run (`test-results/results.json` in a project made from the template, which writes one on every run).

## Install and turn off

In a kit project the part is `parts.scenarios` in `simpright.yml`, on in the template: `npx simpright apply` adds the package, the scripts `validate:scenarios` and `check:step-titles`, and the scenario layers' and the bugs' folders. With `parts.scenarios: false`, `apply` removes the package and the scripts and leaves the files; the QA agents and the portal's Test Cases and Bugs pages need the part, so they go off first. Any other Playwright project: `npm install --save-dev @simpright/scenarios` and a `simpright.yml`.

## The files

- `<paths.scenarios>/<layer>/<area>/<name>.yml`: a suite of scenarios (`suite`, `tags`, `scenarios`), with a layer and area from `simpright.yml`'s `ids`. Each scenario has an `id` numbered across its layer (`API-0001`, `UI-001`), a `name`, a `status` (`manual` or `automated` with `automatedIn`), optional `tags`, `role`, `preconditions` and `knownIssue` with its `bug`, and `steps`, of which at least one starts with `Verify`.
- `<paths.bugs>/<ID>.yml`: one bug per root cause (`BUG-001`), shared by the scenarios that hit it.

Point the files at the installed schemas (the path from each file to `node_modules`), and set the same paths in `simpright.yml` (`paths.scenarioSchema`, `paths.bugSchema`), where editors and agents look for them:

```yaml
# yaml-language-server: $schema=../../../node_modules/@simpright/scenarios/schemas/scenarios.schema.json
```

## What `validate` checks

- **The config:** each layer has its own ID prefix and the bugs' prefix is none of them; `paths.bugs`, `paths.bugSchema` and `ids.bugs` come together; every `ids.fileNames` pattern is a regex for a layer; `paths.scenarioSchema` and `paths.bugSchema` are this version's schemas.
- **Bug files:** each is `<bugs>/<ID>.yml`, matches the schema with its keys in the schema's order, and has an ID with the prefix and digits of `ids.bugs`, a layer and area from `ids`, and a `resolved` date exactly when it isn't open.
- **Scenario files:** each lives in `<layer>/<area>/` with a name that matches the layer's `ids.fileNames` pattern (else any kebab-case name), matches the schema, and has its keys in the agreed order. IDs are unique and have the layer's prefix and digits. A `role` is one of `roles`. A `knownIssue` comes with an open `bug` that has a file. A `@smoke` scenario is automated and has no known issue.
- **Specs:** `automatedIn` is `<tests>/<layer>/<area>/<name>.spec.ts`, named after the scenario file. The spec has a `// Scenarios: <file>` comment, a `test.describe('<tags> - <suite>')`, a `test('<ID>: <name>')` with the name verbatim and the scenario's tags in its tag option, and, for a known issue, the layer's known-issue line (`agents.api.knownIssue`, `agents.ui.knownIssue`; a layer without agents facts gets the kit's default, `test.fail(true, 'Known issue {bug}: {text}');`) with the bug and text. Every test in `paths.tests` starts with an ID whose scenario names that spec, and every `Known issue` line belongs to a scenario there.

It ends with the next free ID of each layer and of the bugs.

## `check-step-titles`

Each test's top-level `test.step` titles must be its scenario's steps, verbatim and in order. Step titles are often template parameters, so only a run shows them: the check reads a Playwright JSON report (default `test-results/results.json`). A failed test is compared up to the step it reached, and a skipped one isn't compared. In GitHub Actions each mismatch is also a warning on the spec.

## `add`

Adds one scenario to a scenario file, as the [portal's Submit Scenario page](../portal#submit-scenario) needs it: the request is a file in the scenario files' format with one scenario. Only its `name`, `ref`, `role`, `preconditions` and `steps` are taken; the status is `manual` and the ID the layer's next free one (`--taken` names IDs to leave out).

- An existing file keeps everything it has, and gets the scenario at its end. A new file gets the request's `suite` and its area's tag.
- An area that isn't in `ids.areas` yet is added to `simpright.yml`.
- It validates the project before and after. When something is wrong, no file changes.

It exits with 0 when the scenario was added, 1 when the request has a mistake, 2 on a usage error, and 3 when the project was already invalid. `--json` prints the result for a script.

## License

[MIT](LICENSE)
