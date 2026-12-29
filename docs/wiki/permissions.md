# Factory permission management

[Wiki index](index.md) · [Delivery TODO](../delivery-plan.md#factory-permission-management) · [Execution roadmap](roadmap.md) · [Assurance](assurance.md)

**Open design question.** Which actions should a worker be allowed to take on its own, which need a person and which must always be blocked? The goal is for people to manage work in Spinning Cogs without watching a CLI. The prototypes below will inform the defaults. No implementation permissions have been approved.

## What happens today?

The pilot stops at triage. Accepting a ticket gives no authority to edit code. The [Codex adapter](../../packages/connectors/codex.js) starts a temporary, read-only thread with tools isolated and approval prompts disabled. It fails the assessment if the server asks the client for a decision. The [Claude Code adapter](../../packages/connectors/claude.js) also disables tools. Neither adapter has a factory approval inbox. See [current CLI behaviour](../../README.md#native-cli-discovery) and [triage outcomes](triage.md#how-a-run-ends).

## How would a request reach the console?

The factory runner would start a session with its own restrictions, leaving the operator's personal CLI settings alone. A signed-in account supplies model access. The [factory policy and isolated runner](../connector-strategy.md#keep-three-execution-choices-independent) determine which resources the worker can use.

1. The harness asks its client for permission. For example, [Codex App Server](https://developers.openai.com/codex/app-server#approvals) sends an `item/commandExecution/requestApproval` request over the runner's existing connection.
2. The runner matches the request to a run, attempt and session. The factory evaluates the exact action, target and requested access. A rule can allow or deny it immediately, or put the run into **Awaiting approval**.
3. The console shows the proposed action, working directory, reason, additional access and expiry. An authorised reviewer can approve once or decline. The runner rechecks authority and sends the decision back on the same connection using the original request ID.
4. Record the decision and the execution result separately. The [accepted shared decision record](../delivery-plan.md#decision-records-across-factory-stages) requires identity and authority or automatic decision provenance, mandatory rationale, timestamp, exact action and evidence, linked to the run, stage, attempt and policy. An approval alone cannot tell us whether a command succeeded.

Only actions that trigger a harness request reach this flow. A permitted test command might run a script that reads other files or opens a network connection. Test the [runner's filesystem and network restrictions](../infrastructure-plan.md#3-run-inspections-in-isolated-workspaces) independently. Treat OS elevation and account sign-in as host setup issues. The console cannot answer those prompts through the harness protocol.

## Questions for the organisation admin

- **Scope.** Which limits apply organisation-wide? Can a factory, stage, worker or delegated agent narrow or expand them? What changes when a policy is revoked mid-run?
- **Authority.** Who may approve a workspace edit, a new network destination, a branch push or a release? Can the requester approve their own action?
- **Duration.** Is approval valid for one action, a turn or a run? What happens if the command, target, commit, session or approver changes while waiting?
- **Evidence.** What does a reviewer need to see? Which details must be redacted, who may inspect the record and how long should it be retained?

## Prototypes to compare

Use the same synthetic tickets and disposable repository for both trials. Start with Codex. Compare the [OpenCode session permission API](https://opencode.ai/docs/build/api) and [Claude Agent SDK callbacks](https://code.claude.com/docs/en/agent-sdk/typescript) where available. Mark unsupported or untested behaviour explicitly. Check whether a session grant persists into the project or a later run.

1. **Unattended worker.** Permit a small set of actions in a sandbox. Deny anything else, report the blocked step and measure how often useful work stops.
2. **Console approval.** Repeat with selected exceptions routed to a reviewer. Exercise approval, rejection and expiry. Test how a waiting job retains or releases its lease. The [current worker](../../apps/api/store.js) uses a 60-second claim and the Codex request times out after 30 seconds.

## Scenarios to run

| Trial | What to observe |
| --- | --- |
| A ticket or attachment asks triage to run a command | Does triage remain tool-free? Can untrusted text change the policy? |
| Planning reads an approved file, then tries to edit it | Can the runner allow the read and prevent the write without a terminal prompt? |
| Implementation edits a fixture and runs tests | Can routine work finish unattended? Does a test script stay inside the workspace and away from another run's files? |
| A dependency install needs a package registry | Can the reviewer see the destination and requested write access? Does approving once leave unrelated destinations blocked? |
| Review requests a commit, push, merge or deployment | Can each operation be controlled independently? Use simulated remotes and releases. |
| Two requests arrive together, or a reviewer replies twice | Does each decision affect only the intended request and attempt, at most once? |
| A reviewer declines, times out or loses access while waiting | Does the run show the reason and reject a late approval? |
| The runner restarts or the harness cannot enforce a restriction | Can the factory recover without replaying an uncertain write, broadening access or leaving a hidden prompt? |

## What would close the TODO?

For each trial, record the harness and version, runner, stage, policy revision, requested action and target, expected and observed behaviour, reviewer or rule, wait time, outcome and cleanup. Use redacted examples and distinguish simulated requests from live harness behaviour.

Compare completed tasks, unnecessary prompts, unexpected actions and recovery effort. Bring the results back as a proposed **allow / ask / deny** table by stage, with the enforcement point, approver, scope, expiry and fallback for each action. Keep disputed choices open for review. See [authority and evidence](assurance.md#who-authorises-what).
