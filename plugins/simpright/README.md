# SimpRight Setup (`simpright`)

The setup and the check of a [SimpRight Kit](https://github.com/Zaytsman/SimpRightKit) project, as a Claude Code plugin. `simpright apply` writes it into every kit project as plain skills, so a repository made from [SimpRightTemplate](https://github.com/Zaytsman/SimpRightTemplate) has `/simpright-setup` and `/simpright-doctor` in its first Claude Code session, with nothing to install and no folder to trust.

## The commands

| In a project | As a plugin | What it does |
|---|---|---|
| `/simpright-setup [change]` | `/simpright:setup` | In a fresh copy of the template: a short interview (the app, where the tests run, GitHub, the login; the rest has defaults you see before anything is written), then, after your OK to its summary, `simpright init` and `simpright apply`, a first test run, and the project's README and CLAUDE.md; and on GitHub the repository, if you don't have one, and its settings, from one list. In a project already set up: replaces the demo shop with your own app, turns a part on or off, adds a login, changes the runs or the portal, points the agents' exemplars at your own files |
| `/simpright-doctor [--offline]` | `/simpright:doctor` | `simpright doctor`, each problem explained with its fix, plus the GitHub settings the parts need (the secrets by name, Actions, Pages, the wiki, the rulesets) checked with `gh`; then the fixes you pick |

## What it needs

- Claude Code, in the desktop app, the terminal, VS Code or a cloud session.
- Node.js 22 or later and npm, and for the first setup a fresh copy of SimpRightTemplate. `simpright init` reads the template's files from GitHub, so the first setup needs the network.
- For the GitHub settings, `gh` logged in with access to the repository. Without it, the setup lists the settings with their click paths, for later.

It reads and writes `simpright.yml` (every key: [the reference](../../docs/simpright-yml.md)): the first setup through `simpright init`'s answers file, a later change line by line.

## How it works

- **The CLI does the work:** the skill writes the interview's answers to a file for `simpright init --answers`, and later changes go into `simpright.yml` for `simpright apply`. The same answers give the same project, and everything the skill does can be done by hand with the same commands.
- **You approve three things:** the summary, which says everything that will be written on your computer; the commit, once you've read the files; and the list of what changes on GitHub, the new repository and the push among it. The setup stops and asks when a step would do something else. Secrets never go through the chat: you type them in your own terminal (`gh secret set`) or on GitHub.
- **It runs in the main conversation,** since it asks you things, and it names the QA agents' commands as a project has them (`/review-tests`, without the plugin's name).
- **Shared files:** `shared/how-to-ask.md`, the same rules as the QA plugin's (a test keeps the two copies equal), and `shared/github.md`, the GitHub settings with their checks, click paths and `gh` commands, which both skills read.

## Install

In a kit project there's nothing to install: `npx simpright apply` writes the plugin into `.claude/` (and keeps it current with each kit version), and `npx simpright doctor` checks it. It has no switch in `parts`: it's how a project turns the other parts on and off. To try it at your user level instead, from the kit's main branch:

```text
/plugin install simpright --marketplace Zaytsman/SimpRightKit
```

## Develop

`claude --plugin-dir <path of your SimpRightKit clone>/plugins/simpright` loads the plugin next to a project's plain files, under its plugin names (`/simpright:setup`). To try a change under the project's names, build the kit and run its `apply` on a scratch copy of the template; the kit's [CONTRIBUTING.md](../../CONTRIBUTING.md) has the routine for a whole `/simpright-setup` run on such a copy.

In the kit:
- `npm run validate:plugins` runs `claude plugin validate --strict` on the marketplace and each plugin;
- `npm test` includes `test/plugin.test.ts`, which checks the names, paths and `simpright.yml` keys the texts use, the shared rules' copies, and the interview's example answers.

## License

[MIT](../../LICENSE)
