# Build your framework

From an empty repository to UI and API tests of your own app that run on a schedule and publish a portal, in TypeScript and Playwright. [SimpRightTemplate](https://github.com/Zaytsman/SimpRightTemplate) gives you the framework's core as source you own; the SimpRight Kit's parts plug in through one config file, `simpright.yml`. This guide is the path; each step links the pages with the details.

The setup itself takes about a quarter of an hour with Claude Code. Connecting your app's login and writing the first tests is the real work, and the QA agents can do much of it with you.

## 1. What you get

| Part | What it gives you | Turned on by |
|---|---|---|
| The core ([the template](https://github.com/Zaytsman/SimpRightTemplate)) | Config and environments, an API client and page object base, fixtures with roles, logins and cleanup, masking of secrets, the page inspector, the conventions and [the framework docs](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/README.md) | always: it's the template |
| Scenarios and bugs ([`@simpright/scenarios`](../packages/scenarios)) | Tests written first as YAML scenarios, bugs as files, and a validator that keeps them in step with the specs | `parts.scenarios` (on in the template) |
| The page inspector (core) | A live page's test ids and accessibility tree, for writing page objects | `parts.inspector` (on in the template) |
| QA agents ([`simpright-qa`](../plugins/simpright-qa)) | Claude Code commands that write contracts, scenarios and specs, review and heal tests, and record bugs | `parts.agents` |
| CI ([the actions](../actions)) | Generated GitHub Actions workflows: pull request checks, scheduled and manual test runs, Dependabot | `parts.ci` |
| The portal ([`@simpright/portal`](../packages/portal)) | A dashboard on GitHub Pages with every run's report, history and trends, and Test Cases and Bugs pages | `parts.portal` |
| A wiki ([the wiki part](wiki.md)) | A folder of pages published to the repository's wiki | `parts.wiki` |
| API coverage ([the coverage part](coverage.md)) | Calls compared with the API contracts, per endpoint (a private package) | `parts.coverage` |

Three commands keep it together: `simpright init` turns a fresh copy of the template into your project, `simpright apply` writes what the parts in `simpright.yml` need, and `simpright doctor` checks that everything fits ([`simpright`](../packages/simpright)). `/simpright-setup` and `/simpright-doctor` are the same in Claude Code, with questions and explanations ([the setup](../plugins/simpright)).

## 2. Your repository

**With Claude:** open an empty folder in the Claude app and paste the sentence from [Start with Claude Code](start-with-claude.md). Claude does this section with you, installs what's missing at your OK, and goes on to the setup (section 3), which can also create the GitHub repository.

**By hand:** you need Node.js 22.18 or later, git, and [Claude Code](https://claude.com/claude-code) (the desktop app, or `claude` in a terminal). The GitHub CLI, `gh`, logged in, lets the setup make the GitHub settings for you.

1. On [SimpRightTemplate](https://github.com/Zaytsman/SimpRightTemplate), **Use this template** → **Create a new repository**. Public or private: a private repository needs a paid plan for Pages and a wiki, and a Pages site is public on most plans, so the portal's reports are public either way (the framework masks your test users' credentials in them). Without Pages, [`npm run portal:open`](private-portal.md) shows the portal on your machine.
2. Clone it, then:

   ```bash
   npm ci
   npm run install:browsers
   npm test
   ```

   The template's examples test the [Toolshop demo app](https://practicesoftwaretesting.com) logged out, so they pass with no secrets: proof that the machine is ready.

## 3. The setup

Open the folder in Claude Code and type `/simpright-setup`. It asks a few short questions, the recommended answer first:

1. **Your app:** the URLs of its test environment. The app's URL gives UI tests, the API's URL gives API tests, both give both. Answer `example` instead to see the framework work with the demo shop its sample tests use. Optionally: other environments, what tests should be careful with, and where the app's source code is, for the QA agents.
2. **Where the tests run:** on GitHub (scheduled runs, checked pull requests, the portal, a wiki) or locally, and whether you want the QA agents.
3. **GitHub,** for tests that run there: your repository or a new one the setup creates, public or private, when the tests run on their own, and the portal's title.
4. **The login:** a username and password, another way, or none for now; which users, where they come from, and where the setup can read how your login works (the app's source, its API docs, or you).

Everything else has a default: the folders, the branch, the test runs and their times, the portal's pages, the health threshold, Node.js. The summary shows each one, and you can change any of them there.

It writes nothing before your OK to that summary. Then it runs `simpright init` and `simpright apply`, each after a dry run; `doctor`, the typecheck, the validator and a first test run; and writes your README, CLAUDE.md and the wiki's first page. It asks again before the commit, and once more, with one list, before anything changes on GitHub: the new repository, if you asked for one, the push and the settings.

**By hand** it's the same commands. An answers file says what `init` changes ([its format](../packages/simpright#what-init-does)):

```bash
npx simpright init --answers answers.yml --dry-run   # the changes; without --dry-run, written
npm install
npx simpright apply --dry-run                        # what the parts need; without --dry-run, written
npm install                                          # when apply says the kit's packages changed
npx simpright doctor
```

Started with `example`? Run `/simpright-setup` again in the same folder and choose "Test my own app": your app replaces the demo shop.

Run it again later, too, to turn a part on or off, add a login, change the runs or the portal, or point the agents' exemplars at your own files.

## 4. Your app

- **URLs and environments:** `src/envs/TEST.json`, and another file per environment (`src/envs/STAGING.json`), picked with `TEST_ENV` ([configuration](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/02-configuration.md)).
- **Test ids:** the attribute your app marks elements with for tests (`data-test`, `data-testid`, ...), in `src/config/project.ts`. `npm run inspect:ui -- <path>` shows which elements carry it, and says when the page uses another common one ([the page inspector](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/11-page-inspector.md)).
- **The login** is `src/config/project.ts` ([the project file](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/02-configuration.md#the-project-file)):
  - `init` writes two presets: `none`, and `bearer`, an API login endpoint that returns a token (its path, body fields, token field, lifetime, and the `localStorage` key a logged-in page keeps it under);
  - the setup writes the other cases with you: a token in a cookie, a login page only (`uiLogin`, with `"uiAuthMode": "storageState"` in the env file), users created for each run (`beforeRun`);
  - single sign-on, multi-factor login or a captcha can't be scripted: ask the app's team for a test login (a token endpoint for tests, a test user without the second factor).
- **Roles and users:** the roles in `src/config/roles.ts` and in `simpright.yml` (`roles`); each role's user in the env file, with `${VAR}` placeholders whose values live in `.env` on your machine (never committed) and in repository secrets on CI, named in `ci.secrets`. Set them with `gh secret set <NAME>` or on GitHub, never in a chat.
- **What tests should know about the app:** what does lasting harm (failed logins that lock a shared account, data that can't be deleted) and how it misbehaves for a while (a data reset, a rate limit, a cache, a slow area). Write it in your `CLAUDE.md` and, with the agents, one sentence each in `agents.liveApi`: the harm in `dangerous`, which the agents never do, the rest in `transient`, so they tell those failures from bugs. The setup sorts what you tell it that way.

## 5. Your first tests

A test starts as a scenario: a YAML file of steps in plain words, then a spec that follows it step by step, which the validator checks ([scenarios and bugs](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/09-scenarios-and-bugs.md)). The template's examples show both layers; remove them once you have your own (`init`'s `examples: remove`; with the agents they move to `docs/exemplars/` and stay as the style the agents copy, until `/simpright-setup` points the agents at your files).

**By hand**, the framework docs walk through each kind of code: [fixtures](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/03-fixtures.md), [the API layer](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/04-api-layer.md) and [API specs](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/05-api-specs.md), [the UI layer](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/06-ui-layer.md) and [UI specs](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/07-ui-specs.md), [test data](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/08-test-data.md). The rules a new test must follow are the template's `docs/framework/conventions.md`, which your `CLAUDE.md` imports.

**With the agents** (`parts.agents`), each command does one step and stops for your OK before it writes anything ([all the commands](../plugins/simpright-qa#the-commands)):

```text
a user story or a bug   →  /simpright-qa-analyze-requirements      →  API and UI scenarios
the API's source or spec →  /simpright-qa-write-api-contracts      →  /simpright-qa-write-api-scenarios-from-contract
test cases you have      →  /simpright-qa-write-api-scenarios-from-steps, /simpright-qa-write-ui-scenarios-from-steps
scenarios                →  /simpright-qa-implement-api-scenarios, /simpright-qa-implement-ui-scenarios   →  specs
then                     →  /simpright-qa-review-tests;  a red run: /simpright-qa-heal-tests;  an app bug: /simpright-qa-report-bug
```

A failing test that hits a real bug gets a bug file and a known-issue line, so it stays green while the bug is there and fails when it's fixed. Tag your critical happy paths `@smoke`: `npm run test:smoke` runs them in a few minutes.

## 6. CI, the portal and the wiki

With the CI part, `apply` writes the workflows from `simpright.yml` ([the CI part](../actions)): `verify` on pull requests (the typecheck, the validator, `doctor`, the portal's pages), one workflow per test run, the portal's publishing, Dependabot. The default runs:

| Run | Layer | When |
|---|---|---|
| API regression, UI regression | `api`, `ui` | weekday nights, 02:15 and 04:15 in your time zone (written in UTC), feeding the portal's trends |
| Smoke | both | by hand: the `@smoke` tests |
| Custom UI, Custom API | `ui`, `api` | by hand, with an area picked at the start |

Your own runs are `runs` entries: a schedule in UTC, a grep, folders, an area picker, the reports to keep. A run's workflow file name is fixed once it has run, because GitHub numbers runs per file. A run that finds no test, as in a new project, passes with a warning once the secrets it reads are set, and the portal shows it as "No tests".

**The GitHub settings,** in this order ([the setup's list](../plugins/simpright/shared/github.md), each with its check, click path and `gh` command): Actions allowed to run the kit's actions; the wiki's first page; the push (and the work branch, if you have one); the secrets; a first test run, which creates `gh-pages`; Pages from `gh-pages`; pull requests from Actions, for submitted scenarios; and last a ruleset, so changes reach the default branch only through pull requests that pass `verify`.

**The portal** then shows each run's report and history, the trends and the health of each layer, the known issues, when the next runs start, and the Test Cases and Bugs pages ([the portal](../packages/portal); [a demo](https://zaytsman.github.io/SimpRightKit/)). On its Submit Scenario page anyone can propose a scenario, which arrives as a pull request ([how](../packages/portal#submit-scenario)). **The wiki** publishes your `docs/wiki/` folder on each push that changes it ([the wiki part](wiki.md)).

## 7. Working with the agents

- They read `simpright.yml` and the files in `project.conventions` (your `CLAUDE.md` and the framework's conventions), not your chat history or memory: a rule they must follow goes in one of those files ([how the agents work](../plugins/simpright-qa#how-the-agents-work)).
- Writes on the live app follow `agents.liveApi.writes`: `never`, `ask` (each write needs your OK) or `allowed`. An action that does lasting harm, such as failed logins that lock a shared account, goes in `agents.liveApi.dangerous`.
- They're plain files in `.claude/` that `apply` writes, so every clone has them in its next Claude Code session, with nothing to install. Never edit them: the next kit version rewrites them.

## 8. Keeping current

- **The kit:** Dependabot's `simpright-kit` pull request moves the packages and the actions' pins together; run `npm run apply` on its branch, then merge once `verify` passes.
- **The core:** `npx simpright upgrade` moves the core files to a newer template version, and names your own files that the template changed too. Never edit a core file: a change the core needs goes into the template.
- **Anything off?** `npm run doctor`, or `/simpright-doctor` for the explanation and the GitHub settings.

What a release may change, and the steps: [versions and upgrades](versions.md).

## 9. When something fails

- **`doctor` fails:** `/simpright-doctor` explains each problem and offers the fix. After a change to `simpright.yml`, a new test folder or a kit upgrade, `npm run apply` is the usual one.
- **A red run:** check the app first: a live app resets its data, limits its rate and has slow hours, and GitHub can start a scheduled run late. Then `/simpright-qa-heal-tests <run>` diagnoses the failures and fixes the tests' faults with your OK; an app bug becomes a bug file.
- **A test passes locally and fails on CI:** a site behind a bot check may challenge GitHub's runners on direct page loads; reach the page by clicking through the app instead ([UI specs](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/07-ui-specs.md#things-that-bite)).
- **Flaky tests:** a test that shares data with others or other runs ([test data](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/08-test-data.md#shared-data-safety)), or an action that doesn't wait for the app's signal ([the UI layer](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/06-ui-layer.md#waiting-for-the-app)).

[SimpRight](https://github.com/Zaytsman/SimpRight) is a full project built this way: about 770 scenarios, 730 automated tests and its [Automation Portal](https://zaytsman.github.io/SimpRight/).
