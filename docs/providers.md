# Extending integrations

The [connector architecture decision](connector-strategy.md) describes how these adapters will fit into a shared registry. This guide covers the current implementation.

Provider selection uses explicit registries. IDs in [provider metadata](../packages/contracts/providers.js) are persisted values. Keep them stable. The web console, API schemas and factory generator share this browser-safe module. Keep secrets and network code in [connectors](../packages/connectors).

## Intake

Add display and scope fields, supported trigger names, header names and a trigger filter to `intakes`. Implement a module alongside [GitHub Issues](../packages/connectors/github-issues.js) and [Linear](../packages/connectors/linear.js), then register it in [intake.js](../packages/connectors/intake.js).

- `scope(value)` validates and normalises the source. The API field `teamKey` holds this value for compatibility.
- `route(config)` returns a stable normalised scope for a connected live project. Include all provider identifiers needed to distinguish sources. The store checks for conflicts across projects.
- `connect(key, config)` returns public connection metadata. Keep credentials out of this result. For webhook-only providers, validate the scope and return an empty object.
- `receive(raw, headers, secret, config)` authenticates raw bytes before parsing, checks the signed scope and filters events. Return `sameWorkspace`, an optional `event`, and either a safe ignore `reason` or a minimal `request` with `event`, stable `eventId`, `source` and ticket fields. Do not spread the upstream payload into the ticket.
- `resolve(request, config, credentials)` runs after a worker claims the encrypted delivery. Return a completed request with identifier, title, description and optional comment, or an ignore reason. Call the credential accessor only when a lookup is needed. Use the pinned project version for routing.

The API and worker use the same registry. The provider controls the webhook path, signature scheme and delivery encryption scope. Project settings supply the trigger filters. Add provider-specific setup guidance to the console. A new event kind also needs a display name and normalisation logic.

## Code hosting

Add the host to `codeHosts` and implement its fixed metadata endpoint, path extraction and namespace rules in [repositories.js](../packages/connectors/repositories.js). Implement authorization, refresh, revocation, authorized listing and default-branch verification in [repository-providers.js](../packages/connectors/repository-providers.js). The [account service](../apps/api/repository-access.js) holds encrypted credentials per host. Keep callback state single-use and session-bound. The optional public check returns `defaultBranch`. An authorized binding includes the host, owner, name and immutable provider ID. Check the ID and path against current permissions when saving a project. Persist the ID in its versioned repository settings. Never send intake credentials to a code host. Keep source access separate from the local Git repository that versions factory definitions.

## Logging

Register a sink in [logging.js](../packages/connectors/logging.js). The runtime injects the selected logger into the API, worker and database. Accept the normalised level, timestamp, application message and optional error code. Exclude request bodies, exceptions and credentials. Update the environment example for new settings.

## Inference

Add public metadata to `inferenceProviders`. Register an implementation in [inference.js](../packages/connectors/inference.js). Hosted adapters use the supplied transport and validated URL. Return parsed `output` and optional token `total`. The shared wrapper limits ticket fields, validates the assessment and sanitises errors. The worker retains final authority over risk and human review.

Register a native CLI in [harness metadata](../packages/contracts/providers.js) and the [discovery and dispatch code](../packages/connectors/harnesses.js). Check capabilities and sign-in without sending a prompt. Keep the worker bound to the selected ID, including when a CLI disappears. [Codex](../packages/connectors/codex.js) uses a tool-free app-server thread. [Claude Code](../packages/connectors/claude.js) accepts the ticket on stdin in print mode. The executable is a host setting. Keep commands, executable paths, credentials, work directories and tool permissions out of inference requests. The [live prototype](../tests/codex.live.js) is opt-in and uses a real subscription. See [native setup](../README.md#native-cli-discovery).

### Reusing native settings for a factory step

Use the [`harnessSelection` schema](../packages/contracts/index.js) for a step’s `harness`, `model` and optional `thinkingLevel`. Keep the step’s prompt, output schema and enablement separate. Share one [`useHarnessCatalog` result](../apps/web/HarnessPicker.jsx) across the form. For each step, call [`resolveSelection(catalog.harnesses, value)`](../apps/web/harness-selection.js) and pass that result, the catalog and the step’s change handler to `HarnessPicker`. Persist the resolved `value` when `valid` is true.

On the server, use `requireHarness(selection)` to validate without a prompt or `runHarness(selection, task)` to validate and run. [Codex model discovery](https://developers.openai.com/codex/app-server/#models) and [Claude Code model metadata](https://code.claude.com/docs/en/agent-sdk/typescript#modelinfo) supply the options. Only expose fields from the [normalised catalog](../packages/connectors/catalog.js). Omitting the thinking level leaves effort to the CLI. The pilot currently stores one selection for organisation triage.

## Verification

Extend [provider tests](../tests/providers.test.js) with deterministic fixtures, including failures and mixed-provider configurations. Run `pnpm run sdk:generate`, `pnpm run check` and, for installation changes, `pnpm run test:compose`.
