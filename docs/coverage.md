# The coverage part

An optional API coverage report: it records every API call the tests make (through `BaseClient.onApiCall`, so it sees every call) and compares them with the project's API contracts, endpoint by endpoint. The report goes to `test-results/api-coverage/`, and with the portal one run's report is published as the latest coverage.

**It needs access.** The reporter is a private package, `@zaytsman/playwright-api-coverage`, on GitHub Packages, which the template's core loads only when it's installed (`src/api/coverage/apiCoverage.ts`). Without it, everything else works the same: the tests run, and there's no coverage report. That's also how a fork of a project with coverage runs.

## What it needs

- The API layer, and API contracts in `paths.contracts`: one Markdown file per area, in the format `paths.contractFormat` names.
- Access to the package: a token with `read:packages` for GitHub Packages on each machine that installs it, in your user's `~/.npmrc` and never in the repository, and a project `.npmrc` that maps the package's scope to GitHub Packages, with no token in it.
- The package as the project's own optional dependency (`optionalDependencies`), so an install without access goes on without it.

## Its keys

([the reference](simpright-yml.md))

- `parts.coverage`: `{ package, registry }`, the package's name with its scope and `https://npm.pkg.github.com`, the only registry the CI part installs from.
- `runs[].publishCoverage` (with the portal): the run whose report is published as the latest coverage.
- `paths.contracts`, `paths.contractFormat` and `paths.coverageSummary`; `commands.validateContracts`, `commands.diffContracts` and `commands.contractsFromOpenApi`, which the QA agents' contract commands run.

## Install and turn off

`parts.coverage` in `simpright.yml`, then `npx simpright apply`. With the CI part, it adds what the workflows need to install the package: the registry and scope of the `setup` step, `packages: read` for the job's own token, and a Dependabot registry that reads it with a `PACKAGES_READ_TOKEN` secret (a token with `read:packages`, which you add under Settings → Secrets and variables → Dependabot). Install the package yourself (`npm install --save-optional <package>`). With `parts.coverage: false`, `apply` removes those lines; uninstall the package to stop the report.

For one run, `DISABLE_API_COVERAGE=true`, or a `--reporter` on Playwright's command line, turns the report off.
