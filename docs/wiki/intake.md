# Intake and delivery diagnostics

[Wiki index](index.md) · [Triage](triage.md) · [Verification](evidence.md)

**Current pilot.** A successful webhook response means the system recorded a delivery. A later worker step creates a run only for a new matching event. Start in **Connection → Webhook deliveries** and inspect the status and reason.

## Provider differences

| | Linear | GitHub Issues |
| --- | --- | --- |
| Scope | Workspace and team IDs | Signed repository name matching `owner/repository` |
| Route | `/hooks/linear/<project-id>` | `/hooks/github/<project-id>` |
| Authentication | Signing secret and signed timestamp within 60 seconds. Read key for team and parent lookups. | SHA-256 webhook signature with a separate secret. No API token required. |
| Triggers | Issue creation, threaded reply, selected label added | Issue opened or selected label added |
| Common ignored event | Top-level comment or edit retaining a label | Ping, pull request, comment or different label |

Each live source routes to one project. Conflicting migrated sources pause until an admin selects a different source or switches the extra projects to sandbox. Delivery IDs and event IDs are deduplicated within a project.

Use the [Linear setup](../../README.md#connect-a-real-linear-team) or [GitHub setup](../../README.md#connect-github-issues). Preserve raw bytes and provider headers at the proxy. Check the [Linear adapter](../../packages/connectors/linear.js) and [GitHub adapter](../../packages/connectors/github-issues.js) for exact filtering.

## Why did I get zero or two runs?

- **Ignored** means the signed event failed a filter. The last verified time can advance even when nothing starts.
- **Queued or processing** means the worker still has work to do. Check [worker health](operations.md#where-to-look-when-work-stops).
- **Duplicate** may point to an existing run. A repeated delivery ID increments a counter. A new delivery ID for the same event does not create another run.
- **Two runs on one issue** can be correct. Creation and a later matching label addition are separate events. Use **Group by ticket** to see the history together.

For a failed Linear parent lookup, the worker retries after 5 and 30 seconds. After three attempts, fix the connection or parent access and use **Retry delivery**. Processing retains the original project version, credentials and factory revision. See [delivery reliability](../intake-plan.md#delivery-reliability) and [retry instructions](../../README.md#inspect-and-retry-deliveries).

## What a simulation proves

**Test run** inserts a ticket directly using the first selected trigger. It exercises the worker and policy. It skips the public route, signature and provider lookup. A sandbox still sends ticket fields to the active organisation model. See [what leaves the system](triage.md#what-is-sent-to-a-model).
