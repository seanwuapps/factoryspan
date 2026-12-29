# Factories and revisions

[Wiki index](index.md) · [Connectors](connectors.md) · [Intake](intake.md)

**Current pilot.** A factory defines the workflow and its review policy. A software project supplies the repository, ticket source and triggers. One administrator manages both in the organisation.

## How are projects assigned to factories?

In **New project** or **Project settings**, choose one deployed factory. Many projects can use that same workflow. Feature development, defect resolution and release are paths within the delivery workflow. The pilot currently stops at triage.

The project owns its optional repository. Each save creates a project version. **Factory history** shows assignments. A receipt pins the project version and factory revision, so queued work and earlier tickets retain their original settings after edits, upgrades or reassignment. Open a run to see its original project, factory, revision and repository.

The [migration](../../README.md#projects-and-assignments) keeps each legacy webhook URL and offers the previous organisation repository for explicit adoption. See the [accepted assignment decision](../connector-strategy.md#projects-and-factory-assignments) and [implementation checklist](../infrastructure-plan.md#2-introduce-projects-and-version-factory-assignments). The earlier proposal of overlapping factory assignments to target projects is superseded.

## What changes when I deploy?

The console submits settings and, on updates, the current revision. The server generates and validates a factory manifest and a foreman worker. It commits those files in `.cogs/factories/<id>` on the installed stack or `.cogs/dev/factories/<id>` in [development](operations.md#which-console-should-i-open) and records the activated version and files in that environment's PostgreSQL database. Open **Deployments** to see exactly what was generated. If someone else deployed first, reopen the editor before retrying.

The build uses a subset of Open Factory Spec 0.2.0. The workflow runs intake, then triage, then ends. Use the settings editor for changes because redeployment regenerates files. See [code and versioning](../../README.md#code-and-versioning) and the [generator and runtime reader](../../packages/factory/index.js).

## Which identity answers my question?

| Question | Identifier or evidence |
| --- | --- |
| Did the sender repeat the same request? | Delivery ID within the project |
| Did another delivery describe an event already processed? | Event ID within the project |
| Which work item prompted several runs? | Source issue ID and intake provider |
| Which policy and triggers were active? | The factory revision supplies policy and the project version supplies triggers |
| Which model actually assessed this ticket? | The assessment and run history |
| Which customer source was inspected? | None today. The future inspection job needs its own commit SHA. |

A run is the processing history for a ticket event. An attempt is one execution of a step. Retrying a delivery, adding context and receiving a new event have different effects. Compare the [intake results](../intake-plan.md#completed-implementation) with the [blueprint's terminology](../spinning-cogs-blueprint/README.md).

## Why two Git repositories?

The local Git repository versions the **workflow**. The pilot's optional GitHub or GitLab binding identifies target source. Recording a repository does not fetch source. The project owns this binding. The [infrastructure plan](../infrastructure-plan.md#starting-point) calls for separate evidence of the workflow revision and inspected source commit. The [current model choice](triage.md#why-the-same-revision-can-use-two-models) is also independent of the workflow revision.
