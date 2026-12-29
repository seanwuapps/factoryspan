# How the builder works

[Overview](README.md) · [System map](system-map.svg) · [Assurance](assurance.md) · [Pilot](pilot.md)

**Key design decision** · Compile a workflow into a bounded plan. Let agents choose how to investigate within a task. Let reviewed rules and authorised people decide which actions may follow. This makes a run explainable even when the model gives a different answer tomorrow.

## 1 · What an agency installs

| Part | Own in Spinning Cogs | Reuse in the agency |
|---|---|---|
| Authoring | Starter projects, schema, adapter SDK, linter, graph and permission diff, fixture simulator | Git, code review, package registry, configuration ownership |
| Runtime | Run state, routing, evidence requirements, deadlines and recovery | A durable workflow engine or transactional database and queue |
| Enforcement | Capability checks, command validation and receipts | Identity provider, policy engine, secrets manager, network controls |
| Execution | Typed tasks, runner interface and isolation requirements | Existing on-demand workers, isolated development environments and build services |
| Decision experience | Short review cards, accessible detail view, drill-down by run | Issue tracker, pull request, approval system, service desk and SSO |
| Assurance and learning | Evidence index, outcome attribution and replay tests | Protected object storage, records system, security logging and analytics |

**Starting topology.** Deploy one agency-controlled instance per approved trust boundary. Start with a modular application for the API, coordinator, policy client and evidence index. Use a transactional database for state, an outbox for pending commands and an object store for larger evidence. Run the credential broker under a separate identity. Put untrusted work in disposable workers behind a network policy. Preserve the existing CI/CD path. No shared cross-agency memory or mandatory vendor control plane.

If workloads span different classifications, assume separate installations until the agency authorises specific transfers. A local worker can still transmit source to a model endpoint. Draw that connection explicitly in every deployment review.

```mermaid
flowchart LR
  subgraph Gov["Agency management boundary"]
    R["Approved registry"] --> C["Coordinator"]
    C <--> D["Run state and outbox"]
    C <--> G["Policy and credential broker"]
    C --> E["Evidence index and restricted objects"]
    G --> E
    I["Identity, policy and secrets"] --> G
    E --> A["Records and security monitoring"]
  end
  subgraph Untrusted["Disposable execution boundary"]
    W["Worker with scoped files"]
  end
  subgraph Systems["Existing delivery systems"]
    T["Tracker and repository"]
    B["Build, preview and deployment"]
    M["Approved model endpoint"]
  end
  G -->|task lease| W
  W -->|proposals and tool requests| G
  G <-->|permitted context only| M
  G <-->|adapter| T
  G <-->|adapter| B
  B -->|verified observations| C
```

The diagram shows logical trust boundaries. An approved model endpoint could be hosted outside agency infrastructure. Its specific data path, operator access and retention require assessment. Identity, records and pipeline systems remain authoritative for their own decisions.

## 2 · What a team authors

A factory project includes a portable workflow definition, an agency binding file, reviewed skill directories and synthetic fixtures. The builder generates a lockfile, a graph, an effective permissions report and a signed plan. Keep the agency's mandatory policy in a separately administered source. Never load trusted workflow code or credentials from the change being evaluated.

### Example binding for the first pilot

The following YAML sketches a **Spinning Cogs overlay**, independent of any external schema. This is illustrative design syntax. The preset supplies the graph and evidence schemas. Names refer to internally approved packages.

```yaml
schema: cogs.proposal/v1
project: training-catalogue
preset: defect-reproduction@1.0.0
useCase: staff-tools-reproduction-v1
owner: training-service
policyRef: agency/assisted-delivery
bindings:
  work.read: azure-boards@1.0.0
  source.snapshot: azure-repos@1.0.0
  sandbox.run: private-runner@1.0.0
  agent.run: approved-gateway@1.0.0
  check.run: independent-test-runner@1.0.0
  decision.request: agency-inbox@1.0.0
  decision.verify: agency-inbox@1.0.0
  evidence.append: agency-evidence@1.0.0
stages:
  reproduce:
    skill: skills/reproduce/SKILL.md
    inputs: [screened-defect, source-snapshot, approved-fixture]
    outputs: [test-diff, reproduction-report]
    limits: {minutes: 12, attempts: 2, contextTokens: 16000}
  verify:
    requires: [test-diff, source-snapshot, approved-fixture]
    outputs: [independent-result]
  assess:
    requires: [reproduction-report, independent-result]
    reviewer: service-engineer
    onTimeout: escalate
    onAccept: finish
constraints:
  data: [synthetic, approved-training-source]
  repositories: [training-catalogue]
  externalWrites: [decision.request, evidence.append]
  forbidden: [source.push, pull.create, merge, deploy, flag.set]
```

Here, external writes mean persistent changes in agency systems. Test jobs can only use disposable storage. The preset sends incomplete or inconclusive attempts to a human with a receipt, bypassing the success path. New business questions go to the service owner before the engineer accepts the disposition.

A second team sets `work.read` to `github-issues@1.0.0` and `source.snapshot` to `github-repos@1.0.0`. It supplies new scoped identities and maps project IDs, revision semantics and labels. The preset and its tests stay unchanged. If a provider cannot bind a read to a stable revision, the snapshot contract fails. An approved immutable mirror could satisfy it.

### A small skill the service team can maintain

Example contents of `skills/reproduce/SKILL.md` for a training service. Review skill changes like code. The broker enforces permissions even when a skill is wrong.

> **Goal** · Reproduce the issue on the supplied revision with the smallest synthetic example.  
> **Method** · Check that baseline tests start. For month filtering, include a case on each side of the venue's month boundary. Preserve the original timestamp and named timezone.  
> **Output** · Provide the fixture, test difference, observed behaviour, expected behaviour and the source of that expectation. Separate observation from hypothesis.  
> **Stop** · If the requirement is ambiguous, name the specific question for the service owner. Report an unusable test environment separately. Never change application code during reproduction.

**Example local experience** · Proposed CLI. The first three commands require no live credentials.

```text
cogs init defect-reproduction
cogs simulate --fixture course-17
cogs simulate --fixture unknown-attachment
cogs build --profile agency-pilot
cogs explain --plan agency-pilot --action pull.create
```

```text
course-17             screened → baseline → reproduced → waiting for engineer
unknown-attachment    held at intake • model calls 0 • repository reads 0
pull.create           denied • absent from pilot grants • forbidden by preset
```

### How a definition becomes a plan

1. **Resolve.** Load the pinned preset, approved plugins and skill hashes. Record the origin of every setting. Reject unknown options, incompatible schemas and unsigned dependencies.
2. **Constrain.** Intersect allowed operations, resources and data routes across agency, service and stage. Union mandatory checks. Apply the smallest budget. Reject conflicts. A team can require extra review but cannot remove central controls.
3. **Check the graph.** Verify every required input has a producer, every path terminates or has a bounded wait, every loop has a limit and every privileged action requires its named evidence on **all** paths. Test negative branches and stale decisions.
4. **Simulate.** Use fixture adapters and recorded, sanitised responses. Produce a trace of proposed effects with no real writes, including why each was permitted, held or denied. Separately test actual models on approved evaluation data.
5. **Review and publish.** Show the change in graph, data destinations, effective permissions, expected cost and required human roles. Protect the release process. Sign the resolved plan and pin its digest on each run.
6. **Recheck at execution.** Current revocations, risk changes and tighter limits apply immediately. An expanded grant requires a new approved plan. A blocked old run needs an explicit migration or restart with a link to its predecessor.

### Where the Open Factory Spec fits

[Warp's Open Factory Spec](https://github.com/warpdotdev/open-factory-spec) describes workers, runners, skills, automations, blueprints, gates and evaluation. Its blueprint transitions can use natural language. Start by importing a **pinned, tested subset**. Preserve the original source and a mapping report.

| Input | Translation | Refuse or pause when |
|---|---|---|
| Worker, skill and runner | Task definition, approved skill hash and environment profile | An embedded script, tool or credential has no approved binding |
| Trigger and stage | Screened event and typed step with a declared output | The trigger can skip data screening or has no stable identity |
| Natural-language transition | Proposed route plus a machine-checkable condition or named human decision | A critical action relies on text alone |
| Human gate | Required role, evidence, decision scope, expiry and rejection path | The target cannot prove who approved which version |
| Evaluation | Offline fixture and outcome check | An evaluation would write to live services |

**Decision to revisit** · Try importing two real definitions before standardising a native authoring format. Keep the internal execution plan independent. Publish an explicit compatibility matrix. Never silently drop an unsupported security rule or promise round-trip compatibility before testing it.

## 3 · Plugins and adapters

A **stage** defines a task and its typed inputs and outputs. A **skill** is an organisation's versioned guidance for that task. A **check** evaluates evidence. A **renderer** formats a view. An **adapter** implements a capability against a real system. An agent is one possible worker. Only the broker can grant access to external capabilities.

| Port | Receives → returns | Candidate adapters |
|---|---|---|
| `signal.ingest`, `work.read` | Authenticated event → minimal work item, source ID and source revision | ServiceNow, Azure Boards, GitHub Issues, Linear |
| `source.snapshot`, `pull.create` | Repository and revision → snapshot, or reviewed patch → draft pull request | Azure Repos, GitHub, GitLab |
| `sandbox.run`, `agent.run` | Task, authorised context and budget → proposal, evidence references and cost | Private compute, supported CLI, approved API, human handoff |
| `check.run`, `preview.create` | Candidate digest → trusted results, restricted preview and expiry | Existing CI, test and security services |
| `decision.request`, `decision.verify` | Question and subject digest → verified identity, role, decision and scope | Existing approval service or authenticated review page |
| `deploy`, `flag.set`, `observe.read` | Approved digest and target → deployment, exposure and health observations | Release pipeline, feature flag system, monitoring |
| `evidence.append`, `record.export` | Classified facts and references → durable receipt and records acknowledgement | Protected store, records service |
| `knowledge.read`, `usage.record` | Authorised query → cited material, or metered activity → cost entry | Git docs, approved search index, finance system |

Keep read, write, approve, merge and release capabilities distinct, even when a single vendor supplies them all. Native branch, build and environment protections still apply.

### Minimal adapter contract

```ts
type Invocation<T> = {
  actionId: string         // stable across transport retries
  runId: string
  planDigest: string
  subjectDigest: string    // exact object or command being acted on
  expectedRevision: string
  deadline: string
  input: T
}
type Result<T> =
  | { state: "confirmed", value: T, externalRef: string, evidenceRef: string }
  | { state: "rejected", code: string, retryable: boolean }
  | { state: "unknown", correlationRef: string }

interface Adapter<I, O> {
  describe(): Manifest
  simulate(request: Invocation<I>, fixture: Fixture): Result<O>
  execute(request: Invocation<I>, lease: ScopedLease): Promise<Result<O>>
  reconcile(actionId: string, lease: ReadLease): Promise<Result<O>>
}
```

This is interface notation. A manifest declares API version, verbs, schemas, data destinations, authentication modes, expected side effects, cancellation, revision checks, idempotency and reconciliation support. The broker checks it against an approved registry and enforces restrictions independently. Run third-party code out of process. Supply only the short-lived access needed for this call.

**Conformance tests** · The same suite runs against every implementation of a capability. Cover field mapping, invalid signatures, permission denial, stale revisions, cancellation, timeouts, retry limits, a lost response after success, and missing audit fields. Inability to reconcile an uncertain write means stop for a human. A provider-specific feature must be declared and checked before the workflow is installed.

## 4 · One run under failure

```mermaid
sequenceDiagram
  participant T as Tracker
  participant C as Coordinator
  participant P as Broker
  participant W as Worker
  participant V as Independent checks
  participant H as Reviewer
  T->>C: Verified event and screened reference
  C->>C: Deduplicate and pin plan
  C->>P: Request scoped reproduction
  P->>W: Lease, inputs and limits
  W-->>P: Test proposal and report
  P->>V: Run example against clean baseline
  V-->>C: Observed result with revision
  C->>H: Request decision on exact evidence
  alt Evidence changed or decision expired
    H-->>C: Previous decision
    C->>C: Invalidate and request fresh review
  else Current decision from authorised reviewer
    H-->>C: Accept or return with reason
    C->>C: Record outcome and end pilot run
  end
```

The coordinator records transitions and intended commands in one transaction. A dispatcher delivers commands at least once. Treat external effects as uncertain until confirmed. Keep a stable action ID for the same logical operation and separate attempt IDs for every execution.

| Failure | Required behaviour |
|---|---|
| Duplicate or out-of-order webhook | Deduplicate by source, tenant and event ID. Check current revision before advancing. Reconcile missing events |
| Worker disappears | Expire the lease, reject late results, destroy the workspace and record a failed attempt. Retry only within budget |
| Provider accepted a request but the response was lost | Look up the effect by correlation ID before retrying. If unresolved, mark **unknown** and request reconciliation |
| Build or reviewer changes mid-run | Bind decisions to subject, action, target, evidence and expiry. Recheck identity and authority at use. Pause if stale |
| Evidence store or policy service unavailable | Hold privileged operations. Reconcile any in-flight effect on recovery. Never infer success from a timeout |
| Rollback requested | Run a separately authorised recovery procedure. Record the result. Irreversible data changes require a tested repair plan before release |

A run can be **held**, **waiting**, **running**, **reconciling**, **completed**, **declined**, **failed** or **cancelled**. Each nonterminal state needs an owner, deadline and next action. Restoring a process reconstructs decisions from stored facts. It must never replay external writes or assume a second model generation will match the first.

## 5 · What to build first

Build the simulator, capability checks, two interchangeable work readers (one fixture, one real), one isolated runner, one independent verifier, one decision card and one exportable receipt. Use a second real tracker as a portability test before marketing broad compatibility.

**Defer** a visual workflow editor, native issue tracking, a model marketplace, automatic production changes and shared long-term agent memory. A graph generated from the same compiled plan is more useful initially because it shows the actual rules.

[Next · What an assurance reviewer should be able to verify](assurance.md)
