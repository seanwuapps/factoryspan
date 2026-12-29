# Spinning Cogs wiki

**The current pilot ends at triage.** It records a ticket, checks context and risk, and produces an outcome. Acceptance leaves the target repository untouched. The [roadmap](roadmap.md) explains when source inspection and delivery enter the picture.

## Find an answer

| Question | Start here |
| --- | --- |
| What is the long-term product direction? | [Software factory management](roadmap.md#software-factory-management-product-direction) |
| Can I reuse a preset in my own software factory? | [Reusable factory presets](roadmap.md#reusable-factory-presets) |
| What is a factory, and which version did a run use? | [Factories and revisions](factories.md) |
| How do projects, repositories and factories fit together? | [Project and factory assignments](factories.md#how-are-projects-assigned-to-factories) |
| Why are my changes visible on 5173 but missing on 3491? | [Development and stable consoles](operations.md#which-console-should-i-open) |
| What ships in Docker and what lives in storage? | [Image contents and runtime data](operations.md#what-is-in-each-docker-image) |
| How do I start locally, connect a console or recover an installation? | [Operations and recovery](operations.md) |
| How do I choose a private GitHub or GitLab repository? | [Repository accounts](connectors.md#how-do-i-connect-a-private-repository) |
| Can I mix GitHub Issues, GitLab and Anthropic? | [Connectors and bindings](connectors.md) |
| Why was my webhook acknowledged without a new run? | [Intake and delivery diagnostics](intake.md) |
| What does AI triage send to the provider? Who makes the decision? | [Triage and inference](triage.md) |
| How do I choose a signed-in Codex or Claude Code CLI? | [Native CLI discovery](triage.md#native-cli-discovery) |
| When can a planning agent advance automatically, and when must a person review its plan? | [Planning and approval](roadmap.md#planning-and-approval) |
| What must be retained about every automatic or human approval? | [Decision records](assurance.md#decision-records) |
| Which actions should workers run, ask about or block? | [Factory permission management and prototype scenarios](permissions.md) |
| Will factory-initiated sessions be saved for inspection and resumption? | [Saved factory sessions](roadmap.md#saved-factory-sessions) |
| What has actually been verified with live services? | [Verification and open questions](evidence.md) |
| When will a worker read code or open a pull request? | [Roadmap and execution](roadmap.md) |
| How would an agency evaluate the proposed workflow? | [Assurance and evaluation](assurance.md) |

## Read by task

- **First test** · [Set up the organisation](operations.md#first-run) → [simulate a ticket](intake.md#what-a-simulation-proves) → [interpret the outcome](triage.md#how-a-run-ends).
- **Change an integration** · [Choose the scope](connectors.md#what-can-i-change-today) → [extend an adapter](connectors.md#adding-a-provider) → [check the evidence](evidence.md).
- **Plan the next milestone** · [Model selection gap](triage.md#why-the-same-revision-can-use-two-models) → [read-only inspection](roadmap.md#first-source-inspection) → [authority and evidence](assurance.md).

## Using this knowledge base

For questions about current behaviour, follow the citations to the [operator guide](../../README.md) or implementation. A dated trial records a particular observation. An architecture decision sets direction. The enterprise blueprint describes proposals, including a separate pilot. When they differ, [check the scope and date](evidence.md#reconciling-the-documents).

Run `pnpm run wiki:dev` to [browse the wiki locally](http://127.0.0.1:5174/). Use Ctrl+K or Cmd+K to search, or run `pnpm run wiki:search "webhook retry"` in a terminal. Ask `$cogs-wiki` to investigate a question, ingest updates or audit the docs.

[Source map](sources.md) · [Maintenance and installed tools](maintenance.md) · [Change log](log.md)
