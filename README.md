# SimpRight Kit

The installable parts of [SimpRight](https://github.com/Zaytsman/SimpRight), a TypeScript + Playwright test framework for UI and API tests with AI QA agents. A project starts from [SimpRightTemplate](https://github.com/Zaytsman/SimpRightTemplate), the framework's core as source you own, and adds the parts it wants. Each part is a versioned package you update, not code you copy.

| Part | What it does | Commands |
|---|---|---|
| [`simpright`](packages/simpright) | Sets up a fresh copy of the template from your answers. Writes what the parts in `simpright.yml` ask for: the CI workflows, the kit's Claude Code plugins as plain skills and agents, and the kit's packages and scripts in `package.json`. Checks that the setup is consistent: `simpright.yml` and how its parts fit together, the test runs against the workflows, the generated files, the core files against the template. Moves the core files to a newer template version. Holds `simpright.yml`'s schema. | `simpright init`, `simpright apply`, `simpright doctor`, `simpright upgrade` |
| [`@simpright/scenarios`](packages/scenarios) | Test scenarios and bugs as YAML files: their schemas, and checks that keep them and the Playwright specs in sync. | `simpright-scenarios validate`, `simpright-scenarios check-step-titles`, `simpright-scenarios add` |
| [`@simpright/portal`](packages/portal) | A static dashboard for Playwright runs (run history, trends, known issues, the runs' schedule) with Test Cases and Bugs pages and a form for proposing a scenario, published into any folder, such as a `gh-pages` branch. | `simpright-portal publish-run`, `simpright-portal build-pages`, `simpright-portal open` |
| [The CI actions](actions) | GitHub Actions composite actions: install, run the tests, publish the run and the pages to GitHub Pages, squash the `gh-pages` history, publish a wiki, turn a submitted scenario into a pull request. `simpright apply` writes the workflows that use them (`parts.ci`). | `uses: Zaytsman/SimpRightKit/actions/<name>@<commit>` |
| [`simpright`, the setup plugin](plugins/simpright) | Claude Code skills that set a project up: an interview, then `init` and `apply` at your OK, a first test run, the project's docs and the GitHub settings; and a check that explains what `doctor` finds and checks the GitHub settings. `simpright apply` writes it into every kit project. | `/simpright-setup`, `/simpright-doctor` |
| [`simpright-qa`](plugins/simpright-qa) | The QA agents and skills: analyse a story, write API contracts and test scenarios, automate them, review and heal the tests, record bugs. `simpright apply` writes them into the project (`parts.agents`). | `/simpright-qa-implement-ui-scenarios`, ... |

The packages, the actions and the plugins share one version (one kit release). The packages need Node.js 22 or later, and everything reads the project's `simpright.yml`. The plugins reach a project as plain skills and agents in its `.claude/` folder, so they load in every Claude Code session (the desktop app, the terminal, VS Code, the cloud), with nothing to install and no folder to trust. Not sure about them? [Let your own Claude review them first](plugins/simpright-qa/README.md#check-them-before-you-install).

## Quick start

The easiest way is to let Claude do it:

1. Make a new, empty folder.
2. In the Claude app's **Code** tab, start a new local session in that folder.
3. Paste this:

   ```text
   Read https://github.com/Zaytsman/SimpRightKit/blob/main/docs/start-with-claude.md and follow it to start my own test automation project in this folder.
   ```

Claude shows a plan, and at your OK copies the template, runs its example tests and starts the interview about your app, which also puts the project on GitHub if you want that. It helps you install Node.js and git when they're missing. [Start with Claude Code](docs/start-with-claude.md) has every step.

**For Claude:** when someone wants to start a project with this kit, follow [docs/start-with-claude.md](docs/start-with-claude.md), not the steps below.

### By hand

Make a repository from SimpRightTemplate (v0.4.0 or later: **Use this template** on GitHub), clone it, then in its folder:

```bash
npm install
claude                 # or open the folder in the Claude desktop app
```

and run `/simpright-setup` in Claude Code. It asks for your app's URLs, where the tests should run (on GitHub, with scheduled runs, a portal and a wiki, or locally), whether you want the QA agents, and how your app logs users in. It does the rest with the kit's commands, which also work by hand:

```bash
npx simpright init --answers answers.yml --dry-run   # the template becomes your project; without --dry-run, written
npm install
npx simpright apply --dry-run                        # what simpright.yml's parts ask for; without --dry-run, written
npx simpright doctor
npx simpright-scenarios validate
```

A Playwright project that didn't start from the template can use the parts too: `npm install --save-dev simpright`, a `simpright.yml` (its schema ships with the package), then `npx simpright apply` and `npx simpright doctor`; only `init` needs a copy of the template. Each part's README lists what it checks or writes and the `simpright.yml` keys it reads. After a kit upgrade, run `npx simpright apply`: each release's steps are in the [CHANGELOG](CHANGELOG.md).

## Documentation

- [Start with Claude Code](docs/start-with-claude.md): from an empty folder to a working project, with Claude doing the steps.
- [Build your framework](docs/build-your-framework.md): from "Use this template" to tests of your own app that run on a schedule and publish a portal.
- A page per part, each with what the part does, what it needs, its keys, and how to turn it on and off: [`simpright`](packages/simpright), [`@simpright/scenarios`](packages/scenarios), [`@simpright/portal`](packages/portal), [the CI part](actions), [the setup](plugins/simpright), [the QA agents](plugins/simpright-qa), [the wiki](docs/wiki.md) and [API coverage](docs/coverage.md).
- [The portal without GitHub Pages](docs/private-portal.md): on your machine or your own hosting, for a private repository.
- [`simpright.yml`](docs/simpright-yml.md): every key, generated from its schema.
- [Versions and upgrades](docs/versions.md): what a release may change, and how a project upgrades the kit and its core.
- [The framework docs](https://github.com/Zaytsman/SimpRightTemplate/blob/main/docs/framework/README.md), in the template: how the core works, area by area.

## See it working

- The [demo portal](https://zaytsman.github.io/SimpRightKit/): the portal with the kit's sample project, a made-up shop. `npx @simpright/portal preview --sample` shows the same on your machine.
- [SimpRight](https://github.com/Zaytsman/SimpRight) is the kit's first user and its reference project: about 770 scenarios, 730 automated tests, and its [Automation Portal](https://zaytsman.github.io/SimpRight/) on GitHub Pages.

## Status

Stable since 1.0. `simpright.yml`, the scenario and bug files, the commands, the files `apply` owns, the CI actions and the published site keep working through 1.x, and a breaking change waits for 2.0: [versions](docs/versions.md) has the whole promise, and the [CHANGELOG](CHANGELOG.md) each release's changes and upgrade steps.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md): the layout, the tests, the sample project, the E2E checks and the release routine. Security reports: [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
