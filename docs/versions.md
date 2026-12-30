# Versions and upgrades

The kit's packages, its CI actions and its plugins share one version: a kit release pins them all. SimpRightTemplate has versions of its own, git tags, and `template` in a project's `simpright.yml` records the one its core files came from.

From 1.0.0 on, the kit and the template follow semantic versioning: a breaking change waits for the next major release, and comes with the [CHANGELOG](../CHANGELOG.md)'s steps and, for a key that moved or went, one line from every command that says so. Before 1.0.0, a minor release could change anything below; its CHANGELOG entry says how to upgrade.

## What the kit keeps stable in 1.x

| What | The promise |
|---|---|
| `simpright.yml` and `init`'s answers file | Every key and value the 1.0 schemas accept keeps its meaning. New keys are optional. |
| Scenario and bug files | A file that's valid under 1.0 stays valid. A new check that would fail a 1.0 project comes as a warning until the next major release; a fix to a check that wrongly passed is a fix. |
| The commands | `simpright init`, `apply`, `doctor` and `upgrade`; `simpright-scenarios validate`, `check-step-titles` and (since 1.1) `add`; `simpright-portal publish-run`, `build-pages`, `build-test-cases`, `build-bugs`, `build-config`, `preview` and (since 1.2) `open`: their names, their options and their exit codes (0, 1, 2, and 3 for `add` in a project that was already invalid). |
| The files `apply` owns | Their paths: the workflows (a run's `workflow` name included), the issue form for submitted scenarios, `.github/dependabot.yml`, the skills and agents in `.claude/`, `.simpright/state.json`; and the npm scripts' names. Their content changes in any release: rewriting it is what `apply` is for. |
| What you type | `/simpright-setup`, `/simpright-doctor`, the QA agents' commands and the agents' names, as [their page](../plugins/simpright-qa/README.md#the-commands) lists them. New ones may come; none is renamed or removed. One exception was made: kit 1.5 took the prefix `simpright-qa-` off the QA commands, the agents and their files in `.claude/`. |
| The CI actions | `Zaytsman/SimpRightKit/actions/<name>` and their inputs (a new input is optional), and the site they publish. |
| The Pages site | Layout version 1 (`site.json`): every 1.x portal publishes into a layout-1 site, so the runs published earlier stay readable. |
| Node.js | 22 or later. A version is dropped only after its end of life, in a release that says so. |

Not promised: the content of the generated files and of the skills and agents (how the agents work improves), the portal's look, the modules `simpright/config` and `simpright/workflows` (they're for the kit's own packages), anything else in `dist/`, and the sample project.

**How it's kept:** the kit's E2E checks set up a project from template v1.0.0 for all of 1.x, and every 1.x release must `apply`, `doctor` and validate it with nothing to change by hand.

## What the template keeps stable in 1.x

The seams (`src/config/project.ts`'s members, as `defineProject` types them, and the shape of `src/config/roles.ts`); what your own code builds on: `BaseClient`'s helpers, `BasePage`, `BaseComponent`, `BaseDialog`, the base fixtures' names, the assertion and HTTP check helpers, `sendAndAttach`, `fillSecret`, `waitForApiResponse` and `uniqueName`; the path aliases; the folders the conventions name; and the variables `TEST_ENV`, `UI_AUTH_MODE`, `HEADLESS` and `DISABLE_API_COVERAGE`. A change that would break your project's own code waits for 2.0.

Not promised: the examples (a starting point), the template's own hand-written CI, and the README and CLAUDE.md that `/simpright-setup` rewrites. Template 1.x pins kit 1.x, and any kit 1.x works with any template 1.x core.

## Upgrading the kit

1. Dependabot opens one pull request for the kit (the group `simpright-kit` that `apply` writes into `.github/dependabot.yml`): the three packages and the actions' pins together, weekly and 7 days after a release, into the work branch when the project has one.
2. On its branch, run `npm run apply`: it rewrites the skills and agents and anything else the new version writes differently. Commit, and push.
3. `verify` passes (`doctor` fails while `apply` hasn't run), and you merge.

Without Dependabot, the same by hand: the three packages at the new version (`npm install --save-exact --save-dev simpright@<version> @simpright/scenarios@<version> @simpright/portal@<version>`, the ones the project has), then `npm run apply`. A release with other steps names them in its CHANGELOG entry.

## Upgrading the core

A project never edits a core file (`core.files`): `npm run doctor` compares them with the template at the `template` tag, and `verify` fails while one differs. So moving to a newer template version is a plain replacement:

```bash
npx simpright upgrade --dry-run                 # the core files that change, and your own files that the template changed too
npx simpright upgrade [--template <tag>]        # without --template: the template's newest tag of this kit's major version
```

It stops when a core file differs from the recorded tag; it writes the new version's core files, updates `template` and `core` in `simpright.yml` (comments kept), and never touches the seams. A core file the new version drops stays as your own file, and the report names it.

Your own files that came with the template, such as a seam, `CLAUDE.md` or the docs' index (`docs/framework/README.md`), stay as they are too, even when the new version changes them. The report names them: copy the new version's where you haven't changed the file, and compare the others with yours; it links the template's changes. The release notes say when a seam needs a change; the typecheck shows where.

## Your own changes

- **To the core:** a change the core needs goes into SimpRightTemplate (an issue or a pull request), and your project moves to the version that has it. Meanwhile, put the code in your own files: the core's seams and your app's own base classes (`AppPage`, `apiChecks.ts`, `apiSteps.ts`) are there for that.
- **To a generated file:** change `simpright.yml` and run `apply`. A hand edit stops the next `apply` with the diff (`--force` overwrites it).
