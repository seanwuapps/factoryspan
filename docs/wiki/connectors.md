# Connectors and bindings

[Wiki index](index.md) · [Factories](factories.md) · [Execution roadmap](roadmap.md)

**Current pilot.** GitHub Issues can feed a factory whose project is on GitLab. The organisation can use Anthropic for triage and the installation can send JSON logs to stdout. Each choice serves a different purpose.

## What can I change today?

| Selection | Scope | Effect of changing it |
| --- | --- | --- |
| Linear or GitHub Issues | Project | Set the provider, source, mode, credentials and triggers in project settings. Changing live sources requires new credentials. Queued deliveries retain their original source. |
| GitHub or GitLab | Shared account per host, optional repository per project | Choose an authorized repository or enter a public Git remote URL. Save the project to change the selection. |
| Native Codex or Claude Code, OpenAI-compatible or Anthropic Messages | Organisation | Future assessments, including reruns and sandbox tests, use the current settings. |
| Console, structured JSON or file | Installation | Change `COGS_LOG_PROVIDER` to `console`, `json` or `file` and restart the services. File output goes to `.cogs/logs/runtime.jsonl` on the installed stack and `.cogs/dev/logs/runtime.jsonl` in [development](operations.md#which-console-should-i-open). |

See [integration selection](../../README.md#select-integrations), [provider metadata](../../packages/contracts/providers.js) and [AI data boundaries](triage.md). A GitHub Issues webhook needs its own secret even if the selected code host is also GitHub.

## How do I connect a private repository?

Follow [Repository access](../../README.md#repository-access) to register a GitHub App or GitLab OAuth application and configure the API. Approve access in the account window. On GitHub, install the app for selected repositories and refresh. Choose the repository and test its default branch. Reconnecting or disconnecting affects all projects using that host's account. Saving a project rechecks its selected repository. Triage does not read source files.

## Where do I select a repository?

In **Project settings → Source repository**, select the target and test access. **Organisation → Repository accounts** manages shared authorisation. You can finish onboarding without selecting a repository. See [project and factory assignments](../connector-strategy.md#projects-and-factory-assignments) and the [implementation checklist](../infrastructure-plan.md#2-introduce-projects-and-version-factory-assignments).

## What the registry decision commits us to

**Accepted direction.** A capability describes an operation. An adapter implements it. A connection identifies an authorised account and scope. A binding chooses which connection supplies a capability. The future registry will resolve permitted stage choices over factory choices over organisation defaults. Installation services may stay global.

For example, an integration capable of reading issues and merging code should receive only issue access for intake. The deployment should reject missing safeguards, record the selected versions and recheck current permissions when work runs. The [decision and example](../connector-strategy.md#how-selection-will-work) and [builder contract](../spinning-cogs-blueprint/builder.md#minimal-adapter-contract) describe the target. Named connections and stage overrides remain future work.

## Adding a provider

The [native settings guide](../providers.md#reusing-native-settings-for-a-factory-step) explains how to share CLI discovery across several pickers while keeping each harness, model and thinking level selection independent.

Follow the [adapter guide](../providers.md). Add public metadata, implement server-side operations, update the appropriate registry and test both failure and mixed-provider cases. For intake, verify raw bytes before parsing and defer network lookups to the worker. For inference, keep the shared ticket allowlist and local response validation. Regenerate SDK contracts when the API changes. Use the [verification checklist](evidence.md#repeatable-checks) before claiming support.
