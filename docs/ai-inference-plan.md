# AI inference and triage handoff

**Resume here.** Verify one real model assessment in the pilot, then make the triage worker’s model selection explicit in the versioned factory definition. Keep the pilot within intake and triage. The gateway design below is a proposal. Only the pilot behaviour described in the first section is implemented.

## Where we stopped

| Area | Evidence and remaining work |
| --- | --- |
| Linear | Two live passes verified all three triggers and the handoff to rules-based triage. See the [Linear intake results](intake-plan.md#live-evidence). |
| Inference | The deployed **AI inference** screen supports one organisation-wide hosted HTTPS endpoint, model ID and encrypted API key. AI was off at the last deployment. Check the current screen before changing anything. |
| Worker | The worker uses the Vercel AI SDK and its OpenAI-compatible provider for Chat Completions with JSON mode. It validates the response locally. The factory’s rules still govern transitions. |
| Verification | All 15 tests passed at intake handoff. They used simulated provider responses, including a signed Linear event through the SDK. An isolated Docker test verified restart and encrypted backup recovery with a saved, disabled provider. No live model call was verified. |

## First live check

1. Open the [local console](http://127.0.0.1:3491) or the [tunnelled console](https://spinningcogs.seanwuapps.com). See [installation and access](../README.md#install-the-self-hosted-pilot). Keep passwords and API keys out of chat and Git.
2. Have the admin enter an approved provider’s base URL, model ID and key under **AI inference**. [Setup instructions](../README.md#enable-ai-triage) cover JSON mode and data sharing. **Test connection** sends one synthetic ticket. **Test and enable AI triage** sends another test and only saves on success. Each call may incur charges.
3. Confirm the provider is approved for **all factories** before enabling. The worker sends the title, description, triggering reply and added context, including simulated runs. A sandbox still uses the organisation’s active model. Enabling AI leaves completed tickets alone.
4. Start with a non-sensitive **Test run**. Confirm the ticket shows the expected model, recommendation, reason, follow-up questions where applicable and token count when reported. Check that a vague request asks for context and that adding context starts another assessment.
5. Have the admin trigger a matching Linear event or explicitly choose **Rerun triage** on an approved ticket. A rerun reopens the decision and preserves history. Verify one ticket and run per matching event, the pinned factory revision, and the final status. The intake plan records live reply and label checks with rules enabled. Record results without copying private ticket text.

Keep mandatory review and sensitive-scope checks in force. Invalid output, timeouts and interrupted calls go to human review. Do not silently approve on failure or automatically repeat a potentially billable call.

## The Open Factory Spec gap

[Open Factory Spec 0.2.0](https://github.com/warpdotdev/open-factory-spec/blob/131a6e04ef01c287967a0470a55a9cf48b05b907/SPEC.md) is the revision used by the pilot. [Factory generation](../packages/factory/index.js) declares `workerDefaults.model: spinning-cogs-rules-v1` and `policy: rules-v1`. The [worker logic](../apps/api/store.js) reads the current organisation settings when triage runs. Consequently, two assessments of the same factory revision can use different models. Git alone cannot explain which model ran.

The spec permits a model ID on the default harness or an explicit `harness` with its own model and optional reasoning and auth settings. Choose one form at each level. Factory defaults flow to workers. A worker-targeted automation can override them. Our Linear automation targets a blueprint **stage**, so it cannot supply a model override. Scorers have separate defaults. A named secret or environment can supply harness credentials. Factory files must never contain credential values.

## Proposed implementation sequence

### 1. Separate provider connections from model selection

- Keep the existing [Vercel AI SDK connector](../packages/connectors/inference.js). Start with an internal gateway module shared by connection tests and the worker. A separate network service can wait.
- Let an admin register named connections and approved models. Keep keys in the encrypted organisation vault. Resolve only authorised connections and retain the public HTTPS, redirect and endpoint-change protections. Never send a saved key to a new endpoint.
- Migrate the existing encrypted settings into a default connection without enabling disabled inference or resending tickets. Test rotation, revocation, backup and recovery.

### 2. Version the triage worker configuration

- Give triage its own worker so intake can stay deterministic. Let the factory editor select rules only or an approved model. Generate a versioned worker definition and validate it with the [vendored schemas](../packages/factory/schemas). Keep URLs and credentials outside Git.
- Start with a concrete model ID and a stable connection reference in the existing `x-spinning-cogs` extension. Consider `router:<alias>/<name>` only after implementing shared router resolution. The pilot has no router today.
- Update generation and runtime parsing together. Preserve old revisions and test their current behaviour. Require an explicit redeploy to adopt new bindings. Record the resolved provider and model for each attempt, including reruns. A missing or revoked binding must pause for review.

### 3. Record inference attempts and control usage

- Link each attempt to the organisation, factory revision, run, worker and prompt version. Record requested and resolved model, connection ID, timestamps, latency, outcome, token usage and a sanitised failure reason. Distinguish tests from live runs. Keep raw prompts, responses and keys out of routine logs.
- Preserve the model recommendation separately from the policy outcome and human decision. Make the distinction visible in ticket history. Decide retention, cost estimation, budgets and fallback rules before adding automatic routing.
- Prove that two factories can use different models, a key rotation requires no factory commit, a model change creates a revision, and a rerun preserves the original evidence.

## Code and verification

| Change | Start here |
| --- | --- |
| Settings, ticket details and workflow | [React console](../apps/web/main.jsx) |
| Admin API and generated client | [Hono routes](../apps/api/app.ts), [Zod contracts](../packages/contracts/index.js), [SDK generator](../packages/contracts/generate.js) |
| Worker, policy and storage | [Worker loop](../apps/api/worker.js), [run transitions](../apps/api/store.js), [Drizzle schema](../packages/database/schema.js), [database queries](../packages/database/index.js) |
| Regression tests | [Pilot tests](../tests/pilot.test.js), [Compose recovery test](../tests/compose.js) |

Run from WSL in the repository root. After contract changes run `pnpm run sdk:generate`. After schema changes run `pnpm run db:generate` and review the SQL. Run `pnpm run check` and `pnpm run test:compose` before rollout. Follow the [backup and recovery guide](../README.md#backup-and-recovery) before migrating persistent data. The default development stack shares the installed database. Avoid starting a second worker against it.

**Next phase.** Follow the [infrastructure plan](infrastructure-plan.md) for repository credentials, codebase access, runners and workspace isolation. Planning, implementation and delivery remain outside this pilot. The [enterprise blueprint](spinning-cogs-blueprint/README.md) provides broader design context.
