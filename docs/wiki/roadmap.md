# Roadmap and execution

[Wiki index](index.md) · [Connector decision](connectors.md) · [Assurance](assurance.md)

**Current boundary.** An accepted ticket stops at triage. Planning, patching, builds, pull requests and releases are future phases. The [delivery plan](../delivery-plan.md) tracks them separately.

## Software factory management product direction

**Accepted direction, implementation pending.** Spinning Cogs will be an open-source software factory management tool built around the Open Factory Spec. Users will import existing YAML definitions, visualize their factories, edit them graphically and connect coding harnesses, GitHub, GitLab and other factory services through extensible connectors. See the [product direction](../product-direction.md) and [connector architecture](../connector-strategy.md).

## Reusable factory presets

**Accepted direction, implementation pending.** Publish reusable, versioned presets that teams can add to their Open Factory Spec factories from Spinning Cogs or other compatible tools. The benchmarking preset is an example, combining reusable scoring components with templates for test cases and model/harness comparisons. See the [preset library direction](../product-direction.md#reusable-factory-presets-and-templates) for how native shared imports and template files can work together.

## Projects before source inspection

**Current pilot.** Each target project has one reusable factory and its own repository configuration. Source inspection remains future work. The [project and factory implementation checklist](../infrastructure-plan.md#2-introduce-projects-and-version-factory-assignments) covers the migration, independent project setup and safe reuse of one factory across several projects. See [how projects are assigned](factories.md#how-are-projects-assigned-to-factories).

## First source inspection

The [infrastructure proposal](../infrastructure-plan.md#implementation-sequence) starts with a local repository fixture and two commits. Resolve a branch once, move it, and demonstrate that inspection still uses the original commit. Legacy work without source access should continue to triage from ticket text.

For a later private project, the admin would approve repository access and a runner. Each attempt would record the project identity, assigned factory and revision, repository identity, requested ref, resolved commit, runner, result and cleanup. A worker should be able to explain which files informed the decision. Missing required evidence should route the request to review.

## What the runner would do

A self-hosted runner would claim an expiring job, fetch only the authorised revision with temporary credentials and pass read-only files into a disposable workspace. The inspection would have resource limits and restricted networking. It must report cleanup even after failure. Sending source to a model requires a separate decision. See [proposed isolation](../infrastructure-plan.md#3-run-inspections-in-isolated-workspaces).

## What follows inspection?

Before enabling implementation workers, the [permission management TODO](../delivery-plan.md#factory-permission-management) calls for comparing unattended work with console approvals. The [prototype scenarios](permissions.md#scenarios-to-run) cover routine work, permission escalation and recovery.

The [inference handoff](../ai-inference-plan.md#proposed-implementation-sequence) proposes named model connections and versioned triage configuration. That work can proceed independently of source access. In the [accepted strategy](../connector-strategy.md#implementation-priorities), an inference service returns a response, a coding agent coordinates tools, and a runner controls the environment.

The [builder proposal](../spinning-cogs-blueprint/builder.md#how-a-definition-becomes-a-plan) would resolve a workflow into a reviewed plan. A passing test, an approval to merge and authority to expose a release are separate decisions. The [system map](../spinning-cogs-blueprint/system-map.svg) shows those proposed boundaries.

## Planning and approval

**Accepted direction, implementation pending.** After triage accepts a ticket, the planning agent will produce a versioned proposal and assess its complexity, risk and confidence. Reuse the [triage review approach](triage.md#how-a-run-ends). A straightforward, well-supported plan can advance automatically when factory policy allows. Complex, risky or uncertain plans go to human review, and a mandatory review policy always applies. A reviewer may approve the specific proposal, decline it or request revision. Keep the proposal, assessment, decision and rationale for every version.

The [planning review policy and checklist](../delivery-plan.md#planning-stage-and-review-routing) describe the future handoff. Each decision will use the [shared decision record](../delivery-plan.md#decision-records-across-factory-stages) across subsequent approval gates. See [decision evidence](assurance.md#decision-records) for what must be retained. Acceptance at one stage does not confer authority for another action.

## Saved factory sessions

**Accepted direction, implementation pending.** Every factory-initiated harness session must remain available for authorised inspection, and native continuation must be supported where the harness provides it. This includes Codex, Claude Code and future harnesses, across stages and attempts. The [session persistence decision and implementation checklist](../delivery-plan.md#factory-initiated-session-persistence) define a shared reference in run history, adapter capability checks, secure durable storage, handling for unavailable or unsupported native resume, and a linked replacement session when explicitly requested.

Today Codex starts [ephemeral app-server threads](../../packages/connectors/codex.js) and Claude Code [disables session persistence](../../packages/connectors/claude.js). Native desktop or CLI visibility depends on a compatible backend session store and workspace. The implementation must verify inspection and actual continuation across process restart while maintaining existing tool and permission boundaries. Host and store compatibility, retention, access roles and native continuation remain open for verification.
