# Next phase · Repository access and execution infrastructure

**Status** — Proposed, awaiting the infrastructure phase. The [Linear intake plan](intake-plan.md) is complete through rules-based triage. Continue the [AI triage handoff](ai-inference-plan.md) for live model verification.

**First milestone** — An admin connects a shared GitHub account, creates a target project with one private test repository, assigns it a factory and runs a read-only inspection. The ticket shows the project, pinned factory revision, exact commit inspected, supporting file paths and whether the workspace was removed. No source changes or pull requests occur.

## Starting point

Follow the [connector architecture decision](connector-strategy.md) when defining repository and runner interfaces. Keep source access, model inference, coding agents and execution environments independently selectable.

Spinning Cogs already commits factory definitions to local Git repositories under `.cogs/factories/<id>`. These commits describe the workflow. The [factory generator](../packages/factory/index.js) keeps target coordinates in project versions and emits `repositories: []`. The pilot supports shared [repository account authorisation](../README.md#repository-access) and an anonymous public metadata check. The [triage worker](../apps/api/worker.js) evaluates ticket text and has no customer source checkout.

The [database schema](../packages/database/schema.js) versions project settings, intake and factory assignment. Each ticket and delivery identifies a project version. The run pins a factory revision. See [project setup and migration](../README.md#projects-and-assignments).

**Accepted architecture direction.** The [project and factory assignment decision](connector-strategy.md#projects-and-factory-assignments) establishes a first-class project with project-owned repository settings and exactly one assigned factory. Keep the project identity, factory deployment revision and inspected source commit as separate evidence. Preserve legacy ticket-only triage and historic factory/deployment configuration during migration.

## Proposed architecture

| Owner | Responsibility |
| --- | --- |
| Organisation admin | Connect a source control provider once, approve repository access, manage credentials and register trusted runners. |
| Project admin | Select the project's approved repository and source configuration, choose its single assigned factory and test access. |
| Factory admin | Define and deploy a reusable full delivery workflow, including stages, policies and source capability requirements. The pilot's single admin performs these roles. |
| Hono API and PostgreSQL | Authorise access, record versioned bindings, queue jobs and retain results. Keep these capabilities available to custom consoles via OpenAPI and the generated SDK. |
| Self-hosted runner | Claim jobs over an authenticated outbound connection, prepare one isolated workspace per attempt, inspect pinned source and return evidence. |
| Triage worker | Use permitted evidence to support a decision, flag missing access and stop at triage. |

Repository reads and runner polling should work without a new public endpoint. Keep the existing Linear webhook route and password-protected console independent of the runner.

## Implementation sequence

### 1. Prove the flow with a local fixture

Start with a temporary Git repository containing two commits and a small directory tree. Define a provider interface for listing authorised repositories, checking read access, resolving a ref to a commit and fetching that commit. Implement a fixture connector first so tests need no external account.

Add a separate inspection job linked to a run and an attempt. Record the project ID, factory ID and deployment revision, provider connection ID, stable repository ID, requested ref, resolved commit SHA, runner ID, timestamps, outcome and cleanup status. Keep the existing factory Git history intact.

**Pass when** moving the fixture branch after resolution leaves the inspected commit unchanged, and legacy runs without source access still complete ticket-only triage.

### 2. Introduce projects and version factory assignments

**Superseded proposal (retained for history).** The earlier infrastructure plan suggested multiple repositories per factory, a repository shared across several factories, repository selection under **Factory settings → Repositories**, and a new factory revision for each repository change. The [accepted project and factory assignment decision](connector-strategy.md#projects-and-factory-assignments) establishes one assigned factory per project and project-owned repository configuration.

- [x] Add first-class project storage, API and console management, including a stable project ID, one required same-organisation factory assignment and support for several projects assigned to one factory. Show the project and factory in run history. Preserve the reusable factory definition and its own deployment versions.
- [x] Move repository selection, authorised repository ID or URL and access testing into **Project settings → Source repository**. Reuse the [shared account authorisation flow](../README.md#repository-access) at organisation level. Remove target repository selection from onboarding and allow independent provider authorisation.
- [ ] Add default ref selection and recheck repository access when an inspection job starts, including after revocation.
- [ ] Resolve a project's repository configuration and assigned factory deployment when admitting a run. Persist the project ID, factory ID, factory revision and an immutable project repository/assignment snapshot or resolvable version with that run. Route each event to its intended project, keep duplicate detection scoped to the intended work, and ensure one project's repository, workspaces, evidence and sessions cannot leak into another. A factory can declare source requirements in the workflow without containing a target project's coordinates. Decide how project bindings map into the pinned [factory](../packages/factory/schemas/factory.schema.json) and [common](../packages/factory/schemas/common.schema.json) schemas at execution. Update generation and runtime parsing together and keep credentials out of Git.
- [x] Implement a backwards-compatible migration from optional per-factory/deployment repository settings and the organisation repository default. Preserve old deployment manifests, run records, original repository scope and credentials. Use explicit project association for legacy configurations and surface ambiguous mappings for review without guessing project identities or merging existing workflows. Keep previous runs inspectable, including runs created without a target repository.
- [ ] Test that two distinct projects can run the same factory revision against their respective repositories, one project cannot be assigned to two factories at once, project configuration changes do not require rewriting the shared workflow definition, and reassignment or a factory upgrade affects future runs while historical and queued work retain pinned context. Verify source access revocation prevents new reads even for older revisions, repository-free organisation onboarding works, and existing run history remains intact.

**Pass when** repository selection can be managed entirely at project level, shared provider account authorisation remains independently manageable, each project has exactly one assigned factory, multiple projects can safely reuse a factory, and every new run retains the original project, factory revision and repository scope.

### 3. Run inspections in isolated workspaces

- Add a runner package and an optional self-hosted Compose service. Start with an isolated checkout per attempt. Defer shared caches and worktrees until isolation is tested.
- Claim work with an expiring lease. Fetch only approved commits using temporary credentials. Remove credentials before inspection. Give the inspection process read-only source, bounded scratch space, CPU, memory and time limits, and no network by default.
- Keep the host Docker socket, console secrets and database credentials out of the workspace. Disable repository hooks, submodules and automatic dependency installation. Treat repository content and ticket text as untrusted input.
- Clean up after success, cancellation, failure and restart. Reject late results from expired attempts. Surface cleanup failures to the admin.

**Pass when** concurrent runs cannot read each other’s files, a stopped runner leaves recoverable work, and tests confirm no workspaces or credentials remain after cleanup.

### 4. Show evidence in triage

Start with bounded local inspection of approved paths, manifests and ownership files. Show the repository, commit, relevant paths and inspection outcome on the ticket. Label inferred impact separately from observed evidence. Keep source content out of hosted AI prompts by default. Any future external sharing needs an explicit organisation policy.

If required source is unavailable, preserve the ticket, explain the failure and route it to human review. A retry should reuse recorded SHAs. Inspecting a newer revision should create a distinct attempt. Never treat an unavailable repository as evidence of low risk.

**Pass when** an admin can trace a live Linear ticket to its project, assigned factory deployment revision, source commits, supporting evidence and decision, then repeat the inspection without writing to the repository.

## Where to make changes

- [Connectors](../packages/connectors/), [Drizzle schema](../packages/database/schema.js) and [transaction helpers](../packages/database/index.js) for identities, authorisation, job leases and evidence.
- [API contracts](../packages/contracts/index.js), [Hono routes](../apps/api/app.ts) and [React console](../apps/web/main.jsx) for setup and visibility.
- [Run transitions](../apps/api/store.js), [Compose](../compose.yaml), [pilot tests](../tests/pilot.test.js) and [recovery tests](../tests/compose.js) for integration.

Regenerate contracts with `pnpm run sdk:generate` and schema migrations with `pnpm run db:generate` as needed. Review generated SQL. Run `pnpm run check` and `pnpm run test:compose` against isolated data. Follow the [backup guide](../README.md#backup-and-recovery) before upgrading the installed pilot.

## Decisions to revisit

Confirm the first provider and private test repository, where the customer will host the runner, and how long to retain evidence. GitHub is the proposed first adapter. GitLab and Azure DevOps can follow the same interface. See the [builder](spinning-cogs-blueprint/builder.md) and [assurance](spinning-cogs-blueprint/assurance.md) notes for broader design context.

**Later phases** — This phase ends with read-only evidence for triage. The [planning and delivery TODO list](delivery-plan.md) tracks the remaining work.
