# Changelog

The kit's packages share one version; each release lists what changed in each of them.

## 1.5.1 (unreleased)

- **The kit's checks:** the E2E sets up SimpRightTemplate v1.5.0, the template that ships with kit 1.5.0 (`e2e/template.json`), and the `upgrade` job moves a copy of v1.4.2 to it: one core file changes, doc 09. The frozen case stays at v1.0.0.

## 1.5.0 (2026-12-30)

Shorter names for the QA agents, and a setup that looks up your app's test ids.

**This release breaks a promise of 1.x:** the QA commands and agents lose the prefix `simpright-qa-`, although [versions](https://github.com/Zaytsman/SimpRightKit/blob/main/docs/versions.md) said that no name would change before 2.0. The long names were hard to read. The old ones are gone, with no aliases.

To upgrade from 1.4, in a project with the QA agents: the three packages at 1.5.0 (one Dependabot pull request, group `simpright-kit`), `npm install`, then `npx simpright apply`, which renames the files in `.claude/`. Then:

1. Type the short names: `/review-tests`, not `/simpright-qa-review-tests`.
2. Search your own files for `simpright-qa-` (docs, `CLAUDE.md`, comments in `simpright.yml`) and take it out.
3. If `apply` stops because you have a skill or an agent with the same name, rename yours and run it again. `--force` would overwrite it.

- **The QA agents:** `/simpright-qa-<skill>` is `/<skill>` in a project, and `simpright-qa-<agent>` is `<agent>`. The setup's commands keep their names (`/simpright-setup`, `/simpright-doctor`), the shared files stay in `.claude/simpright-qa/`, and an installed plugin's commands still start with `/simpright-qa:`.
- **simpright:** the README that `apply` writes next to a plugin's shared files lists the names of its skills and agents, since the names no longer say where they come from. When `apply` removes skills or agents, it removes the folders in `.claude/` that this leaves empty too.
- **The `simpright` plugin** (the setup): before its summary, it opens your app's start page once, logged out, and takes the test-id attribute the page uses most (`scripts/test-ids.mjs` in the skill). It used to assume `data-testid`, which it now takes only when the page has no test ids or can't be opened. The summary says which it was.
- **@simpright/portal, the submit-scenario action:** they name the command that automates a manual scenario by its short name.
- **Start a project from an empty folder with Claude Code:** paste one sentence, and Claude copies the template, installs it, runs the example tests and starts the setup interview, which also puts the project on GitHub if you want that ([docs/start-with-claude.md](https://github.com/Zaytsman/SimpRightKit/blob/main/docs/start-with-claude.md)). It needs no kit upgrade.
- **The kit's checks:** the E2E sets up SimpRightTemplate v1.4.2, the template that ships with kit 1.4.2 (`e2e/template.json`), and the `upgrade` job moves a copy of v1.4.1 to it: one core file changes, doc 09. The frozen case stays at v1.0.0.

## 1.4.2 (2026-12-30)

Small fixes from a live run of the 1.4.1 setup.

To upgrade from 1.4.1: the three packages at 1.4.2 (one Dependabot pull request, group `simpright-kit`), `npm install`, then `npx simpright apply`, which rewrites the setup's files in `.claude/` and, with the CI part, the actions' pins. Nothing in `simpright.yml` has to change.

- **simpright:** `init` removes the template's `SECURITY.md`, which would send your project's security reports to SimpRightTemplate. In a project already set up, look at yours: when it links to `Zaytsman/SimpRightTemplate`, delete it or write your own. `init --defaults` still changes nothing.
- **simpright:** `init` keeps `agents.liveApi.transient` when the answers name the app the project already tests, and empties it only for another app.
- **The `simpright` plugin** (the setup): the offer to add API or UI tests is in the summary, where you can answer it, not in a line before the next question. When you type the demo shop's URL as your own app, the summary says so and offers to keep its examples.
- **The kit's checks:** the E2E sets up SimpRightTemplate v1.4.1, the template that ships with kit 1.4.1 (`e2e/template.json`), and the `upgrade` job moves a copy of v1.4.0 to it: three core files change, `src/utils/envUtils.ts` and docs 02 and 09. The frozen case stays at v1.0.0.

## 1.4.1 (2026-12-29)

Fixes from the first live runs of the new setup.

To upgrade from 1.4.0: the three packages at 1.4.1 (one Dependabot pull request, group `simpright-kit`), `npm install`, then `npx simpright apply`, which rewrites the setup's and the agents' files in `.claude/` and, with the CI part, the actions' pins and the last step of `playwright-run.yml`. Nothing in `simpright.yml` has to change.

- **The `simpright` plugin** (the setup):
  - It asks for three approvals instead of six: the summary, which now covers everything written on your computer, the commit, and one list for GitHub, the new repository included.
  - The summary and the GitHub list are messages that wait for your reply, so you can read them in full before you answer.
  - A project set up with `example` can switch to your own app in the same folder: `/simpright-setup`, "Test my own app".
  - It says what to do when GitHub refuses a push because the login has no `workflow` scope, and that runs on GitHub fail until the secrets are set.
- **simpright:** `doctor`'s `No tests:` note says that a run without tests passes only once the secrets in `ci.secrets` are set. The tests read them before anything else, so a run without them fails.
- **simpright:** `init` that drops a layer drops its limit in `portal.healthThreshold` too, for a project whose portal is already set up.
- **simpright:** a failed run's message links to its report only when there is one, and names `npm run portal:open` for a repository without GitHub Pages.
- **The kit's checks:** the E2E sets up SimpRightTemplate v1.4.0, the template that ships with kit 1.4 (`e2e/template.json`), and the `upgrade` job moves a copy of v1.3.0 to it: three core files change, the page inspector and docs 09 and 11. The frozen case stays at v1.0.0.

## 1.4.0 (2026-12-29)

A shorter setup: it asks for what only you know, and shows the defaults for the rest.

To upgrade from 1.3.x: the three packages at 1.4.0 (one Dependabot pull request, group `simpright-kit`), `npm install`, then `npx simpright apply`, which rewrites the setup's files in `.claude/` and, with the CI part, the actions' pins. Nothing in `simpright.yml` has to change. One behavior is different: a test run that finds no test now passes with a warning, where it used to fail. So look at the warnings after you change a run's `paths` or `grep`.

- **The `simpright` plugin** (the setup): the interview has four short steps instead of seven rounds.
  - It starts with your app's URLs, and they decide the layers. `example` sets the project up with the demo shop the sample tests use.
  - One question decides where the tests run, on GitHub with everything that comes with it or locally, and one adds the QA agents.
  - It can create the GitHub repository for you, public or private, and it makes the GitHub settings from one list, after one question. For an organization on GitHub Enterprise Cloud, it publishes the portal of a private repository privately.
  - It learns how your login works from the app's source code, its API docs or your description, and shows what it found.
  - The folders, the branch, the runs' times (at night in your time zone), the portal's pages and the rest have defaults, which the summary shows and you can change there.
  - In a project already set up, it can add a login.
- **The `run-tests` action:** a run that finds no test passes with a warning on the run's page, and the portal shows it as "No tests". It used to fail with "No tests found", on every schedule of a new project. `doctor`'s `No tests:` note says so.
- **@simpright/portal:** a long word in the portal's title, such as a repository's name, wraps instead of widening the page.
- **The kit's checks:** the E2E sets up SimpRightTemplate v1.3.0, the template that ships with kit 1.3 (`e2e/template.json`), and the `upgrade` job moves a copy of v1.2.0 to it: one core file changes, doc 09. The frozen case stays at v1.0.0. The tests on macOS run weekly and by hand, in a workflow of their own, instead of on every pull request.

## 1.3.0 (2026-12-25)

A light theme for the portal, and a portal that loads nothing from outside its own site.

To upgrade from 1.2.x: the three packages at 1.3.0 (one Dependabot pull request, group `simpright-kit`), `npm install`, then `npx simpright apply`. Nothing in `simpright.yml` has to change. The portal changes with the first publish after the merge; its other pages follow with the next Publish Test Cases run.

- **@simpright/portal:** a light theme, on every page of the portal. A page follows the visitor's system, light or dark, so a portal that was always dark now shows light to visitors whose system is. The button with the sun or the moon, at the top right of each page, switches the theme; the choice holds on every page and in open tabs, and going back to the system's own theme follows the system again. The dark theme's colors are the same as before. The Playwright reports and the API coverage report have their own looks.
- **@simpright/portal:** the portal loads nothing from outside its own site. Chart.js and the IBM Plex fonts come with it, in a new folder of the site, `portal-assets/` (about 430 KB, rewritten on every publish), instead of from jsDelivr and Google Fonts. It works offline and on a closed network, and a reader's visit isn't seen by either.
  - The scrollbars and the browser's own controls follow the theme on every page. In dark, only Submit Scenario and Runs Schedule had them dark before.
- **simpright:** `init`, `doctor` and `upgrade` try a download from GitHub again when its server answers with an error (5xx) or the connection fails, up to three times within about five seconds. One such answer used to stop them.
- **The kit's own code:** the pages' colors and fonts are in one file, `packages/portal/pages/theme.css`, and the switch in `theme.js`. A test checks the contrast of both themes. The page tests use ports of their own (4183 and 4184), and fail on any request that leaves the site.
- **The kit's checks:** the E2E sets up SimpRightTemplate v1.2.0, the template that ships with kit 1.2 (`e2e/template.json`), and the `upgrade` job moves a copy of v1.1.0 to it: two core files change, docs 09 and 10. The frozen case stays at v1.0.0.

## 1.2.0 (2026-12-20)

The portal without GitHub Pages, opened on your machine with one command, and a page with the runs' schedule.

To upgrade from 1.1.x: the three packages at 1.2.0 (one Dependabot pull request, group `simpright-kit`), `npm install`, then `npx simpright apply`, which adds the script `portal:open` and rewrites the setup's files in `.claude/` and, with the CI part, the actions' pins. Nothing in `simpright.yml` has to change. The portal changes with the first publish after the merge.

- **The portal without GitHub Pages:** `npm run portal:open` fetches the newest portal from the `gh-pages` branch and opens it on your machine, for a private repository or a look without Pages. It uses your own git access and makes no copy of the site. [docs/private-portal.md](https://github.com/Zaytsman/SimpRightKit/blob/main/docs/private-portal.md) has that, what Pages offers a private repository, and how to serve the portal from your own hosting.
  - **@simpright/portal:** the command, `simpright-portal open`.
  - **simpright:** `apply` adds the script `portal:open` with the portal part.
  - **The `simpright` plugin** (the setup): for a private repository, the interview and the GitHub settings offer leaving Pages off.
- **@simpright/portal:**
  - **Runs Schedule,** a new page linked from the dashboard's side panel: the test runs that start on their own, each with its schedule, its next start in the reader's local time and a link to its workflow on GitHub, then the runs started by hand. It says so when nothing is scheduled. Every portal has it, the dashboard alone (`portal: {}`) too, and every publish refreshes it; there's nothing to set.
  - The "Duration per run" charts are in minutes, not seconds, and a point's tooltip says the duration as the cards do.
  - The side panel's "Schedule a test run" is now "Start a test run": it opens the repository's Actions page, where runs are started by hand.
  - The line under "Automation Portal" is gone from the dashboard.
- **The kit's checks:** the E2E sets up SimpRightTemplate v1.1.0, the template that ships with kit 1.1 (`e2e/template.json`), and the `upgrade` job moves a copy of v1.0.0 to it: two core files change, docs 09 and 10. The frozen case stays at v1.0.0.

## 1.1.0 (2026-12-19)

One Test Cases page for every layer, and Submit Scenario: anyone can propose a scenario from the portal, and it arrives as a pull request.

To upgrade from 1.0.x: the three packages at 1.1.0 (one Dependabot pull request, group `simpright-kit`), `npm install`, then `npx simpright apply`. Nothing in `simpright.yml` has to change.

In a project with the Test Cases page, `apply` adds an issue form and a workflow for submitted scenarios. To take them, turn on Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests" in the repository. To leave them out, set `parts.portal: { testCases: true, submitScenario: false }` before `apply`.

- **Submit Scenario:** a page on the portal where anyone can propose a scenario ([how it works](https://github.com/Zaytsman/SimpRightKit/tree/main/packages/portal#submit-scenario)).
  - **@simpright/portal:** the page, `submit-scenario/`, linked from the dashboard and from each suite on the Test Cases page: a form with the project's tags and suites or new ones, the YAML next to it, scenarios with a similar name, a draft kept in the browser, and how to write a good scenario for automation. Submit opens a GitHub issue filled in; Copy YAML copies it.
  - **The CI part:** the issue form `simpright-scenario.yml`, and `submit-scenario.yml` with the new action `submit-scenario`, which checks the request and opens the pull request, or labels the issue `needs-info` and says what to fix.
  - **@simpright/scenarios:** `simpright-scenarios add`, which adds a requested scenario to its file with the next free ID. The validator's message for a precondition that is a check says so.
  - **simpright:** `parts.portal.submitScenario`, on with `testCases` unless it's `false`.
  - **The `simpright` plugin** (the setup): the interview asks about the page, and the GitHub settings have the one it needs, which `/simpright-doctor` checks.
- **@simpright/portal:**
  - **One Test Cases page for every layer,** `test-cases/`, with one button on the dashboard instead of one per layer. It opens on UI; the switch shows the API scenarios in place, loads their data only then, and keeps the search and the status filter. Links to the layers' old pages (`test-cases/ui/`, `test-cases/api/`) forward to it, with the scenario they name. "Copy link" always copies the shown scenario's address.
  - A project with one layer has no switch on that page: it linked to a page that wasn't there.
  - `build-pages` builds only the pages `parts.portal` turns on. `portal: {}`, the dashboard alone, got the Test Cases and Bugs pages too.
  - `portal.json` says whether the site has the two pages (`testCases`, `bugs`), so the dashboard no longer asks for files that may not be there.
  - A manual scenario names the skill that automates it as it's typed since 0.4.0: `/simpright-qa-implement-ui-scenarios`, not `/implement-ui-scenarios`.
- **The kit's checks:** the E2E sets up SimpRightTemplate v1.0.0, the template that ships with kit 1.0 (`e2e/template.json`). The frozen case is at v1.0.0 and stays there for all of 1.x, the guard of what `docs/versions.md` promises. The `upgrade` job moves a copy of v0.5.0 to v1.0.0: five core files change, and the report names `CLAUDE.md`.

## 1.0.0 (2026-12-17)

The first stable release. From here on, a 1.x release breaks nothing that [docs/versions.md](https://github.com/Zaytsman/SimpRightKit/blob/main/docs/versions.md) promises: `simpright.yml`, the scenario and bug files, the commands, the files `apply` owns, what you type, the CI actions and the published site. A breaking change waits for 2.0.

Since 0.5.0 it has the fixes from the release candidate's trials: a new project set up with a login, its own folders and runs, a work branch and rulesets, then its first tests written with the QA agents; and an older project moved from 0.4 to 0.5.

To upgrade from 0.5.x: the three packages at 1.0.0 (one Dependabot pull request, group `simpright-kit`), `npm install`, then `npx simpright apply`, which rewrites the setup's files in `.claude/` and, with the CI part, the actions' pins (`doctor` fails until it has run). Nothing in `simpright.yml` has to change. Then move the core to SimpRightTemplate v1.0.0, which comes out right after the kit because it pins it: `npx simpright upgrade --dry-run`, then `npx simpright upgrade`.

- **simpright:**
  - **`doctor` notes a run that selects no test:** by its project, grep and paths, from the scenario files (with the scenarios part). Playwright would stop with "No tests found" and fail it, a scheduled run on its schedule too: in a project whose examples went, every run; later, a smoke run before any test is tagged `@smoke`. A note, not a problem, since a new project has no tests yet.
  - **`init` takes `app.source`,** a checkout of the app's code (e.g. `../shop`), and writes it as `paths.appSource`, which the QA agents read: the contract writer as its default source, the others as a second one. Nothing checks it exists: CI has no checkout.
  - **`upgrade` names the project's own files that the template changed too** (a seam, `CLAUDE.md`, the docs' index), and leaves them as they are, as before: the ones the project hasn't changed, where it can copy the new version's, and the ones to compare, with a link to the template's changes. The project moved from 0.4 to 0.5 kept its old docs index, whose links had gone dead, and nothing said so.
  - `portal.healthThreshold` says what it is: the highest failure rate at which a regression still counts as healthy.
- **@simpright/portal:** a regression at its threshold is healthy (it had to be below it, so a threshold of 0% showed every run "Unhealthy", failures or none), and its chart's line and points follow. A run without tests, such as a smoke run before any test is tagged, is grey ("No tests") in the run history, the run list and its dot in Latest reports, where it showed green ("0 passed"); a regression whose latest run has none is neither healthy nor unhealthy.
- **The `simpright` plugin** (the setup):
  - round 1's notes about the app go where the agents act on them: lasting harm (failed logins that lock an account, data that can't be deleted) to `agents.liveApi.dangerous`, which the agents never do; the app misbehaving for a while (a data reset, a cache, a rate limit) to `transient`. Before, everything went to `transient`;
  - round 1 asks where the app's source is (optional);
  - round 1's choice of app says what each option keeps: "My own app", or "The examples, as they are" (logged out, unchanged), since "which app" had two right answers when the app to test is the examples' site;
  - the report names the runs `doctor` notes without tests, and when the first scheduled one runs; `/simpright:doctor` explains the note.
- **Docs:** every list of the commands now has `simpright upgrade`, the 1.x promise in `docs/versions.md` first: that table, the kit's README and the package's had left it out.
- **The kit's checks:** the E2E sets up SimpRightTemplate v0.5.0, the template that ships with this kit (`e2e/template.json`), with the framework docs as core files and `uiAuthMode` in the env file. The frozen case moves to it too (it follows the latest tag until the template's 1.0.0, then stays there for all of 1.x), and the `upgrade` job moves a copy of v0.4.1 to v0.5.0: the first upgrade that changes core files (the 11 docs new in the core; `conventions.md`, `env.ts` and four more changed). The frozen case's answers set `app.source`.

## 0.5.0 (2026-12-05)

The release candidate for 1.0: the docs (a page per part, `simpright.yml`'s reference, the guide to building your framework, versions and upgrades), `simpright upgrade` for a project's core files, and the portal on a fresh project. What 1.0 will promise is in [docs/versions.md](https://github.com/Zaytsman/SimpRightKit/blob/main/docs/versions.md); until 1.0.0 it can still change.

To upgrade from 0.4.x: the three packages at 0.5.0 (one Dependabot pull request, group `simpright-kit`), `npm install`, then `npx simpright apply`, which rewrites the setup's files in `.claude/` and, with the CI part, the actions' pins (`doctor` fails until it has run). Then take SimpRightTemplate v0.5.0's core, with the framework docs as core files and `uiAuthMode` in the env file: `npx simpright upgrade --dry-run`, then `npx simpright upgrade`. Two files of your own changed in the template too, and `upgrade` leaves them as they are: copy the new `docs/framework/README.md`, the docs' index, unless you wrote your own, and add to `CLAUDE.md` the template's line that the framework docs are core files ([the template's changes](https://github.com/Zaytsman/SimpRightTemplate/compare/v0.4.1...v0.5.0)).

- **Docs:**
  - a page per part, each with what the part does, what it needs, its keys, and how to turn it on and off: the READMEs of the packages, the CI part and the plugins, and new pages for the wiki (`docs/wiki.md`) and API coverage (`docs/coverage.md`);
  - `docs/simpright-yml.md`: every key of `simpright.yml`, generated from its schema (`npm run docs:build`; a test fails while it's stale);
  - `docs/build-your-framework.md`: the guide, from "Use this template" to tests that run on a schedule and publish a portal;
  - `docs/versions.md`: what a release may change from 1.0 on, and how a project upgrades the kit and its core.
- **simpright:**
  - **`simpright upgrade [--template <tag>] [--dry-run]`** moves a project's core files to a newer SimpRightTemplate version. They must be the template's at the version `simpright.yml` names (`doctor`'s check), so it replaces files and merges nothing: it writes the new version's core files and sets `template` and `core` in `simpright.yml`, keeping the rest of the file, and never touches the seams. Without `--template`, it moves to the template's newest tag of the kit's major version, read from GitHub's API (no token).
  - every key in `simpright.yml`'s schema has a description of its own (26 had none, or only the generic one of a path), which editors show and the reference lists.
- **@simpright/portal:** a fresh project's portal links and loads only what's there. `portal.json` says which runs have a report on the site (`published`) and whether it has coverage (`coverage`); the dashboard lists a run without a report without a link, loads no history for it, and fetches the coverage totals only when they exist, so a new site leaves no 404s in the console. A `portal.json` from before keeps the old behaviour.
- **The `simpright` plugin** (the setup): an app that logs in only through its login page gets `"uiAuthMode": "storageState"` in its env files (SimpRightTemplate v0.5.0's `env.ts` reads it), so its runs need no `UI_AUTH_MODE`, locally or on CI.
- **The kit's checks:** the E2E has a frozen case, a project with every part from the template version a major release keeps working (until 1.0.0, the latest tag), and an `upgrade` job that moves a copy of an older template tag to the current one and checks it, `doctor` online included. The case scripts share `e2e/lib.sh`.
- **The kit's checks:** the E2E's `init` cases set up SimpRightTemplate v0.4.1, the template that ships with this kit (`e2e/template.json`). It lists every part in `simpright.yml`, so `init` now flips `agents`, `portal` and `wiki` where they stand.

## 0.4.1 (2026-12-05)

The fixes from the first trial of `/simpright-setup` on a repository of its own, made from SimpRightTemplate v0.4.0.

To upgrade from 0.4.0: the three packages at 0.4.1 (one Dependabot pull request, group `simpright-kit`), `npm install`, then `npx simpright apply`. It rewrites the setup's files in `.claude/`, and with the CI part the actions' pins; `doctor` fails until it has run.

- **simpright:** `init` keeps a comment in `simpright.yml` at its column when it changes the value before it, so a column of comments stays aligned (`ci: false` to `ci: true` moved the comment one column left).
- **The `simpright` plugin** (the setup):
  - The README's runs table gives the times in UTC only: no local time or time zone in a file that's often public.
  - The interview asks about roles and users only with a login, in a call of their own once the login's answer is in. Without a login, the template's one role stays.
  - The ruleset is one question with four options, the recommended one first: changes only through pull requests that pass `verify`, which runs on pull requests only.
  - After the push, a Dependabot pull request that the template's own `dependabot.yml` opened before the setup is read again before the report says anything about it: Dependabot rebases it onto the setup, and `verify` checks it.
  - When the wiki's first page isn't there right after the user saved it, the setup offers to check again (GitHub can take a moment) and pushes only once it's there.
- **The kit's checks:** the E2E's `init` cases set up SimpRightTemplate v0.4.0, the template that ships with this kit (`e2e/template.json`).

## 0.4.0 (2026-11-27)

The setup: `simpright init` and the setup plugin (`/simpright-setup`, `/simpright-doctor`), `apply` and `doctor` for every part, and the kit's plugins as plain project files. A repository made from SimpRightTemplate gets `/simpright-setup` in its first Claude Code session, with nothing to install and no folder to trust. After upgrading a project:

1. if `apply` writes its workflows (it has `runs`), add `parts.ci: true` to `simpright.yml`. Until then `apply` and `doctor` stop with one line that says so (`parts.ci: false` would have `apply` remove the workflows it wrote);
2. run `npx simpright apply --dry-run`, read the diff, then `npx simpright apply`. It takes over the kit's entries in `package.json`, writes the plugins as plain files in `.claude/`, and removes the two `.claude/settings.json` entries 0.3.0 wrote. Run `npm install` when it says so;
3. with the agents part, the commands are `/simpright-qa-<skill>` now (the agents `simpright-qa-<agent>`): rename them wherever your docs name them. The plugin's one-time install can go, in each clone: `claude plugin uninstall simpright-qa@simpright-kit --scope local` (the scope you installed it at), then `claude plugin marketplace remove simpright-kit`.

- **simpright:**
  - **`simpright init`** sets up a fresh copy of SimpRightTemplate from an answers file (`--answers <file>`, or `--defaults`; `--dry-run` shows the changes): the layers, the app's URLs and test-id attribute, a login preset (`none`, or `bearer`: an API login that returns a bearer token), the roles and their users' `.env` variables, the examples, the folders outside the core, and `simpright.yml`'s `parts`, `ci`, `runs` and `portal`. The answers' schema ships as `simpright/init-answers.schema.json`; `/simpright-setup` writes the file from its interview.
    - It works only in a fresh copy: every file it would replace, move or remove must still be the template's at the version `simpright.yml` names (read from GitHub, workflows without their action pins). Otherwise it writes nothing and names the files.
    - `simpright.yml` is edited in place, its comments and layout kept. A dropped layer takes its keys and examples with it; the core stays whole.
    - Without the examples, the files that registered them become empty skeletons with a how-to comment. With the agents part the examples move to `docs/exemplars/` instead, as the agents' style exemplars (`doctor` notes the exemplars still there).
    - A moved folder takes along its YAML files' `$schema` headers and, for the scenarios, the specs' `// Scenarios:` comments. When the answers turn the CI part on, the template's own hand-written CI goes, so that `apply` writes the project's.
    - It prints each change and the next commands (`npm install`, `npx simpright apply`), and runs none of them.
  - **`parts.ci`:** the CI part is a part like the others. `apply` writes the workflows and `dependabot.yml` only with it (and needs no kit commit without it), and removes the CI files it wrote when it's off. A config with `runs`, or with CI files `apply` recorded, but no `parts.ci` stops with one line instead of losing its workflows.
  - **The parts' rules**, which `apply` and `doctor` share: runs need `parts.ci`, which needs `ci`; the portal and the wiki need `parts.ci`; the Test Cases and Bugs pages and the agents need `parts.scenarios`; the UI agents need `parts.inspector`, which needs `commands.inspectUi`; coverage needs an API layer.
  - **The plugins as plain files:** `apply` writes the setup plugin into every project and the QA plugin with `parts.agents`, as plain project skills and agents. `skills/<skill>/` becomes `.claude/skills/<plugin>-<skill>/`, `agents/<agent>.md` becomes `.claude/agents/<plugin>-<agent>.md`, and `shared/` becomes `.claude/<plugin>/`; in the texts, `<plugin>:<name>` becomes `<plugin>-<name>`.
    - They load in every Claude Code session (the desktop app, the terminal, VS Code, the cloud) with no install and no trust: a plugin a repository supplies loads only in a folder the user has trusted, and the desktop app never asks.
    - `apply` owns them as it owns the workflows: their hashes in `.simpright/state.json`, a hand edit stops it with the diff, `--force` overwrites, and turning `parts.agents` off removes the QA files. It removes the `.claude/settings.json` entries 0.3.0 wrote, and leaves ones it didn't write.
  - **`package.json`:** `apply` owns the kit's entries, one by one: its packages in `devDependencies` (exact, at the kit's version) and the scripts of the parts that are on (`doctor` and `apply` always; `validate:scenarios` and `check:step-titles` with the scenarios; `inspect:ui` with the inspector; `test-cases:build`, `bugs:build` and `portal:build` with the portal). An entry with the wanted value is adopted and a missing one added; another value is a conflict unless `apply` wrote it; a kit package from a local folder (`file:` or `link:`) is left alone. It never runs npm, and says when `npm install` has to follow.
  - `apply` adds a `.gitkeep` to a scenario layer's folder or the bugs folder that doesn't exist yet.
  - **`doctor`** checks the same: the parts' rules, the CI part only with `parts.ci`, the plain files among the generated ones, the 0.3.0 settings entries (a problem now), and the `package.json` entries (a pin the installed kit doesn't match says to run `npm install`). Its hint for a core file that differs from the template no longer assumes you maintain the template.
  - **Fixed:** with `ci.secrets: []`, `doctor` asked the callers of the test workflow to pass "the secrets none" (since 0.2.0). A caller without a `secrets:` block is right then; `secrets: inherit` still fails.
  - `simpright.yml`: `ids.areas` may be empty: a new project adds each area with its first scenario.
- **The `simpright` plugin** (`plugins/simpright`, new, in the kit's marketplace too): the setup, run in the main conversation, since it asks you things.
  - `/simpright-setup`, in a fresh copy of the template: an interview in seven rounds (the app, the parts, the login and roles, the folders and examples, CI and runs, the portal, GitHub), then `init` and `apply`, each after its dry run and your OK; `doctor`, the typecheck, the validator and a first test run; the project's README, CLAUDE.md and the wiki's first page; a commit; and the GitHub settings, one at a time. In a project already set up, it turns a part on or off, changes the runs or the portal, and points the agents' exemplars at your own files.
  - `/simpright-doctor`: `simpright doctor`'s problems explained with their fixes, and the GitHub settings the parts need (the secrets by name, Actions, Pages, the wiki, the rulesets) checked with `gh`; then the fixes you pick.
  - Secrets never go through the chat: you type them with `gh secret set` or on GitHub.
- **The `simpright-qa` plugin:** reaches a project as plain files (above), so its commands there are `/simpright-qa-<skill>`; as an installed plugin they keep the colon. `shared/how-to-ask.md` no longer lists the QA skills, so the setup plugin's copy is the same file.
- **The actions:** `publish-wiki` leaves the wiki alone when the folder has no page, and never copies a `.gitkeep`. `init` creates a new project's wiki folder empty, and mirroring it would have deleted the wiki's first page, the one made by hand.
- **@simpright/portal:** the dashboard's trend charts don't animate when the reader's system asks for reduced motion (`prefers-reduced-motion: reduce`).
- **@simpright/scenarios:** no change; released at 0.4.0 with the kit.
- **The kit's checks:**
  - the E2E workflow's `init` job: six cases on SimpRightTemplate at the tag in `e2e/template.json` (the defaults, API only, UI only, no examples with the agents, moved folders, the CI part with runs of its own), each with the packages packed from the commit. Each runs `init` and `apply` after their dry runs, `doctor --offline`, the typecheck, the validator, the examples it keeps on the live app, actionlint on the generated workflows, and a second `apply` that must change nothing. `e2e/init-case.sh` runs a case locally too;
  - the portal's screenshot tests ask for reduced motion, so they compare the charts as drawn. The UI trends screenshot used to catch Chart.js partway through its animation (`animations: 'disabled'` stops only CSS and Web Animations), so it depended on timing. A test checks that the charts animate by default and don't under reduced motion.

## 0.3.0 (2026-11-08)

The agents part: SimpRight's QA agents and skills as a Claude Code plugin, in the kit's own marketplace, and `simpright apply` to give a project the plugin. The agents' facts in `simpright.yml` move under `agents:`, which breaks the old layout. After upgrading a project:

1. move `api`, `ui` and `liveApi` under `agents:`, indented by two spaces;
2. with the agents, set `parts.agents: true`;
3. run `npx simpright apply`, which writes the plugin's entries in `.claude/settings.json`.

- **The `simpright-qa` plugin** (`plugins/simpright-qa`, marketplace `simpright-kit` in `.claude-plugin/marketplace.json`): SimpRight's 9 agents and 14 skills, moved from its `.claude/`. Compared with them:
  - the commands and agents carry the plugin's prefix (`/simpright-qa:implement-ui-scenarios`, `simpright-qa:ui-test-engineer`), and the texts name each other that way;
  - bundled files are found through `${CLAUDE_PLUGIN_ROOT}` and `${CLAUDE_SKILL_DIR}`, and `how-to-ask.md` moved to `shared/`;
  - no SimpRight or Toolshop facts: what the agents need to know about an app comes from `simpright.yml` (`agents`: the exemplars, the rules and `agents.liveApi`);
  - the agents start without CLAUDE.md, CLAUDE.local.md and memory (`omitClaudeMd`), and read the files in `project.conventions` themselves;
  - the scenario writers' "From steps" rules are a reference that the from-steps skills pass, so the writers are smaller in their other modes;
  - the agents read the app's source only at `paths.appSource`, and search the project with `git grep` or in the profile's folders, so git-ignored private files (a local `.claude/` folder) stay out of their searches;
  - the reviewer's UI checklist names the conventions' secret-typing rule (`fillSecret`), and the two from-steps skills have shorter descriptions, so the skill listing keeps them.
- **simpright:**
  - `simpright.yml`: `agents` holds the QA agents' facts, which were top-level keys: `agents.api` and `agents.ui` (each layer's exemplars, known-issue line and rules) and `agents.liveApi` (the live app's guardrails, required within `agents`). `liveApi` is no longer required at the top; `doctor` requires `agents` with `parts.agents`. A file on the old layout stops every command with one line per moved key, such as `simpright.yml: liveApi moved to agents.liveApi in kit 0.3.0`.
  - `simpright.yml`: `paths.appSource`, optional, the app under test's source checkout, relative to the repository root (such as `../app`). `doctor` doesn't require it to exist, since CI has no checkout.
  - `simpright apply`, with `parts.agents`, writes two entries in `.claude/settings.json`: the kit's marketplace from GitHub at the release's tag (`ref: v0.3.0`, with a sparse checkout of `.claude-plugin` and `plugins`), and `simpright-qa@simpright-kit`, enabled.
    - It owns only those entries: the rest of the file stays, and `.claude/settings.local.json` is never touched.
    - `state.json` records them as it records the workflows, so a hand edit stops `apply` with the diff.
    - Without `parts.agents`, it removes the entries it wrote.
    - Each kit release moves the ref, so run `apply` after every upgrade, as for the pins.
  - `simpright doctor` checks the exemplars under `agents`, and the plugin's entries: with `parts.agents`, the marketplace from GitHub at the installed kit's tag and the plugin enabled; without it, the plugin not enabled.
- **@simpright/scenarios:** `validate` reads a layer's known-issue line from `agents.<layer>.knownIssue`. A layer without agents facts gets the kit's default, `test.fail(true, 'Known issue {bug}: {text}');`, so a project without agents still gets the check.
- **The kit's checks:** `npm run validate:plugins` runs `claude plugin validate --strict` on the marketplace and each plugin (in the `ci` job, with the Claude Code CLI as a devDependency), and `test/plugin.test.ts` checks the plugins' names, paths, agent and skill fields, and the `simpright.yml` keys their texts name. `release.ts` sets the plugins' version with the packages'.

## 0.2.1 (2026-11-01)

- **The actions:** `publish-wiki` compares the pages by content (`rsync --checksum`, in its new `sync-pages.sh`). It could leave a changed page out of the wiki when the change kept the page's size and the checkout and the wiki's clone ran in the same second, as they often do: rsync's quick check took the page for unchanged. The e2e workflow checks that case.
- **simpright, @simpright/scenarios, @simpright/portal:** no change; released at 0.2.1 with the kit.

## 0.2.0 (2026-10-30)

The CI part: SimpRight's GitHub Actions as the kit's own, and `simpright apply` to write the workflows that use them. After upgrading a project that ran `apply`, run it again.

- **The actions** (`actions/`, used as `Zaytsman/SimpRightKit/actions/<name>@<commit>`): `setup`, `run-tests`, `publish-run`, `publish-pages`, `squash-pages` and `publish-wiki`, moved from SimpRight's `.github/actions/`. Compared with them:
  - each takes `working-directory`, for a project in a subfolder of its repository;
  - `setup`'s `browsers` takes the browser names to install (empty: none), with the project's own Playwright;
  - `run-tests` checks the step titles only when `check-step-titles` is `'true'`, with `simpright-scenarios`;
  - no action calls a project's npm script.
- **simpright:**
  - `simpright apply` writes the CI part's files from `simpright.yml`: the reusable test workflow, one caller per run, the pull request checks, the portal's and the wiki's publishing, the monthly squash, and `dependabot.yml`, with one pull request for the kit's packages and actions. `.simpright/state.json` keeps what it wrote: it stops before overwriting a changed file (`--force` overwrites), leaves pins out of the comparison, and `--dry-run` shows the diff.
  - `simpright doctor` checks the kit's action steps (inputs, Node), their pins (a full commit SHA with the version, all at the installed kit's release), and that the files `apply` generates are what it would write now.
  - `simpright.yml`: `runs[].workflow` (a caller's file name) and `paths.wiki` (the wiki's pages). Without a portal, `doctor` no longer checks the coverage and the runs kept of a run's caller.
  - The package ships the kit's actions' inputs and the pins its workflows use (`dist/kit-data.json`), and the published package records its release's commit (`dist/release.json`).
- **The e2e workflow** runs the actions on the sample project on every pull request and push to `main`, publishing to the kit's own `gh-pages` branch.
- **@simpright/scenarios, @simpright/portal:** no change; released at 0.2.0 with the kit.

## 0.1.0 (2026-10-28)

The first release: SimpRight's validator, step-title check and portal scripts, as packages.

- **simpright:** `simpright doctor` checks `simpright.yml` (its schema, the paths it names, the parts' needs), that the installed kit packages share one version, the test runs against their workflows, the local actions' inputs, the Node version, the secrets, the core boundary, and the core files against SimpRightTemplate (`--offline` leaves that out). It holds `simpright.yml`'s schema, and `simpright/config` and `simpright/workflows` for the other packages.
- **@simpright/scenarios:** the scenario and bug schemas; `simpright-scenarios validate` (scenarios, bugs, their links to the specs, the next free IDs); `simpright-scenarios check-step-titles`.
- **@simpright/portal:** the dashboard and the Test Cases and Bugs pages; `simpright-portal publish-run`, `build-pages`, `build-test-cases`, `build-bugs`, `build-config`, and `preview` (a local server for a site, or `--sample` for the sample site the package ships). Compared with SimpRight's scripts:
  - the run's report, results and coverage folders are options, the site gets a `site.json` with its layout version, and `SOURCE_DATE_EPOCH` sets the build time;
  - a project with one layer, or without coverage, gets a status row without an empty slot and an intro that names only what it has;
  - the Wiki link shows only with `parts.wiki`, and links to the project's files work from a subfolder of the repository (`projectPath`).
