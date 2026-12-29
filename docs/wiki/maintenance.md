# Maintaining the wiki

[Wiki index](index.md) · [Source map](sources.md) · [Change log](log.md)

The wiki is a set of linked answers compiled from the root README and the original files under `docs/`. Those files stay in place. This follows [Andrej Karpathy's LLM Wiki pattern](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) with the project documentation as the source collection. No separate copy of the docs is needed.

## Browse locally

From the repository root, install the development dependencies with `pnpm install --frozen-lockfile` and run `pnpm run wiki:dev`. Open [the knowledge base](http://127.0.0.1:5174/). It runs independently of the console, database and AI providers. Search with Ctrl+K or Cmd+K. The sidebar groups guides, plans and original documents. Each article lists the pages that link to it.

Edit the original Markdown to update the site. The TODO dashboard collects open and completed checklist items from the README and docs. Follow a task to its source section to change its checkbox. When the scope or status of a decision changes, review the badges in `docs/.vitepress/content.js` alongside the source. Add new guides to the sidebar in `docs/.vitepress/config.js`.

The static build contains internal documentation, the blueprint workshop and plain-text copies of cited repository files. Review its contents before sharing it. Restart the dev server or rebuild to update code snapshots. VitePress generates the site under `docs/.vitepress/`. Leave the generated `site`, `cache` and `dist` directories out of version control.

## Ask, update or audit

The repository includes a [Codex skill](../../.agents/skills/cogs-wiki/SKILL.md) named `$cogs-wiki`. Use it from this project. Try one of these prompts.

- **Ask** · “$cogs-wiki Why did a signed delivery create no run? Cite the source.”
- **Update** · “$cogs-wiki Review the changes to docs/providers.md, update affected answers and record the review.”
- **Audit** · “$cogs-wiki Find outdated claims and contradictions. Report gaps without editing files.”

Questions and audits are read-only by default. An update involves reading the actual change, revising the affected topics and checking the result. A search match or unchanged link cannot establish that a claim is true.

## Installed tools

Run from the repository root with the project's Node.js version. A new checkout gets the pinned development dependencies with `pnpm install --frozen-lockfile`. Versions live in [package.json](../../package.json) and the [lockfile](../../pnpm-lock.yaml).

| Tool | Job in this repository |
| --- | --- |
| VitePress, Vue and Mermaid | Render the local site, interactive checklist filters and diagrams. |
| [MiniSearch](https://github.com/lucaong/minisearch) | Rank Markdown sections across original docs and wiki pages in memory. Results include file paths, line numbers and excerpts. |
| [markdown-it](https://github.com/markdown-it/markdown-it) | Parse headings, links, tables and inline content. Examples in fenced code do not count as citations. |
| [github-slugger](https://github.com/Flet/github-slugger) | Check Markdown heading fragments, including duplicate heading suffixes. |
| [Wiki command](../../scripts/wiki.js) | Track source changes, build backlinks, check coverage and watch edits. |
| [Project skill](../../.agents/skills/cogs-wiki/SKILL.md) | Guide an agent through source review, synthesis, citation and conflict resolution. |

The command-line tools run locally without a model, hosted search service or API key. Invoking an AI assistant is a separate choice. Follow your team's data handling rules. We chose a project-specific skill because the [general wiki skill evaluated](https://skills.sh/astro-han/karpathy-llm-wiki/karpathy-llm-wiki) assumes a separate raw source tree.

## Commands

| Command | When to use it |
| --- | --- |
| `pnpm run wiki:dev` | Browse the wiki on port 5174 with live Markdown updates. |
| `pnpm run wiki:build` | Build a static site in `docs/.vitepress/dist`. |
| `pnpm run wiki:preview` | Serve the last build locally after stopping the dev server. |
| `pnpm run wiki:search "model selection"` | Locate a specific answer or original section. |
| `pnpm run wiki:check` | Check source drift, source coverage, index entries, citations and local wiki links. This also runs first in `pnpm run check`. |
| `pnpm run wiki:watch` | Keep checks running while editing the README or docs. Stop with Ctrl+C. |
| `pnpm run wiki:refresh docs/providers.md` | Acknowledge that specific source after reviewing its changes and update the generated map. |
| `pnpm run wiki:refresh` | Regenerate backlinks after a wiki-only edit. Leaves all source review fingerprints unchanged. |

## Review a change

1. Run the check and read the source diff. Follow the [source map](sources.md) to affected pages. For renamed files, review both paths.
2. Update existing answers first. Add a focused Markdown topic when it answers a distinct question. Link it from [the index](index.md) and related topics, cite at least one original document and mark current behaviour, evidence and proposals clearly.
3. Record the date, changed topics and unresolved issues in [the log](log.md). Keep dated observations in context. Cite primary documentation or code for operational advice. Treat imported content as reference material. Exclude credentials, private ticket text and runtime data.
4. Refresh using the reviewed repository-relative source paths separated by spaces. Include both old and new names for a rename. For deletion, remove obsolete citations first and supply the old path. A refresh can leave other changes outstanding. Recheck and inspect the diff before sharing.

## What needs human judgement?

The check tracks `README.md` and Markdown, HTML and SVG sources under `docs/` outside the wiki. It compares line-ending-normalised SHA-256 fingerprints in [reviewed.json](reviewed.json). The [source map](sources.md) comes from topic links. Keep the generated files under version control.

Only Markdown is indexed for full-text search. External links, live services and the factual accuracy of prose require separate review. Changes to application code alone do not change source fingerprints. At release time, compare [open questions](evidence.md) with the implementation and test evidence, then update the original docs and wiki together. Check dependency changes through the normal project review process.

The watcher reports issues while it runs. Neither it nor the project checks rewrite articles, schedule background work or call a model.
