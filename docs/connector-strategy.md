# Connector architecture decision

**Accepted direction · Implementation is incremental**

Spinning Cogs will use a central connector registry. Workflows declare **what they need to do**. Administrators choose which approved connections can perform each operation. A team should be able to move from Linear to Jira without rewriting its workflow, changing its code host or weakening its approval rules.

## What works today

The [adapter guide](providers.md) covers the current provider registries. The pilot stops at triage. It has no general connection registry or stage overrides yet.

| Area | Current scope |
| --- | --- |
| Intake | Project-owned Linear or GitHub Issues connections and a unique live source per project. Sandbox events are simulated. |
| Code hosting | Optional project repository with public metadata checks or shared GitHub App and GitLab OAuth access. Factory definitions have their own local Git history. |
| AI inference | Organisation-wide OpenAI-compatible or Anthropic Messages settings. Local rules work without a model. |
| Runtime logging | Installation-wide console, JSON streams or JSON Lines file. |
| Identity, secrets and decisions | Local or Supabase admin sign-in, an internal credential vault and human review in the console. |
| State and evidence | PostgreSQL holds scheduled work, run history and delivery records. |

## Projects and factory assignments

**Accepted architecture decision (2026-12-28). Project ownership and assignment implemented for intake and triage.** A target software project is a first-class organisation resource with a stable identity and its own repository selection and configuration. Each project has exactly one assigned factory at any given time. A factory is a reusable definition of the full delivery workflow and can serve multiple projects. A factory may exist before a project is assigned to it.

| Resource | Responsibility |
| --- | --- |
| Organisation | Shared provider account authorisations and credentials, approved connections, policy and runner infrastructure. |
| Project | Target software project identity, ticket intake and triggers, code repository selection and configuration, and the assignment to exactly one factory. |
| Factory | Versioned, reusable workflow, stage definitions, transitions, model/harness choices and review policy. Feature development, defect resolution and release use stages or paths through this complete workflow. |
| Run | Work for one project under its assigned factory. Retains the project identity and the factory identity and deployment revision resolved when the run starts, with source configuration, policy and other input evidence as applicable. |

Repository selection and ticket intake belong in project-specific settings. An organisation can still authorise GitHub, GitLab and other shared provider accounts centrally or during connection management, and projects can select repositories through those authorised connections. The workflow can declare required source capabilities and access scope. At execution, resolve those capabilities against the project's selected repository and current permissions.

A project can be reassigned to another factory and a factory can deploy a new revision. Subsequent runs use the applicable assignment and revision. Existing runs, queued attempts and evidence retain their original project, factory and revision association, with authorised resources resolved from their recorded context. Revalidate access and permissions at execution. A reassignment, repository configuration change or factory redeployment must never rewrite completed run history or grant access to the repositories of another project.

This decision supersedes the earlier many-to-many proposal for intersecting projects and factories, including the [infrastructure proposal to select repositories directly per factory](infrastructure-plan.md#2-introduce-projects-and-version-factory-assignments). Repository count within an individual project is a separate design question. Workflows remain reusable without carrying project-specific repository settings.

The [infrastructure implementation checklist](infrastructure-plan.md#2-introduce-projects-and-version-factory-assignments) describes the migration, API, UI and run-history changes. The [operator guide](../README.md#projects-and-assignments) describes project creation, migration and routing conflicts. Source inspection remains future work.

## How selection will work

1. **Register a connector.** Give the adapter a stable ID and version. Declare supported operations, configuration schema, authentication methods, required permissions, connection test and health check. Keep provider-specific requests, signatures and response mapping inside the adapter.
2. **Configure a connection once.** An organisation admin chooses an adapter and authorises a specific account, workspace or resource scope. Store a credential reference and expose only safe metadata. Allow multiple connections to the same provider.
3. **Bind capabilities independently.** Set organisation connection defaults, select workflow connections per factory and allow a stage override where policy permits it. Resolve the most specific permitted selection first. Resolve project-specific source resources from the assigned project configuration. Installation services such as the runtime logger and database can remain installation-wide.
4. **Validate before deployment.** Show the resolved connections and permissions. Reject missing capabilities, unsupported safeguards and unauthorised overrides. An optional capability can be omitted when the workflow defines how to proceed without it.
5. **Preserve the decision.** Record project and factory identity, factory revision, connection IDs, adapter versions and resource scope with the run. Keep secrets out of generated source, logs and evidence. Check current permissions at execution so rotation and revocation still take effect. Changing defaults should leave existing deployments intact.

One GitHub connection could support issue intake, repository reads, pull requests, builds and package storage. A project that selects it for issue intake receives only the permissions needed for that role. Reading source, pushing a branch, merging and deploying are separate operations.

### Keep three execution choices independent

| Choice | Responsibility | Example |
| --- | --- | --- |
| AI inference | Produce a model response using the permitted inputs | Anthropic Messages |
| Coding agent | Coordinate coding tools and propose a change | OpenCode |
| Execution environment | Supply an isolated workspace, limits and cleanup | A self-hosted Docker runner |

Check compatibility when an agent depends on a particular model protocol or runtime. Report the requirement before the run starts.

### Example of a future factory

This is an illustrative extension of the [builder blueprint](spinning-cogs-blueprint/builder.md). Values are organisation connection IDs. The source connection supplies a capability for the assigned project's repository. Project-specific repository coordinates belong in project settings. The current pilot does not parse this YAML.

```yaml
bindings:
  work.read: jira-product
  source.snapshot: gitlab-engineering
  model.infer: anthropic-team
  agent.run: opencode
  sandbox.run: docker-private
  knowledge.read: confluence-product
  notification.send: teams-delivery
  decision.request: servicenow-approvals
  decision.verify: servicenow-approvals
  check.run: jenkins-ci
  evidence.append: minio-evidence
stages:
  triage:
    bindings:
      model.infer: internal-model-gateway
```

Here triage uses the internal gateway. Other stages inherit the factory model. Teams carries notifications while ServiceNow verifies the approval. A delivered notification alone cannot authorise a change.

## Implementation priorities

| Phase | Connector work |
| --- | --- |
| 1. Foundation | Define the registry and shared capability tests. Adapt current providers incrementally. Prioritise identity and SSO, secrets management, notifications, knowledge sources and human approvals. |
| 2. [Infrastructure](infrastructure-plan.md) | Authorise private repository reads, pin source revisions, introduce isolated runners, separate agent execution from inference and retain artifacts and evidence. Start with read-only inspection. |
| 3. [Implementation and validation](delivery-plan.md) | Add branch and pull request operations, CI, independent testing, code quality, security scanning and package registries. |
| 4. Delivery and operations | Add previews, deployment, rollback, feature flags, monitoring and incident management. Keep merge, release and exposure decisions separate. |
| 5. Enterprise integrations | Integrate external policy engines, audit and records systems, AI gateways, usage metering and cost controls. Apply required safeguards from the first phase that needs them. |

Consider database and queue alternatives, vector search, design tools and general tool integrations such as MCP, REST and webhooks as workflows require them. Keep these optional so a basic installation can run with local rules and PostgreSQL.

## Acceptance criteria

- Run the same workflow with two providers for a capability and compare normalised results, policy decisions and evidence. Include a mixed-provider run.
- Change one binding and verify the other selections and permissions stay unchanged. Test organisation defaults, factory selections, permitted stage overrides and denied overrides.
- Exercise invalid credentials, missing permissions, revocation, timeouts, duplicate deliveries and provider downtime. Reconcile uncertain writes before retrying or ask a human when reconciliation is impossible.
- Verify that older deployments retain their original bindings and that no secret appears in a generated file, API response, log or test fixture.
