# The wiki part

A folder of Markdown pages in the project, published to the repository's GitHub wiki. The pages are reviewed and versioned with the code, and the wiki is their copy: edit them in the folder, never on the web.

## What it needs

- The CI part (`parts.ci`): the publishing is a workflow it writes ([the CI part](../actions)).
- The repository's wiki, turned on, with its first page made on the web: GitHub creates the wiki's git repository only then. On the repository's Wiki tab, "Create the first page", any text, Save; the first publish replaces it. A private repository needs a paid plan for a wiki.
- A folder for the pages, `paths.wiki` (`docs/wiki` by default).

## Its keys

`parts.wiki` and `paths.wiki` ([the reference](simpright-yml.md)). With the portal, `parts.wiki` also puts a Wiki link on the portal's pages.

## Install and turn off

`parts.wiki: true` and `paths.wiki` in `simpright.yml`, then `npx simpright apply`. It writes `.github/workflows/publish-wiki.yml`, which runs the kit's [`publish-wiki`](../actions/publish-wiki/action.yml) action on pushes to the default branch that change the folder, and on a start by hand. `/simpright-setup` writes the first page, `Home.md`. With `parts.wiki: false`, `apply` removes the workflow; the wiki stays as it is.

## What publishing does

- The wiki becomes a copy of the folder's pages, compared by content: a page added, changed or removed in the folder is added, changed or removed in the wiki. A page edited on the web is replaced at the next publish.
- A folder with no page (`*.md`) yet leaves the wiki as it is, and a `.gitkeep` is never copied.
- GitHub's conventions for a wiki hold: `Home.md` is the start page, `_Sidebar.md` the sidebar, and a link to another page names it without `.md` (`[Setup](Setup)`). A link into the repository needs its full URL.
