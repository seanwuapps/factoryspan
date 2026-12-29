# Verification and open questions

[Wiki index](index.md) · [Triage](triage.md) · [Roadmap](roadmap.md)

## What was verified live?

On 27 December 2026 the [native prototype](../../README.md#native-cli-discovery) ran from WSL through the signed-in Windows Codex CLI. The [isolated test](../../tests/codex.live.js) validated setup and processed sandbox run 1 at revision `306f737105cda397399a0c59fd3722b1b9704e49`. Model `gpt-6-luna` recommended acceptance and reported 646 tokens for the ticket. Mandatory review prevailed. The test exercised the worker transition function, without deploying to the installed stack or reading a target repository.

The [Linear evidence from 26 December 2026](../intake-plan.md#live-evidence) covers two passes. They exercised creation, threaded replies, label additions and events that should be ignored. Six runs reached acceptance including one pre-existing run. Five were new. Both passes used rules. They establish intake behaviour for that deployment.

The [discovery tests](../../tests/pilot.test.js) use fixtures to exercise multiple ready CLIs, selection, Claude Code assessment and a missing executable. The local scan found an older Claude Code without the required isolation flags. No live Claude Code assessment was made.

The [provider tests](../../tests/providers.test.js) exercise signed GitHub events, GitLab repository metadata and Anthropic responses with fixtures. They include a sensitive ticket for which local policy requires review. The tests do not establish live service connectivity, model quality or account permissions.

## Reconciling the documents

| Apparent conflict | How to interpret it |
| --- | --- |
| The AI handoff describes only OpenAI-compatible inference. | The [handoff](../ai-inference-plan.md#where-we-stopped) records an earlier checkpoint. The [current operator guide](../../README.md#enable-ai-triage) also covers Anthropic Messages and the Codex CLI prototype. |
| The blueprint's pilot reproduces defects, but the console ends after triage. | The [90-day evaluation](../spinning-cogs-blueprint/pilot.md) is a proposal. The [running pilot](../../README.md#intake-and-triage) stops earlier. |
| The connector example selects models per stage. | The [example](../connector-strategy.md#example-of-a-future-factory) sketches future bindings. Current inference settings are organisation-wide. |
| The infrastructure plan calls for a private repository. | The [current authorization and branch checks](../../README.md#repository-access) precede [read-only source inspection](../infrastructure-plan.md#proposed-architecture). |
| Earlier infrastructure planning allowed repositories to be selected directly by factories and shared across factories. | The [accepted project and factory assignment decision](../connector-strategy.md#projects-and-factory-assignments) supersedes the many-to-many proposal. Each project uses exactly one factory and owns its repository selection. The [pilot tests](../../tests/pilot.test.js) cover upgrades, reassignment and event replay. |

## Repeatable checks

- **Documentation** · Run `pnpm run wiki:check`. Review changed claims against sources as described in [maintenance](maintenance.md).
- **Application** · Run `pnpm run check` in the [development environment](../../README.md#developer-workflow). It includes type checking, the SDK contract check, automated tests and a console build.
- **Installation** · Use `pnpm run test:compose` for the [isolated restart and restore test](../../tests/compose.js). It exercises a separate project and test volumes.

## Verification on 27 December 2026

Three runs of the project suite each passed 26 of 27 tests. All three [wiki tests](../../tests/wiki.test.js) passed every time. The wiki check, skill validation, type checks, SDK check and standalone console build also passed.

Two intermittent failures appeared in the [pilot suite](../../tests/pilot.test.js). Deploying a second sandbox factory after removing incomplete inference settings returned HTTP 500. In a separate run the request-guard test lost its socket during demo login. The socket failure remains unexplained.

During the native Codex prototype, publishing identical factories with fixed Git timestamps reproduced identical commit IDs across separate repositories. [Deployments](../../packages/database/schema.js) require globally unique revisions. [Publication](../../packages/factory/index.js) now includes the factory ID in the commit message. The fixed-time check returned distinct revisions and all 28 tests passed in the subsequent full check.

## Open questions

1. Which provider will be approved for live intake? The isolated Codex test used synthetic input. Follow the [first live check](../ai-inference-plan.md#first-live-check) before enabling real tickets.
2. Which private repository, runner location and retention period will be approved for [the first inspection](../infrastructure-plan.md#decisions-to-revisit)?
3. Which capabilities and safeguards must the first two adapters demonstrate together? Use the [registry acceptance criteria](../connector-strategy.md#acceptance-criteria).
4. Which worker actions need human approval, and what can each harness and runner enforce? Record the [permission prototype results](permissions.md#what-would-close-the-todo) before choosing defaults.
