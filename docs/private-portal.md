# The portal without GitHub Pages

The portal doesn't need GitHub Pages. Every run publishes it to the repository's `gh-pages` branch, as a plain folder of files: you can open it on your machine, or serve it from your own hosting. For a private repository, or for reports you don't want on a public address.

## What GitHub Pages offers a private repository

- **The plan:** Pages for a private repository needs GitHub Pro, Team or Enterprise ([GitHub's plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans)).
- **Who can see the site:** everyone on the internet, reports included, also when the repository is private. Only an organization on GitHub Enterprise Cloud can [limit it](https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/about-privately-published-github-pages-sites) to people who can read the repository.

To leave Pages off, do nothing: the test runs publish to the branch either way.

## On your machine

In a clone of the project:

```bash
npm run portal:open
```

It fetches the newest portal, serves it on http://127.0.0.1:4173/, only to your machine, and opens it in your browser. Ctrl+C stops it; run it again for a newer one.

- **Who can:** anyone who can read the repository. It uses your own git access, so there's no token to set up.
- **On disk:** nothing but what git fetches. The files are served from the branch, with no copy of the site in your project.
- **Offline:** it shows the portal as last fetched, and says so. The portal's pages load nothing from outside the site, the charts and the fonts included.
- `npm run portal:open -- --port 8080` takes another port, and `-- --no-open` only prints the address.

`npm run portal:open` comes with the portal part (`simpright apply` writes it). Without it: `npx simpright-portal open`.

## On your own hosting

Any web server that serves files will do, at the root of a site or in a subfolder. Put your own access control in front of it: the portal has none. There are two ways to get the files there.

**The server pulls them.** Once, with a key that can read the repository:

```bash
git clone --branch gh-pages --single-branch <the repository's URL> portal
```

Then on a timer:

```bash
git -C portal fetch origin gh-pages && git -C portal reset --hard FETCH_HEAD
```

Not `git pull`: the monthly squash rewrites the branch's history. Keep the server from serving the `.git` folder.

**A workflow sends them.** It can't start from the push to `gh-pages`, because a push with the workflow's own token [starts no other workflow](https://docs.github.com/en/actions/concepts/security/github_token). It starts when a workflow that publishes has finished:

```yaml
# .github/workflows/deploy-portal.yml
name: Deploy portal

on:
  workflow_run:
    # The workflows that publish, by their name: one per test run, and the pages.
    workflows: [UI regression test run, API regression test run, Smoke test run, Publish Test Cases]
    types: [completed]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: deploy-portal
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - name: Checkout the portal
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          ref: gh-pages
          path: portal
          persist-credentials: false

      - name: Deploy it
        run: echo "Copy portal/ to your hosting here, without portal/.git"
```

The file is yours: `simpright apply` doesn't write it or change it. It has to be on the default branch to start. A run with failed tests publishes too, so the deploy doesn't look at the result.

## What doesn't work

- **Opening `index.html` from a folder** (`file://`): the browser blocks the dashboard from reading its data, so it stays empty. `npx simpright-portal preview --site <folder>` serves a folder.
- **Keeping the portal on the default branch,** in a `portal` folder: every run would commit its whole report there, and every clone would carry them all.
