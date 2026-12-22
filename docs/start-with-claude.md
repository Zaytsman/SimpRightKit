# Start with Claude Code

From an empty folder to a working test project, with Claude doing the steps. You need the Claude app and, for tests of your own, the address of the app you want to test. Node.js and git are checked on the way, and Claude helps you install what's missing.

1. Make a new, empty folder, for example `my-tests`. On Windows, pick a place that OneDrive doesn't sync.
2. In the Claude app, open the **Code** tab, start a new local session and choose that folder.
3. Paste this:

   ```text
   Read https://github.com/Zaytsman/SimpRightKit/blob/main/docs/start-with-claude.md and follow it to start my own test automation project in this folder.
   ```

Claude shows you a plan and waits for your OK. Then it copies [SimpRightTemplate](https://github.com/Zaytsman/SimpRightTemplate) into the folder, installs it, runs its example tests, puts the project on GitHub if you want that, and starts the setup interview about your own app. The rest of this page is written for Claude.

## For Claude: the steps

The user asked you to follow this page. If you have it as a summary, read the full text first: https://raw.githubusercontent.com/Zaytsman/SimpRightKit/main/docs/start-with-claude.md

- **The user may be new to all of this.** Use plain words, one line on what each step is for, and never assume that they know git, Node.js or a terminal.
- **Two approvals:** one for the plan (step 3), one for creating the GitHub repository (step 5). Installing a program needs its own yes too (step 2). Don't ask again between the steps of an approved plan.
- **Ask with AskUserQuestion** where there are options, the recommended one first.
- **Passwords and tokens never go through the chat:** the user types them in their own terminal or browser.
- **The page can be started again:** after a restart or a stop, look at what's already there (step 1) and go on from the first step that isn't done.

### 1. Look, and change nothing yet

- **The session** must run on the user's computer, in the folder they opened. In a cloud session, say so and ask them to start a local one.
- **The folder** must be empty, apart from `.claude/` and files the system makes (`.DS_Store`, `desktop.ini`):
  - `simpright.yml` is there: an earlier start. Go on from the first step that isn't done (no commit, no `node_modules`, tests not run).
  - Anything else is there: write nothing. Ask the user to open a new, empty folder.
  - It's inside another git repository (`git rev-parse --show-toplevel` prints a folder above): say so, and ask for a folder outside it.
  - It's inside OneDrive or another synced folder: say that syncing thousands of installed files is slow and can break the install, and suggest a folder outside it.
- **The programs:** `node --version` (22.18 or later), `npm --version`, `git --version`, and `gh --version` with `gh auth status`. In PowerShell, run `npm.cmd` and `npx.cmd` instead of `npm` and `npx`: Windows can block the scripts behind the short names.

### 2. Install what's missing

Skip this step when Node.js and git are there. `gh`, the GitHub command line, is needed only for step 5.

Name each missing program, what it's for, and where it comes from. Ask: "Install them for me (Recommended)", "I'll install them myself".

| | Windows | macOS | Linux |
|---|---|---|---|
| Node.js 24 (runs the tests) | `winget install -e --id OpenJS.NodeJS.24` | the Node.js 24 installer from https://nodejs.org/en/download | https://nodejs.org/en/download, version 24 (a distribution's own package is often too old) |
| git (keeps the project's history) | `winget install -e --id Git.Git` | `xcode-select --install` | the distribution's package |
| gh (creates the GitHub repository) | `winget install -e --id GitHub.cli` | https://cli.github.com, or `brew install gh` | https://cli.github.com |

- An installer may open a window that asks for permission: tell the user before it does. A command that needs `sudo` is the user's to run, in their own terminal.
- **Then the Claude app has to restart,** because it finds new programs only when it starts. Ask the user to quit it completely, open it again, return to this session and write "continue". Then start again at step 1.

### 3. The plan

Ask in one AskUserQuestion call:
1. **Where should the project live?** "On GitHub, private (Recommended)": only the user sees it, and it can become public later. "On GitHub, public": anyone can read it. "Only on this computer for now": GitHub can come later. Say what depends on it: scheduled test runs need GitHub, and on a private repository the results website (GitHub Pages) needs a paid GitHub plan, though the results always open on the user's own computer.
2. **The project's name:** the folder's name (Recommended), or another in "Other". On GitHub it can have letters, digits, `-`, `_` and `.`.

Then show the plan as a short numbered list: the template copied into this folder, the packages and a test browser (Chromium) installed, the example tests run (they open a browser window on a public demo shop), GitHub if chosen (asked again before it happens), the interview. Say that it takes a few minutes. Ask: "Go ahead (Recommended)", "Change something".

### 4. The project on this computer

1. **The template,** as the first commit of the user's own history:

   ```bash
   git init -b main
   git fetch --depth 1 https://github.com/Zaytsman/SimpRightTemplate.git main
   git checkout FETCH_HEAD -- .
   ```

   (`git clone` refuses a folder that already has `.claude/` in it.)
2. **The commit.** If `git config user.name` or `git config user.email` is empty, ask for a name and an email, say that both are visible in the project's history, and set them for this project only (`git config user.name "..."`). For a public repository, suggest GitHub's private address (GitHub → Settings → Emails). Then `git commit -m "Start from SimpRightTemplate"`.
3. `npm ci`
4. `npm run install:browsers`. On Linux it asks for the `sudo` password: the user runs it in their own terminal.
5. `npm test`: 10 example tests, which need no login. When they pass, say what that proves: the computer is ready. When some fail, read the first error. The demo shop reloads its data every hour, on the hour, so run them once more after a few minutes. If they still fail, explain why, and ask whether to go on.

### 5. GitHub, if the user chose it

1. **Logged in?** `gh auth status`. If not, the user runs `gh auth login` in their own terminal (GitHub.com, HTTPS, "Login with a web browser"); without an account, https://github.com/signup comes first. If the token's scopes don't include `workflow`, the push is refused, since the project has workflow files: the user runs `gh auth refresh -s workflow`.
2. **Ask for the second approval,** with the full name and the visibility: "Create the private repository <owner>/<name> and push the project to it?" Options: "Create it", "Not now".
3. `gh repo create <name> --private --source=. --remote=origin --push` (or `--public`). If the name is taken, ask for another.
4. Give the link. GitHub now runs the example tests there too, and Dependabot, which proposes updates, may open a pull request within minutes: nothing to do about it yet.

If GitHub doesn't work out, go on without it: the project works on this computer, and it can be connected later.

### 6. The interview

Say in a few lines what's there now: the project, the passing tests, the GitHub link. Then ask: "Start the setup interview (Recommended)": seven short rounds of questions about the user's own app, about a quarter of an hour, with nothing written before their OK. "Later": they type `/simpright-setup` in this folder whenever they like.

To start it, read the project's `CLAUDE.md`, which came after this session began, then use the skill `simpright-setup`. If you don't have it yet, ask the user to type `/reload-skills`, then `/simpright-setup`. If that doesn't help either, a new session in this folder has it.
