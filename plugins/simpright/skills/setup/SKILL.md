---
name: setup
description: Set up a project built on the SimpRight Kit (UI and API tests in Playwright and TypeScript). In a fresh copy of SimpRightTemplate, a short interview (the app, where the tests run, GitHub, the login), then simpright init and apply at the user's OK, a first test run, the project's README and CLAUDE.md, and on GitHub the repository and its settings. In a project already set up, it turns a part on or off, adds a login, or changes the runs, the portal or the agents' exemplars. Use when the user asks to set up the project or the framework, has just created a repository from the template, or wants to add, change or remove a part (scenarios, page inspector, QA agents, CI and runs, portal, wiki), e.g. "/simpright:setup" or "/simpright:setup turn on the agents".
argument-hint: "[what to change, e.g. turn on the agents]"
---

# Set up the project

The kit's CLI does the setup from a config, so the same answers always give the same files: `simpright init` turns a fresh copy of the template into the project from an answers file, and `simpright apply` writes what the parts in `simpright.yml` need (the workflows, the agents' files, the kit's packages and scripts). Your part: the interview, the answers file, the summary the user approves, the commands and the checks, and what no command writes: a login the presets don't cover, the project's `README.md` and `CLAUDE.md`, and the GitHub repository and its settings. Work in the main conversation: every question goes to the user, and nothing is written before their OK.

Arguments, if any: $ARGUMENTS

## How to ask

Before the first question, read `${CLAUDE_PLUGIN_ROOT}/shared/how-to-ask.md` and follow it for every question in this skill. Three additions:
- **Text to type** (URLs, paths, names) has no options to pick from, and AskUserQuestion has no text field. Ask for it in one plain message, each value with its default if it has one, and end your turn there: the user's next message is the answer.
- **Something long to read before an OK** (the summary, the GitHub settings) is a plain message too: the whole text, the replies it takes in its last line, and the end of your turn. Never put it in front of an AskUserQuestion call: while the dialog is open, the user may not see what you wrote before it.
- **A first setup has three approvals:** the summary (section 3), the commit and, with GitHub, the list of its settings (section 7). Each one covers everything its message names, so don't ask again in between. Stop and ask only when something fails, or when a step would do what the message didn't say.

## 1. Where the project is

- **The config:** `simpright.yml` in the repository root. Without it this isn't a kit project: stop, and say that a project starts from SimpRightTemplate (https://github.com/Zaytsman/SimpRightTemplate, "Use this template").
- **The kit:** `node_modules/simpright/package.json` and its version. Without `node_modules`, ask: "Install the packages (Recommended)" (`npm ci`, or `npm install` without a `package-lock.json`), "I'll install them". Every command below is the project's own kit version, through `npx simpright`. When `package.json` takes a kit package from a local folder or file (`file:` or `link:`), someone is trying a kit build that isn't on npm, maybe with npm's version number: keep those entries as they are (`apply` leaves them alone too), and never offer npm's packages in their place.
- **The mode:**
  - **First setup:** `simpright.yml` names a `template`, and `README.md` is still the template's (its first line is `# SimpRightTemplate`). Go on with sections 2–7, then 9. When `git remote get-url origin` names `Zaytsman/SimpRightTemplate`, this is a clone of the template itself, not a repository made from it: say so in one line, and go on as without a remote. The commits stay local until the project has its own repository, which the interview asks about.
  - **A project already set up:** anything else. Sections 8 and 9.
  - An argument that names a change ("turn on the agents") is section 8 in a project already set up; in a fresh copy, say that the first setup covers it, and use it as that question's answer.
- **Git:** `git status --short`. A fresh copy with uncommitted changes is fine, but say that the setup's changes would mix with them, and suggest committing them first.

## 2. The interview

Read `${CLAUDE_SKILL_DIR}/references/interview.md`: its four steps, their questions and texts, the defaults, and what each answer fills in the answers file. Before step 1, tell the user in two lines what comes: a few short questions, then a summary of everything the setup will write, which waits for their OK; the recommended options give a working project; they can stop at any point.

Ask the steps in order, and never two questions in one call when one's answer decides whether the other applies. Skip a question that an earlier answer settles, without a word unless the user would wonder.

## 3. The summary

**First the test-id attribute,** with the UI layer and an own app whose source code you don't have. From the project's root:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/test-ids.mjs" <App URL>
```

It opens the start page once, logged out, changes nothing, and prints the test-id attributes it finds, the most used first: take the first. When there are none, or it says "Not checked" (no Chromium yet, or the page doesn't open), take `data-testid`, Playwright's own default, and install nothing for it: the page inspector says later when a page uses another one. In the summary's defaults, say where the attribute comes from: "`data-qa`, found on the start page", "`data-testid`, Playwright's default: the start page has no test ids", or "`data-testid`, Playwright's default: the start page couldn't be checked".

Then one plain message that ends your turn, with all of this in it:
1. Two short tables: what the user chose (with one layer, its row offers the other: "UI only. For API tests too, send the API's URL."), and the defaults they weren't asked about (the interview's list, only those that apply: the folders, the branch, the runs with their local times, the healthy limit, ...). With "On GitHub", also the repository to create (`<owner>/<name>`, public or private).
2. The answers file it makes: YAML in the format of `node_modules/simpright/init-answers.schema.json`, with a key only where the answer differs from the template.
3. What happens after the OK, all of it on this computer: `init` sets the project's files up from these answers (say what becomes of the examples, that the template's `SECURITY.md` goes because it sends security reports to the template's repository, and with "On GitHub" that the template's own CI files make way for the project's), `apply` writes the files of the parts that are on, `npm install`, the checks and a first run, and a new `README.md` and `CLAUDE.md`. Then you ask before the commit, and before anything on GitHub. The template's files stay in the first commit.
4. The last line: "Reply **go** to set it up, or write what to change."

After a change, send the message again. A URL for the other layer adds that layer: with a login, first ask step 4's questions that now apply. Any clear yes is the OK.

Then write the answers to `.simpright/init-answers.yml`.

## 4. init and apply

1. `npx simpright init --answers .simpright/init-answers.yml --dry-run`. It reads the template's files at the `template` tag from GitHub, so it needs the network.
   - **The answers fail its checks:** fix the file as the message says, tell the user what changed, and run it again.
   - **"It isn't a fresh copy of the template":** show the files it names, then ask: "Restore them and run init" (`git restore <files>` for uncommitted changes, otherwise each file from `https://raw.githubusercontent.com/Zaytsman/SimpRightTemplate/<tag>/<file>`; say in the description that this undoes the user's changes to them), "Set up without init" (section 8 for the parts, then sections 5–7, and a list of what init would have done for the user to do by hand), "Stop".
   - **It can't reach GitHub:** say so, and ask whether to retry or stop.
2. Read the dry run's list yourself and compare it with the summary. It does what the summary said: go on without asking. It changes, moves or deletes something the summary didn't say: show that part and ask first.
3. `npx simpright init --answers .simpright/init-answers.yml`, then tell the user in one or two lines what it changed (how many files it created, updated, moved and deleted, and what became of the examples), and delete `.simpright/init-answers.yml`: `simpright.yml` is the record from now on.
4. **The login,** when it's one the `bearer` preset doesn't fit, or users created for each run: read `${CLAUDE_SKILL_DIR}/references/login.md` and write it with the user now, before anything runs. This is code no summary could show, so show each change and get an OK before writing it.
5. **Other environments** from step 1: `src/envs/<NAME>.json` for each, a copy of `src/envs/TEST.json` with its URLs.
6. **What tests should be careful with** (step 1), with the agents part: one sentence each in `agents.liveApi`, sorted by what the note does: lasting harm (an account that failed logins lock, data that can't be deleted or restored) in `dangerous`, which the agents never do; how the app misbehaves for a while (a data reset, a cache, a rate limit, a slow area) in `transient`. A note with both, such as a lockout, goes in `dangerous`; when unsure, ask. Show the user which list each note went to. Edit `simpright.yml` line by line, never rewrite it: its comments are documentation.
7. `npx simpright apply --dry-run`: what `apply` writes from `simpright.yml` (with the CI part, the workflows and `.github/dependabot.yml`; the kit's skills, and with the agents part its agents, in `.claude/`; the kit's packages and scripts in `package.json`). In a first setup it creates files and updates `package.json`: go on without asking. When it would update or delete another file, or stops on one, show that and ask first.
8. `npx simpright apply`, then `npm install` when it says the kit's packages changed. Tell the user in one line what it wrote.

## 5. Checks and a first run

1. `npx simpright doctor`. It should pass now; explain any problem and fix it with the user (section 2 of `${CLAUDE_PLUGIN_ROOT}/skills/doctor/SKILL.md` says what each kind means). Read its notes too: a `No tests:` note names the runs that select no automated test yet (every run, when the examples went). Such a run passes with a warning and shows as "No tests" on the portal, until a test is automated (and, for a run with a grep such as `@smoke`, tagged). When the roles have users, that holds only once their secrets are on GitHub: every run reads them before it looks for tests, and fails without them. Say both in the report.
2. `npm run typecheck`, and with the scenarios part `npm run validate:scenarios`.
3. **The users' secrets,** when the roles have users: every test run reads them, a logged-out one too. Ask the user to copy `.env.example` to `.env` and fill in the values in their editor, never in the chat, and wait until they say it's done. Then check that each variable has a value without reading any: `grep -cE '^(<NAME>|<NAME>)=.+' .env` must print the number of names. Never open `.env`, print it or pass its values anywhere.
4. **A first run:**
   - **With the examples kept:** they run logged out against the site they were written for. With the UI layer, the browser first, unless this session already ran the UI tests: ask "Install Chromium (Recommended)", "Skip the UI tests" (`npm run install:browsers` downloads Chromium and its system packages, which on Linux asks for sudo). Then `HEADLESS=true npx playwright test` (`--project=api` without the browser). They pass on a fresh setup, so a failure is worth a look before anything else.
   - **With a login:** one login check (`${CLAUDE_SKILL_DIR}/references/login.md`, "Check one login").
   - **Neither:** nothing runs yet; say so.
   - Report one line per Playwright project (passed, failed, skipped); on a failure, show its first error and offer to look into it.

## 6. README.md and CLAUDE.md

Read `${CLAUDE_SKILL_DIR}/references/project-docs.md`. Write the project's `README.md` (the template's describes the template) and fill in `CLAUDE.md`'s project sections from the answers and the files as they are now. With the wiki part, also write the wiki's first page, `Home.md` in `paths.wiki`: init leaves that folder empty, and the wiki shows only what the folder holds. The summary's OK covers them, so write them without asking, then check each against the project: every command, folder and run they name exists. The user reads the files themselves before the commit (section 7). `docs/framework/conventions.md` is a core file: leave it as it is.

## 7. Commit, push and GitHub

1. **Commit:** `git status --short`, then ask in one question that names what's in the commit, `README.md` and `CLAUDE.md` first, since the user hasn't read them yet: "Commit the setup? README.md and CLAUDE.md are new: open them in this folder to read them first." Options: "Commit the setup (Recommended)" (one commit, on this computer only; its message lists what the setup did), "Change something" (what, in "Other"), "I'll commit it myself". Nothing is pushed yet.
2. **GitHub,** with the CI part: read `${CLAUDE_PLUGIN_ROOT}/shared/github.md`. Everything that will change on GitHub goes in one list with one OK, as it says: the new repository when the user asked for one, the push, the settings. The secrets' values and the wiki's first page stay with the user.
3. After "Not yet", or with `gh` missing or logged out and the user not wanting to log in now, list the steps that apply with their click paths, for later.

## 8. A project already set up

Read `${CLAUDE_SKILL_DIR}/references/parts.md`.
1. Show what the project has, as one table: the layers (`ids.layers`), each part in `parts` (on or off), the runs (label, layer, when, in local time), the portal's title; and the result of `npx simpright doctor --offline` in one line. Fix nothing yet.
2. **The exemplars:** when `docs/exemplars/` exists and the project has its own files of a kind it holds (a client, a service, a DTO, a page, a component, a precondition fixture, a spec), offer to point those exemplars at them (`parts.md`, "Exemplars").
3. Ask what to change, unless the argument says it: up to four options from what's likely ("Test my own app", first and recommended while the project tests the template's demo shop; "Turn on <a part that's off>", "Add a login" when there is none, "Change the runs", "Change the portal", "The GitHub settings"); anything else goes in "Other".
4. "Test my own app" is `parts.md`, "Your own app": it goes through the interview, the summary and `init` again, in this folder. Any other change, as `parts.md` says: edit `simpright.yml` line by line, show the diff, then `npx simpright apply --dry-run`, the user's OK, `npx simpright apply`, `npm install` when it says so, and `npx simpright doctor`.
5. Update what `README.md` and `CLAUDE.md` say about it (`${CLAUDE_SKILL_DIR}/references/project-docs.md`), shown as a diff first.
6. The GitHub settings the change needs, as in section 7.

## 9. The report

End with three short lists:
- **Done:** what changed (init's and apply's counts, the login, the docs), the checks and the first run, the commit, the GitHub settings made.
- **Left for you:** the GitHub settings not done (with their click paths), `.env` on each machine that runs the tests, and `LICENSE`: it's the template's (MIT, with the template author's name), so put your name in it or choose your own license. With a `No tests:` note from `npx simpright doctor`: the runs it names test nothing until a test is automated (and tagged, for a run with a grep); they pass with a warning until then. When the user left the secrets for later: every run on GitHub fails until they're set, a scheduled one each time, tests or no tests; give the `gh secret set <NAME>` commands.
- **Next:** the commands for the parts that are on: `npm test`, `npm run inspect:ui -- <path>` while writing page objects, and with the agents part `/analyze-requirements <story>`, `/write-ui-scenarios-from-steps <steps>` and `/write-api-contracts <source>` (a new session loads them); `/simpright:setup` again to change a part, `/simpright:doctor` to check the project. After an "example" setup, the first item is the user's own app: `/simpright:setup` in this same folder replaces the demo shop with it; no new folder, no new project.

Never commit, push or change a GitHub setting without the user's OK: the commit's question and the GitHub list are where they give it.
