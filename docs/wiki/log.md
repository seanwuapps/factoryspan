# Wiki change log

[Wiki index](index.md) · [Review procedure](maintenance.md) · [Sources](sources.md)

Append dated entries for substantive updates. Include what changed, the evidence used and what still needs verification.

## 2026-12-27 · Initial synthesis

- Reviewed the root README, implementation plans, connector decision, adapter guide and enterprise blueprint, including its system map and workshop.
- Created eight linked topics covering the installed pilot, operations, integrations, intake, inference, verification, execution plans and assurance.
- Documented [differences between the handoff, current pilot and proposed trial](evidence.md#reconciling-the-documents). A live model assessment and private source inspection remain open.
- Added the [project skill and local tools](maintenance.md#installed-tools) for source review, search, link checks and change detection.
- Verified search, scoped refresh, link diagnostics and the watcher in temporary fixtures. Recorded [two intermittent pilot test failures](evidence.md#verification-on-27-december-2026).

## 2026-12-27 · Development and stable consoles

- Recorded the decision to use [5173 for development and 3491 for stable releases](operations.md#which-console-should-i-open). Updated the index, operator guide and factory storage paths.
- Checked the Dockerfile, build exclusions and Compose definitions against the running services. Documented [image contents, mounts and persistent storage](operations.md#what-is-in-each-docker-image).
- Verified separate database volumes, the development cookie and demo run history in a browser while the stable sign-in page remained available. The stable deployment was left running on its existing images. Deployment of the current checkout remains a separate release decision.

## 2026-12-27 · Native Codex prototype

- Reviewed the [setup instructions](../../README.md#native-cli-discovery) and [adapter contract](../providers.md#inference). Updated inference, connector choices and [live evidence](evidence.md#what-was-verified-live).
- Verified a synthetic assessment and local mandatory review through the Windows CLI from WSL. Real intake approval, installed deployment and implementation tasks remain open.
- Recorded the [factory revision collision and verification](evidence.md#verification-on-27-december-2026) after the setup regression test reproduced the deployment failure.

## 2026-12-27 · CLI discovery

- Updated the [inference guide](triage.md#native-cli-discovery) and connector choices for automatic discovery and saved harness selection. Verified the backend scan against local installations and the two-ready-CLI picker with fixtures. Live Claude Code inference remains unverified.

## 2026-12-27 · Factory permission management

- Added the [delivery TODO](../delivery-plan.md#factory-permission-management) and [permission prototype scenarios](permissions.md). Linked the roadmap and open questions. Checked current triage restrictions against the adapters. The trials, permission defaults, approval roles and grant duration remain open.

## 2026-12-28 · Local knowledge base

- Added [browser and build instructions](maintenance.md#browse-locally) and linked the local wiki from the [operator guide](../../README.md). Verified local search, all five Mermaid diagrams, the permissions guide and the open and completed checklists. Review the documentation and cited code snapshots before sharing a build.

## 2026-12-28 · Native model and thinking level selection

- Updated [triage](triage.md#native-cli-discovery) and [connector guidance](connectors.md#adding-a-provider) for CLI model discovery and reusable selections. Checked live Codex discovery and tested both adapters with fixtures. Live Claude Code discovery and inference remain unverified.

## 2026-12-28 · Required AI triage

- Updated [first run](operations.md#first-run), [connector choices](connectors.md) and [triage](triage.md) for mandatory AI verification. Documented the synthetic test and manual review when a connection is missing. The isolated demo remains local.

## 2026-12-28 · Live connection tests

- Updated [triage](triage.md#what-is-sent-to-a-model) for streamed connection tests. Testing and saving both check for a plain-text `OK` reply. Structured assessments run only during triage. Checked the wizard and settings drawer with CLI fixtures. No live model calls were made.

## 2026-12-28 · Reuse successful connection tests

- Updated [triage](triage.md#what-is-sent-to-a-model) and the operator guide for saving unchanged settings after a successful connection test. Each result can be used once within the same session.

## 2026-12-28 · Package manager

- Migrated workspace installation, Docker builds and local commands to pnpm 11.3.0. Updated the [developer workflow](../../README.md#developer-workflow), [operations](operations.md) and [wiki commands](maintenance.md#commands).
- Verified a frozen installation, all 35 tests, the SDK and console checks, the built wiki, and a clean Docker image with working production imports, console assets and bundled Codex.

## 2026-12-28 · Git remote URL

- Updated [repository setup](../../README.md#organisation-setup) and [connector choices](connectors.md#what-can-i-change-today) to use one HTTPS or SSH remote URL for GitHub and GitLab. A blank URL skips the repository. Public metadata checks still use the detected host and repository path.

## 2026-12-28 · Factory session persistence

- Recorded the [accepted harness-agnostic session persistence decision and future implementation checklist](../delivery-plan.md#factory-initiated-session-persistence). Linked the [roadmap](roadmap.md#saved-factory-sessions), triage and wiki index. Verified the current Codex and Claude Code persistence flags against their adapters and the supported variants against the harness registry.
- The shared contract, secure evidence fallback, integration with run history, native inspection and continuation, host/store compatibility, retention and access policy remain future work. No implementation or live verification was performed.

## 2026-12-28 · Repository accounts

- Reviewed the [operator instructions](../../README.md#repository-access) and [code host adapters](../providers.md#code-hosting). Updated the picker guide and source inspection boundary.
- [Mocked GitHub and GitLab flows](../../tests/repository-auth.test.js) exercised authorization, private repository checks, refresh, deployment and disconnect with isolated PostgreSQL. Live app registrations and private provider access remain unverified.

## 2026-12-28 · Planning review and decision records

- Recorded [planning review routing](../delivery-plan.md#planning-stage-and-review-routing) as accepted direction. After triage, a planning agent will assess its proposal's complexity, risk and confidence. Factory policy can advance a straightforward plan or require human review.
- Recorded the [shared decision contract](../delivery-plan.md#decision-records-across-factory-stages) for subsequent approval gates and the future extension of triage. Verified the current decision handler's timestamped notes and generic admin labels against the run history contract. Linked the roadmap, triage, permissions, assurance and index.
- Planning execution, review criteria and thresholds, reviewer authority, structured decision history and recovery tests are future implementation work. The pilot still ends at triage. No application code or live approval behaviour was changed or tested.

## 2026-12-28 · Project and factory assignments

- Recorded the [accepted architecture decision](../connector-strategy.md#projects-and-factory-assignments). Each target software project has exactly one assigned factory, a factory can serve multiple projects, and feature development, defect resolution and release are paths or stages in the full factory workflow.
- Revised the [infrastructure implementation checklist](../infrastructure-plan.md#2-introduce-projects-and-version-factory-assignments), explicitly preserving and superseding the earlier overlapping repository/factory assignment proposal. Project-owned repository selection, removal of the organisation onboarding repository step, shared provider authorisation, migration and project/factory revision history are future work. Linked the relevant wiki topics and the index.
- Verified the current wizard, repository and deployment contracts, and run schema. The current pilot still uses optional per-factory repository settings and an organisation default. Project migration details, multi-repository scope within a project and end-to-end validation remain open. No application implementation was performed.

## 2026-12-29 · Project setup and migration

- Updated the [operator guide](../../README.md#projects-and-assignments), adapter guide and current implementation status for project settings, shared authorisation, independent webhook routes and pinned execution history.
- Reviewed the [PostgreSQL upgrade and replay tests](../../tests/pilot.test.js) and [repository account tests](../../tests/repository-auth.test.js). The browser check used a temporary database and simulated providers. Live provider authorisation, source inspection and later delivery stages remain unverified.

## 2026-12-29 · Project-owned ticket intake

- Updated [organisation setup](../../README.md#organisation-setup), [connector selection](connectors.md#what-can-i-change-today) and [first run](operations.md#first-run) for project-only intake. Existing live projects retain their credentials. New projects start in sandbox mode and configure their own live credentials if needed.

## 2026-12-29 · Software factory management product direction

- Recorded the [product direction](../product-direction.md) for an open-source software factory management tool centered on Open Factory Spec YAML import, visualization, graphical editing and extensible provider connectors. Linked the [roadmap](roadmap.md#software-factory-management-product-direction) and wiki index.
- Full import and editing support, broader connector coverage and licensing details remain future work.

## 2026-12-29 · Reusable factory presets

- Recorded the [preset library direction](../product-direction.md#reusable-factory-presets-and-templates) for reusable Open Factory Spec components and templates that can be consumed in Spinning Cogs or another compatible tool. Benchmarking and evaluation are the first example.
- Reviewed the vendored Open Factory Spec 0.2.0 import, export and benchmark schemas. Native shared component imports and local benchmark templates can support the preset approach. Packaging, version resolution and installation remain future design work.
