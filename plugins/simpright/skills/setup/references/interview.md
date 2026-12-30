# The interview

Four steps: the app, where the tests run, GitHub (only for tests that run there), the login. Ask only what the user knows and only what an earlier answer leaves open; the rest gets a default, and the summary shows every one. The recommended options give a project that works.

Two kinds of asking: AskUserQuestion for the questions with options below, and a plain chat message for text (URLs, names), which that tool has no field for. Use the questions' and options' texts word for word, in the user's language, and add nothing to them: no explanation of yours, nothing about this app, even when it's true and useful. That goes in the next message or in the summary. Where a text here is in brackets like `<this>`, fill it in.

**Read first,** so the defaults are this project's: `simpright.yml` (`paths`, `roles`, `parts`, `ci`), `src/envs/TEST.json` (the URLs), the scripts in `package.json`, `git remote get-url origin`, and with a remote and `gh` logged in `gh repo view --json nameWithOwner,visibility,isInOrganization,hasWikiEnabled,defaultBranchRef`. An origin that is SimpRightTemplate itself counts as no remote.

**The answers file** (`node_modules/simpright/init-answers.schema.json`): each answer fills one key; a key left out keeps the template's choice. Its `config` block holds `simpright.yml`'s own `parts`, `ci`, `runs` and `portal`, each a whole value in that file's schema (`node_modules/simpright/simpright.schema.json`): `ci` always with `node` and `secrets`, `portal` always with a `title`. `parts` is merged key by key, so list only the parts that change.

## Step 1: the app

**A message,** nothing else with it:

> **What do you want to test?** Send the URLs of your app's **test environment**, not production, because tests can create and change data. Leave out the one you don't need:
> - **App URL**, for UI tests: `https://...`
> - **API URL**, for API tests: `https://...`
>
> Just want to see how the framework works? Answer **example**, and I'll set it up with the demo shop its sample tests use.

- **URLs** → `app.baseUrl`, `app.apiBaseUrl`. The ones given settle the layers: both, UI only (`layers: [ui]`) or API only (`layers: [api]`). Go on to the next question without a word about it: the summary shows the layer and offers the other one. A user who wants API tests but doesn't know the API's URL finds it in the browser's developer tools: the requests the app sends (the Network tab, Fetch/XHR).
- **An own app** gets `examples: remove`: the examples would fail on it. With the QA agents they move to `docs/exemplars/`, whose style the agents copy until the project has its own files. A URL typed by the user is always an own app, the examples' site included. For that site, though, say in the summary, above its tables, that it's the demo shop the examples test, that they go because it was typed as an own app, and that the reply **example** keeps them.
- **"example"** keeps the template's URLs, examples and test-id attribute, logged out, with both layers: skip the next question and step 4.
- **The test-id attribute** isn't asked. With the UI layer, an own app gets the one its source code uses, when the user gives the source below, or else the one its start page uses, which the skill's section 3 looks up before the summary. → `app.testIdAttribute`; leave the key out for `data-test`, the template's own, and for the examples' site, which uses it.

**Then one question, multi-select,** for an own app: "Anything to add about your app?"
- "Nothing to add (Recommended)": you can add any of these later.
- "Other environments": such as staging, next to the test environment.
- "Things tests should be careful with": what does lasting harm, and how the app misbehaves for a while.
- "The app's source code is available": a folder on this computer that the QA agents can read.

**A message** for what was ticked, only for that:
- **Other environments:** a name and its URLs each (e.g. STAGING). → `src/envs/<NAME>.json` after init, picked with `TEST_ENV=<NAME>`; not in the answers.
- **Things to be careful with:** ask with examples: failed logins that lock an account, data that can't be deleted, a data reset, rate limits, a slow or unstable area. → the app section of `CLAUDE.md`, and with the agents part one sentence each in `agents.liveApi` (after init, which empties `transient` when the URLs change): lasting harm in `dangerous`, which the agents never do (the API engineer never runs it, the scenario writer flags it, the healer never calls it), the rest in `transient`, so the agents tell those failures from bugs. A note with both, such as a lockout from failed logins, goes in `dangerous`.
- **The source code:** its folder, relative to the repository's root (e.g. `../shop`). The QA agents read it, read-only: the contract writer's default source, and a second source for the UI agents, the reviewer, the healer and the bug reporter. → `app.source`, which init writes as `paths.appSource`. With the UI layer, look its test-id attribute up there (data-testid, data-test, data-qa, data-cy or the app's own).

## Step 2: where the tests run

Two questions in one call:
1. "Where should your tests run?"
   - "On GitHub (Recommended)": tests run on a schedule, pull requests are checked, and a portal shows the results. You can still run tests on your computer.
   - "Locally": no GitHub needed. You can add it later with `/simpright:setup`.
2. "Add the QA agents for Claude Code?"
   - "Yes (Recommended)": they help you write scenarios and tests, review them, fix failing ones and record bugs.
   - "No": you can add them later with `/simpright:setup`.

Both places come with the scenarios and bugs, and with the UI layer the page inspector: they're on in the template, so they need no key.
- **On GitHub** → `config.parts: { ci: true, portal: { testCases: true, bugs: true }, wiki: true }`: the generated workflows (the PR checks, the runs, Dependabot), which replace the template's own CI files; the portal with its Test Cases, Submit Scenario and Bugs pages; the wiki, except in a private repository without a paid plan (step 3).
- **Locally** → none of them. Skip step 3.
- **The agents** → `config.parts.agents: true`.

The API coverage reporter (`parts.coverage`) needs a package of the user's own: only when they name one, as `coverage: { package: <name>, registry: <https URL, when not npmjs.org> }`.

The parts' rules, which init and apply enforce: the agents need the scenarios, and with the UI layer the inspector; the portal and the wiki need CI; the Test Cases and Bugs pages need the scenarios; coverage needs the API layer; the wiki needs its folder.

## Step 3: GitHub

Only with "On GitHub".

**First call:**
1. "Do you have a GitHub repository for this project?" (only without a remote)
   - "No, create one for me (Recommended)": I'll ask for its name.
   - "Yes": I'll ask for its link.
   - "Not yet": I'll set everything up on this computer and list the GitHub steps for later.
2. "When should the tests run on their own?"
   - "Every weekday night (Recommended)": <API tests at 02:15 and UI tests at 04:15>, your time. For other days or times, use "Other". (With one layer, only its time.)
   - "Every night": the same, weekends included.
   - "Only when I start them": no schedule; you start each run on GitHub.

**Second call:** "Will your GitHub repository be public or private?" For a repository that exists, read it instead (`gh repo view <link> --json visibility,isInOrganization,isEmpty`; ask for a "Yes" repository's link first, with the message below); a private one that belongs to an organization still leaves the choice between the last two.
- "Public": anyone can see the code and the test results. The portal is a public web page.
- "Private": only people with access see the code and the results.
- "Private, with GitHub Enterprise Cloud": the portal is a web page that only people with access can open.

What each means: "Public" has GitHub Pages and the wiki. "Private" has neither (`wiki: false`): Pages for a private repository needs a paid plan and is a public site on Pro and Team, so the portal opens with `npm run portal:open`. Say that in the summary, not in the option, with one line that a wiki can come later on a paid plan. "Private, with GitHub Enterprise Cloud" has the wiki, and Pages published privately, for an organization's repository. When the user wants Pages on Pro or Team anyway, do it only after saying that anyone on the internet can open the reports.

**A message,** with what applies, numbered, each with its default:
1. **The repository's name** ("No, create one for me"): the folder's name in kebab-case unless the user says otherwise. It's created in the account `gh` is logged in to; `<organization>/<name>` puts it in an organization. **Or its link** ("Yes"). Neither for "Not yet".
2. **The portal's title,** shown at the top of every page: the repository's name as words (`my-shop-tests` gives "My Shop Tests"), the folder's name without one. → `config.portal.title`.

Nothing is created now: the repository comes after the local setup (section 7 of the skill). An existing repository that isn't empty can't take the first push as it is: say so, and ask for another one or a new one.

**The runs** (`config.runs`), the rows for the layers chosen:

| id | label | project | when | other |
|---|---|---|---|---|
| `api-regression` | API regression | `api` | 02:15 at night, in the user's time zone | `trend: api`, `note: Latest nightly run` |
| `ui-regression` | UI regression | `ui` | 04:15 at night, in the user's time zone | `trend: ui`, `note: Latest nightly run` |
| `smoke` | Smoke | `all` (one layer: that one) | by hand | `grep: '@smoke'`, `note: UI + API` (one layer: its name) |
| `custom-ui` | Custom UI | `ui` | by hand, with an area picker | `areaPicker: true`, `note: Latest custom run` |
| `custom-api` | Custom API | `api` | by hand, with an area picker | `areaPicker: true`, `note: Latest custom run` |

- `schedule` is a cron in UTC. Convert the night from the user's time zone (`node -e "const d = new Date(); console.log(Intl.DateTimeFormat().resolvedOptions().timeZone, -d.getTimezoneOffset() / 60)"` prints the zone and its hours ahead of UTC), and shift the days when the date changes: weekdays at 02:15 in Tokyo (UTC+9) are `15 17 * * 0-4`. Every night is `* * *` for the days. Keep the minute off the hour: GitHub's scheduler is busiest then, and scheduled runs can start late anyway. The local time moves by an hour with daylight saving time: say so once, in the summary.
- "Only when I start them": the same runs without `schedule`, and `note: Latest run` on the regressions.
- Runs of the user's own (asked for in the summary, or later): `id`, the name in kebab-case; `label`, the name; `project`: `ui`, `api` or `all`; `grep` for a tag, `paths` for folders (space-separated), `areaPicker: true` for a run started by hand with an area input.
- `trend: <layer>` on one run per layer: it feeds the portal's health card and trends. `publishCoverage: true` on one API run, only with the coverage part.
- `workflow` is the caller's file name, `<id>.yml` by default. It must not change once the workflow has run: GitHub numbers a workflow's runs per file, and the portal keeps a family's highest numbers.

## Step 4: the login

**First call:** "Do your tests need to log in?"
- "Yes, with a username and password": an email works as a username too.
- "Yes, another way": single sign-on, one-time codes or a captcha.
- "Not now": tests run logged out. You can add a login later with `/simpright:setup`.

"Not now" → no `login`, and the template's one role, `default`, without a user. "Yes, another way" → `login: { preset: none }`; tests can't get through these, so say what the way out is (`login.md`, case 5), and write the login after init.

**Second call,** for a username and password:
1. "Which users should tests log in as?"
   - "One user (Recommended)": every logged-in test uses the same user. → the role `default`.
   - "Several users (regular, admin etc)": I'll ask for their names. → ask for their names in a message, the main one first (e.g. `regular, admin`): one role each, in kebab-case, the first being the one tests use unless they say otherwise. `guest`, a logged-out visitor, is always there and never in the list.
2. "Where do these users come from?" (with the API layer; without it, test accounts, and say so)
   - "I have test accounts (Recommended)": you'll put their passwords in a file on your computer, never in this chat.
   - "Create new ones for each run": the tests register them through your app's API (the project's `beforeRun`, written after init, `login.md`).
3. "How can I learn how your login works?" (with the API layer)
   - "From the source code": first and recommended when the user gave it in step 1, left out otherwise.
   - "From the API docs": a link to your Swagger or OpenAPI page, or its file.
   - "I'll describe it": I'll ask for the details one by one.

Without the API layer the login goes through the login page: ask for its address in a message (e.g. `/login`), and write `uiLogin` after init (`login.md`, case 3).

**What to learn,** from the source, the docs or the user:
1. The login endpoint, relative to the API's URL (e.g. `/auth/login`). → `login.path`.
2. The request body's field for the username and for the password (e.g. `email`, `password`). → `login.body: { <field>: username, <field>: password }`.
3. The response body's token field (e.g. `access_token`). → `login.tokenField`.
4. How long a token lives: the response field with the seconds (e.g. `expires_in`), or a number of seconds. → `login.expiresInField` or `login.expiresInSeconds`.
5. With the UI layer, where a logged-in page keeps the token: its `localStorage` key. → `login.localStorageKey`. Without it, UI tests start logged out until `browserState` is written (`login.md`).

Show what you found, each value with where it comes from, and ask: "Use these (Recommended)", "Something's wrong". A user who describes it can log in once with the browser's developer tools open and read the login request and the page's storage there. Say before they start: type only the names of the fields here, never a password, a token or a copied request, which holds both.

- A token as a top-level field of a JSON body, with a lifetime in seconds → `login.preset: bearer` with the values above.
- Any other login (a token in another shape, a session cookie, a login page only) → `login: { preset: none }`, and the login after init (`login.md`). The user doesn't choose between these: it follows from what you found.

**The users' variables** aren't asked: `<ROLE>_USERNAME` and `<ROLE>_PASSWORD` in upper case, `-` as `_`. → `roles: { <role>: { username: <NAME>, password: <NAME> } }`; `{}` for a role whose user is created per run, and for every role without a login. With CI, the same names go in `config.ci.secrets`: the names only, never values.

## The defaults nobody is asked about

The summary shows them, and "Change something" there takes any of them:

| Default | Key | Also possible |
|---|---|---|
| The folders: the template's, plus `docs/user-stories`, `docs/analysis` and, with the API layer, `docs/api/contracts` with the agents; `docs/wiki` with the wiki | `folders`, with a key only where a folder changes or is new: `userStories`, `analysis`, `contracts`, `wiki` | Other paths, for these and for `scenarios` and `bugs`, relative to the repository's root (e.g. `qa/scenarios`): init moves a folder that exists and creates a new one. `src/` and `tests/` stay, since the core's files name them |
| One branch: the repository's default branch, else `main` | `config.ci.branches: { default: main }` | A work branch too, `work: develop`: work happens there, and a pull request releases it into the default branch |
| The five runs above, 10 reports kept for each | `config.runs` | Runs of the user's own; `keep` on a run |
| Node.js 24 on CI | `config.ci.node` | 22 |
| A layer is healthy up to 1% failures in its latest regression | `config.portal.healthThreshold: { <layer>: 1 }`, for each layer whose run has a `trend` | Any rate; 0 means healthy only without failures |
| Every page of the portal | `config.parts.portal` | Without a page; `submitScenario: false` leaves out Submit Scenario |
| The title alone | `config.portal.title` | `titleAccent` (the end of the title in the accent colour), `tagline`, `description` |
| The examples as step 1 has them | `examples` | Keep or remove them |
| The test-id attribute as step 1 has it | `app.testIdAttribute` | The app's own |

## The answers file

An example: API and UI, an own app with a bearer login and two roles, the agents, and GitHub with everything, for a user in Tokyo.

```yaml
app:
  baseUrl: https://test.shop.example.com
  apiBaseUrl: https://api.test.shop.example.com
  testIdAttribute: data-testid
  source: ../shop
login:
  preset: bearer
  path: /auth/login
  body: { email: username, password: password }
  tokenField: access_token
  expiresInField: expires_in
  localStorageKey: auth-token
roles:
  regular: { username: REGULAR_USERNAME, password: REGULAR_PASSWORD }
  admin: { username: ADMIN_USERNAME, password: ADMIN_PASSWORD }
examples: remove
folders:
  userStories: docs/user-stories
  analysis: docs/analysis
  contracts: docs/api/contracts
  wiki: docs/wiki
config:
  parts: { agents: true, ci: true, portal: { testCases: true, bugs: true }, wiki: true }
  ci: { branches: { default: main }, node: 24, secrets: [REGULAR_USERNAME, REGULAR_PASSWORD, ADMIN_USERNAME, ADMIN_PASSWORD] }
  runs:
    - { id: api-regression, label: API regression, note: Latest nightly run, project: api, schedule: '15 17 * * 0-4', trend: api }
    - { id: ui-regression, label: UI regression, note: Latest nightly run, project: ui, schedule: '15 19 * * 0-4', trend: ui }
    - { id: smoke, label: Smoke, note: UI + API, project: all, grep: '@smoke' }
    - { id: custom-ui, label: Custom UI, note: Latest custom run, project: ui, areaPicker: true }
    - { id: custom-api, label: Custom API, note: Latest custom run, project: api, areaPicker: true }
  portal: { title: My Shop Tests, healthThreshold: { ui: 1, api: 1 } }
```
