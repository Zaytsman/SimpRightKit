# Changing a part

Every change in a project already set up goes through `simpright.yml` and `npx simpright apply`. Edit the file line by line (its comments are documentation), show the diff, then `apply --dry-run`, the user's OK, `apply`, `npm install` when it says the kit's packages changed, and `npx simpright doctor`. `apply` refuses a config that breaks the parts' rules, one line per rule: fix the config and run it again.

The rules: the agents need the scenarios, and with the UI layer the page inspector, which needs `commands.inspectUi`; the runs, the portal and the wiki need the CI part, which needs `ci` (with `node` and `secrets`); the Test Cases and Bugs pages need the scenarios; coverage needs the API layer; the wiki needs `paths.wiki`.

For the values (runs, the portal's text, folders, the login), ask as the interview does: `interview.md` in this folder has its questions, texts and defaults.

## Your own app

For a project set up with "example", which still tests the template's demo shop: the template's example specs are in `tests/`, and `src/envs/TEST.json` has the template's URLs. `init` runs here a second time, because the files it replaces are still the template's. No new folder is needed.
1. **Git:** the changes must be apart from the user's other work, so with uncommitted files suggest committing them first.
2. **The interview:** step 1 without the "example" line, and step 4. The rest was answered in the first setup: the parts, the QA agents, GitHub and the runs stay as `simpright.yml` has them.
3. **The answers:** `app`, `login`, `roles` and `examples: remove`. With the CI part and users, also `config.ci`, the whole block as `simpright.yml` has it with the users' variables in `secrets`. With one layer only, `layers`, and with the CI part `config.runs`, the whole list without the other layer's runs (a run of `all` becomes one of the layer that stays). No other key.
4. Then the skill's sections 3 to 7 as in a first setup, with these differences: the summary shows only what changes, `apply` may update the workflows it wrote before, and `README.md` and `CLAUDE.md` change only where they name the app (`project-docs.md`, "Later changes"). On GitHub, what's left is the push and the new secrets.

**When `init` answers "It isn't a fresh copy of the template"**, the user has changed files it would replace, such as the examples or the fixtures. Show the files, and never restore them without a clear yes: they may hold the user's own tests. Otherwise make the same changes by hand with the user, each one shown first: the URLs in `src/envs/TEST.json`, the test-id attribute and the login in `src/config/project.ts` ("A login" below), the example files that go, and `agents.liveApi.transient`, which describes the demo shop.

## Turning a part on

| Part | In `simpright.yml` | Also |
|---|---|---|
| Scenarios | `parts.scenarios: true`; `paths.scenarios` and `paths.bugs` | `apply` adds the validator's scripts and the folders' `.gitkeep` |
| Page inspector | `parts.inspector: true`; `commands.inspectUi: npm run inspect:ui -- {path}` | UI layer only; `apply` adds the `inspect:ui` script |
| QA agents | `parts.agents: true`, and the `agents` block: per layer its exemplars, known-issue line and rules, and `liveApi` | When the block is missing (init removes it with the examples when the agents are off), copy it from the template's `simpright.yml` at the `template` tag (`https://raw.githubusercontent.com/Zaytsman/SimpRightTemplate/<tag>/simpright.yml`) and point each exemplar at the project's own file of that kind. For a kind the project doesn't have yet, fetch the template's file from the same place into `docs/exemplars/<its path>`, as init does, and point there. Optional folders for the agents: `paths.contracts`, `paths.userStories`, `paths.analysis`. Then tell the user the commands (`/analyze-requirements`, `/review-tests` and the others, loaded in a new session) |
| CI | `parts.ci: true`; `ci` with `branches`, `node` and `secrets`; `runs` | A project that still has the template's own CI files (`pr-checks.yml`, `tests.yml`, `.github/dependabot.yml`): `apply` stops on the ones it would write itself, and `tests.yml` would run the tests twice, so delete those three first, after an OK. Then the GitHub settings (`github.md`) |
| Portal | `parts.portal: { testCases: true, bugs: true }` (each page needs the scenarios; `{}` for the dashboard alone; `submitScenario: false` leaves out the Submit Scenario page, its issue form and its workflow); `portal` with its `title` | GitHub Pages, and pull requests from Actions for the Submit Scenario page (`github.md`) |
| Wiki | `parts.wiki: true`; `paths.wiki` (e.g. `docs/wiki`, with a `Home.md`) | The wiki's first page (`github.md`) |
| Coverage | `parts.coverage: { package: <name>, registry: <https URL> }` | A coverage package of the user's own; without it, nothing |

## Turning a part off

Set it to `false`. `apply` then removes what it wrote for it (the workflows, the agents' files in `.claude/`, the scripts), and stops on any of those the user changed since, showing the diff. Folders and the user's own files stay. Rules still hold: turning the CI part off needs `runs`, `parts.portal` and `parts.wiki` gone first.

## The runs

Each entry of `runs`: `id`, `label`, `project`, and optionally `note`, `schedule`, `grep`, `paths`, `areaPicker`, `keep`, `trend`, `publishCoverage`, `workflow` (the interview's step 3 has the defaults and how to write a schedule).
- A run's `workflow` (its caller's file name, `<id>.yml` by default) never changes once the workflow has run: GitHub numbers a workflow's runs per file, and the portal keeps a family's highest numbers.
- Removing a run removes its workflow; its reports stay on Pages.
- A new folder under the tests changes the area pickers' options: run `apply` after adding one.

## The portal

`portal`: `title`, and optionally `titleAccent`, `tagline`, `description`, `healthThreshold` (the interview's defaults). The next publish shows the change.

## A login

For a project whose tests run logged out so far (`src/config/project.ts` has the `none` preset's members, which throw a message saying what's missing). init runs only once, so this is written by hand; show each change and get an OK before writing it.
1. Ask the interview's step 4: the users, where they come from, how to learn the login.
2. **The roles:** `src/config/roles.ts` (a seam: the first one is the default) and `roles` in `simpright.yml`, with `guest` kept.
3. **The users:** `testUsers` in each `src/envs/<ENV>.json` (`"<role>": { "username": "${<ROLE>_USERNAME}", "password": "${<ROLE>_PASSWORD}" }`) and the names, without values, in `.env.example`. With the CI part, the names go in `ci.secrets` too; then `apply`, and the secrets' values as `github.md` says.
4. **The login itself:** `login` in `src/config/project.ts` and, for UI tests that start logged in, `browserState`, as `login.md` says. For a token as a top-level field of a JSON body, write what init's `bearer` preset writes: `login` through an `AuthClient` in `src/api/clients/AuthClient.ts`.
5. `npm run typecheck`, then the login check of `login.md`. The tests written logged out keep `authMode: 'none'`; a test without it now runs as the default role, so run the suite once.

## A layer

To add the UI layer to an API-only project, or the API layer to a UI-only one: `ids.layers.<layer>` (its ID prefix and digits), `paths.uiTests` or `paths.apiTests`, the layer's half of the `agents` block with the agents part, and for the UI `parts.inspector` and `commands.inspectUi`. Copy them from the template's `simpright.yml` at the `template` tag and adjust; `ids.fileNames` comes back with the API layer. The core already has both layers' files; the app's code (pages, or clients and services, with their fixtures) is the project's to write, e.g. with the agents.

## Exemplars

`docs/exemplars/` holds the template's examples when the setup removed them with the agents part on, and `agents.<layer>.exemplars` point there, so the agents copy their style. Once the project has its own file of a kind (a client, a service, a DTO, a page, a component, a precondition fixture, a spec), offer to point that exemplar at it: per layer one multi-select question, one option per pair ("spec → tests/ui/cart/add-to-cart.spec.ts"), picking the file that shows the style best. When no exemplar points into `docs/exemplars/` any more, offer to delete the folder. `simpright doctor` notes the exemplars still there.
