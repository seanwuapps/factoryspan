# Triage and inference

[Wiki index](index.md) · [Intake diagnostics](intake.md) · [Evidence](evidence.md)

**Current pilot.** All organisation factories require AI triage. The worker combines the model’s assessment with local policy. Missing connections send tickets to review. Only the isolated demo uses local rules alone. The final decision can differ from the recommendation.

## How a run ends

| Input or outcome | Expected result |
| --- | --- |
| Fewer than 24 characters of combined description, triggering comment and added context, or a model request for clarification | Ask for context. Adding it starts triage again. |
| Enough context, but sensitive scope, high model risk, model review recommendation or mandatory factory review | Wait for a human decision. |
| Enough context and no review condition | Accept and stop at triage. |
| Invalid model response, timeout or interrupted assessment | Route to review. A later rerun is explicit. |

For example, a detailed billing export request can earn an AI recommendation of acceptance and still require a person to decide. A vague billing request can ask for context first. Compare [the policy explanation](../../README.md#intake-and-triage) with [run transitions](../../apps/api/store.js).

## What triage records about a decision

The [decision handler](../../apps/api/store.js) requires an admin's note for accepting, declining or adding context. It appends a timestamped history entry and labels acceptance and decline as admin decisions. The [current history contract](../../packages/contracts/index.js) has fields for time, title and detail. It does not explicitly identify the individual reviewer or their authority.

**Accepted direction, implementation pending.** Reuse triage's combination of agent recommendation and factory policy in [planning review](../delivery-plan.md#planning-stage-and-review-routing). Extend approval records in triage, planning and subsequent stages to retain explicit reviewer identity and authority or automated decision provenance, mandatory rationale, the exact proposal version and evidence. See the [shared decision record](../delivery-plan.md#decision-records-across-factory-stages) and [assurance guide](assurance.md#decision-records).

## What is sent to a model?

Only the title, description, triggering comment and additional context accompany the triage prompt. Simulated tickets count. The temporary demo cannot call providers. The pilot supplies no repository files or tools. Use synthetic, non-sensitive examples for the first test.

**Test connection** opens a [live panel](../../apps/web/ConnectionTest.jsx) showing the prompt, progress and the model’s `OK` reply or a sanitised error. The check sends no ticket data and verifies only basic connectivity. It leaves the connection unchanged. Saving unchanged settings reuses the latest successful test in the same session. If you edit the settings or skip testing, saving makes a test call. Each test can incur charges. A saved key can be reused only for the same provider and endpoint. The worker enforces a 30-second deadline and releases database locks before making the call. See [AI setup](../../README.md#enable-ai-triage) and [the shared validation code](../../packages/connectors/inference.js).

## Native CLI discovery

Choose **Native CLI · Auto-detect**. The API checks Codex and Claude Code without a model call. One ready CLI is selected automatically. Choose from the list if several are ready. A saved choice stays pinned even if the CLI disappears. The API and worker need matching installations and sign-ins on a trusted private host. Containers do not inherit desktop logins. See [setup and the live test](../../README.md#native-cli-discovery), [the harness contract](../providers.md#inference) and [verification](evidence.md#what-was-verified-live).

The selected CLI supplies the models and each model’s thinking levels. **CLI default** leaves effort to the harness. **Check again** refreshes the options. If a saved model or level disappears, choose a replacement. The worker checks native choices before sending ticket data and routes a failed check to review. Hosted APIs still take a model ID. See [native settings](../../README.md#native-cli-discovery) and [selection validation](../../packages/connectors/catalog.js).

## Saved factory sessions

Current native triage uses temporary non-persistent sessions. The [accepted session persistence decision](../delivery-plan.md#factory-initiated-session-persistence) requires every factory-initiated session to be retained for inspection and native continuation where supported. See [the execution roadmap](roadmap.md#saved-factory-sessions) for implementation status and host/store limitations.

## Why the same revision can use two models

The generated manifest declares `spinning-cogs-rules-v1`. At assessment time the worker reads the current organisation connection. If an admin changes models and reruns a ticket, the deployment revision remains the same. Consult run history for the provider and model that actually ran. Changing settings leaves completed tickets alone.

**Proposed change.** Use a versioned worker definition with an approved connection reference and model ID, and keep per-attempt evidence. The [spec gap](../ai-inference-plan.md#the-open-factory-spec-gap) and [connector decision](../connector-strategy.md#keep-three-execution-choices-independent) explain why model selection, agent behaviour and execution isolation need separate controls.
