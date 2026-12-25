# @simpright/portal

A static dashboard for Playwright runs, part of the [SimpRight Kit](https://github.com/Zaytsman/SimpRightKit). It shows each run family's latest report and history, a health card and trend per layer, the known issues, when the next runs start, and Test Cases and Bugs pages built from the project's scenarios and bugs. Its Submit Scenario page lets anyone propose a scenario, which arrives as a pull request. It writes a plain folder, so you can publish it anywhere. On GitHub, publish it as the `gh-pages` branch.

```bash
npx @simpright/portal preview --sample    # the portal with a made-up project's data, on http://127.0.0.1:4173/

npm install --save-dev @simpright/portal
npx simpright-portal publish-run --site .gh-pages --run <id> --number <N>
npx simpright-portal build-pages --site .gh-pages
npx simpright-portal preview --site .gh-pages
```

See the [demo portal](https://zaytsman.github.io/SimpRightKit/) (the sample's data) and SimpRight's [Automation Portal](https://zaytsman.github.io/SimpRight/) (a real project's).

## What it needs

- Node.js 22 or later, and [`simpright`](../simpright) at the same kit version: it reads `simpright.yml` through it (the keys below, and [the reference](../../docs/simpright-yml.md)).
- Playwright's `html` and `json` reporters: a run's HTML report in `playwright-report/` and its JSON report in `test-results/results.json` (a project made from the template writes both on every run).
- For the Submit Scenario page, the repository's issues, and Settings → Actions → General → "Allow GitHub Actions to create and approve pull requests" ([below](#submit-scenario)).
- In a kit project, the CI part (`parts.ci`): its workflows publish each run and the pages. The Test Cases and Bugs pages need the scenarios part (`parts.scenarios`), and the Bugs page `paths.bugs`.
- For a public address, GitHub Pages serving the `gh-pages` branch, which the first publish creates. A private repository needs a paid plan for Pages, and a Pages site is public on most plans, so its reports are public too (the framework masks the test users' credentials in them). [Without Pages](../../docs/private-portal.md), `npm run portal:open` shows the portal on your machine, or your own hosting serves it.

## Install and turn off

In a kit project: `parts.portal: { testCases: true, bugs: true }` (`{}` for the dashboard alone) and a `portal` section with its `title` in `simpright.yml`, then `npx simpright apply`. It adds the package, the scripts `test-cases:build`, `bugs:build`, `portal:build` and `portal:open`, the publishing step of the test runs' workflow, and the workflows that publish the pages and squash the `gh-pages` history ([the CI part](../../actions)). Then, unless you leave Pages off, turn it on once the first publish has made `gh-pages`: Settings → Pages → Deploy from a branch → `gh-pages`, `/ (root)`. With `parts.portal: false`, `apply` removes them; the `gh-pages` branch and the Pages setting stay as they are.

## Submit Scenario

The page next to Test Cases (`submit-scenario/`) has a form for one scenario, its YAML next to it, and rules for writing one that can be automated. It offers the project's tags and suites, or new ones, and shows scenarios with a similar name. A draft stays in the visitor's browser; nothing is sent before they submit.

1. **Submit** opens the repository's issue form filled in, and the visitor submits the issue there (a GitHub account is all it takes). **Copy YAML** is for everyone else.
2. The workflow `submit-scenario.yml` checks the request with the project's validator, gives the scenario the next free ID and the status `manual`, and opens a pull request to the work branch (`ci.branches.work`), or the default branch without one. It comments on the issue and closes it.
3. A request with a mistake gets the label `needs-info` and a comment that says what to fix. Editing the issue checks it again.

Nothing gets in without your merge. GitHub holds the checks of a pull request that a workflow opened until someone with write access chooses "Approve workflows to run". A person without write access can have 5 requests open at a time. Two requests for the same suite can conflict: merge one, then resolve the other on GitHub.

It's on with the Test Cases page. `parts.portal: { testCases: true, submitScenario: false }` turns it off: `apply` then removes the issue form and the workflow.

## Commands

- `publish-run --site <dir> --run <id> --number <N> [--keep <N>] [--latest-coverage] [--report <dir>] [--results <file>] [--coverage <dir>]`: copies a run's HTML report into `<id>/run-<N>/` and writes its small summary from the JSON report. It keeps the newest runs (default: the run's `keep`, else 10) and refreshes the dashboard. The run's outputs default to `playwright-report/`, `test-results/results.json` and `test-results/api-coverage/`. `--latest-coverage` (default: the run's `publishCoverage`) also publishes the run's API coverage report as the latest.
- `build-pages --site <dir>`: the Test Cases page (every layer, with a switch between them), the Submit Scenario page, the Bugs page, and the dashboard with its Runs Schedule page. With `parts.portal`, only the pages it turns on; the dashboard and Runs Schedule are always there.
- `build-test-cases [<out dir>]`, `build-bugs [<out dir>]`, `build-config [<out file>]`: one page, or the dashboard's `portal.json`, on its own.
- `open [--port <N>] [--no-open]`: fetches the newest published portal (the `gh-pages` branch of `origin`), serves it on `http://127.0.0.1:<port>/` (default 4173), only to this machine, and opens it in the browser. It needs a clone of the project, and serves the files straight from git ([more](../../docs/private-portal.md)).
- `preview [--site <dir> | --sample] [--port <N>]`: serves a site on `http://127.0.0.1:<port>/` (default 4173), only to this machine. `--sample` serves the sample site this package ships, with its own pages, and needs no project.

The commands but `open` and `preview` take `--root <dir>`, the project's folder (default: the nearest folder up with `simpright.yml`). Set `SOURCE_DATE_EPOCH` for a reproducible build time.

## What it reads

- `simpright.yml`: `portal` (title, accent, tagline, description, health thresholds) and `runs` (one report family each: `id`, `label`, `note`, `trend`, `keep`, `publishCoverage`); `parts.wiki` (a link to the repository's wiki); for the pages, `paths.scenarios`, `paths.bugs`, `ids`, `roles`, and the workflow of each layer's `areaPicker` run (a "Run on GitHub" button). The dashboard shows a status card and trends for each layer with a `trend` run. The Runs Schedule page shows each run's `schedule`, with the next start in the reader's local time, and links its `workflow`.
- The repository the pages link to: `GITHUB_REPOSITORY` on GitHub Actions, else the `origin` remote. Links to the project's files start with its folder in the repository (git's, or `SIMPRIGHT_PROJECT_PATH`), so a project in a subfolder of a monorepo links right too.
- The JSON reporter's output for the stats and known issues: a test annotation that contains `Known issue` (`test.fail(true, 'Known issue BUG-001: ...')`) lists the test under Known Issues, and the bug ID links to the Bugs page.

## The site

```text
index.html, portal.json   the dashboard and what it shows (rewritten on every publish)
site.json                 the site's layout version
<id>-manifest.json        the kept runs of a family, newest first
<id>-history.json         their stats and the newest run's known issues
<id>/run-<N>/             a run's HTML report, run-summary.json and API coverage
latest/<id>/              a copy of the family's newest run
latest/api-coverage/      the newest coverage report of the family that publishes it
test-cases/               the Test Cases page; its data per layer is in <layer>/, where links to the layers' old pages forward
submit-scenario/          the Submit Scenario page
bugs/                     the Bugs page
runs-schedule/            the Runs Schedule page (rewritten on every publish, like the dashboard)
portal-assets/            Chart.js and the IBM Plex fonts, with their licenses (rewritten on every publish)
```

A run's full `results.json` isn't published (an API regression's is about 8 MB): the pages read the small summaries.

Every page has a light and a dark theme. It follows the visitor's system until they press the switch at the top right; their choice stays in their browser. The Playwright reports and the coverage report keep their own look.

The pages load nothing from outside the site, so the portal works offline and on a closed network. A page built on its own (`build-test-cases`, `build-bugs`) has no `portal-assets/` next to it and shows in the system's fonts.

`site.json` records the layout above as version 1. Every 1.x release publishes into a layout-1 site, so runs published earlier stay readable; a new layout would come in a major release, with `publish-run` moving an older site to it ([versions](../../docs/versions.md)).

## License

[MIT](LICENSE)
