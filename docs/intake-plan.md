# Linear intake plan

**Complete · 26 December 2026.** Two live Linear passes verified issue creation, threaded replies, label additions, ignored events and the handoff to rules-based triage. The pilot now records delivery outcomes under **Connection → Webhook deliveries**. Open the linked run to inspect ticket details and history.

## Completed implementation

These checks describe the current code and automated coverage. Live verification is tracked separately below.

- [x] Support organisation setup, factory creation, a Linear connection test and encrypted storage of the API key and signing secret.
- [x] Configure issue creation, threaded replies and additions of a specific label. Resolve the Linear workspace, team and selected label to IDs.
- [x] Validate and commit the factory configuration, automation and webhook definition to the factory’s local Git repository. Pin each run to its deployment revision.
- [x] Receive signed JSON at `POST /hooks/linear/<factory-id>`. Check the body size, signature, signed timestamp and delivery ID.
- [x] Filter events by workspace, team and enabled trigger. Fetch the parent issue for threaded replies. Ignore top-level comments and updates where the label was already present.
- [x] Record the source issue, triggering event and request details. Save the ticket and run together in PostgreSQL with an **Intake received** history entry.
- [x] Deduplicate delivery IDs and event IDs per factory. A distinct matching event on an existing Linear issue can create another ticket and run.
- [x] Schedule the worker to move the run from **Intake** to **In triage**. Show the status, revision and timestamped history in ticket details.
- [x] Provide **Test run** for simulated intake. It skips Linear delivery and signature verification. When AI is enabled, simulated tickets also go to the configured model.

## Live verification

- [x] Connect the pilot factory to Linear.
- [x] Confirm that a newly created Linear issue appears in the factory.
- [x] Open that ticket and match its Linear identifier, title, description and trigger. Confirm one run for the creation event, the expected revision and **Intake received** followed by **Triage started**.
- [x] With the reply trigger enabled, confirm a top-level comment creates no run. Reply in its thread and verify one new run containing the reply and parent issue details.
- [x] With the label trigger enabled, add the selected label to an existing issue. Confirm one new run. Edit the issue while retaining the label and confirm no additional run.
- [x] Confirm an unrelated event or disabled trigger creates no run. **Last verified webhook** records receipt and can update even when no trigger matches.
- [x] Record the factory revision, issue identifier, run IDs and observed outcomes here. Keep credentials and private ticket text out of this file.

### Live evidence

Team `SPI` used all three triggers with the `agent` label at factory revision `1a60980ac39ae534050d63ee97cf7e7b48d2a2d6`. The application upgrade between passes left that factory revision unchanged.

| Pass | Issue | Creation | Threaded reply | Label added | Events that created no run |
| --- | --- | --- | --- | --- | --- |
| 1 · New test issue, before upgrade | SPI-3 | #4 | #5 | #6 | Top-level comment and description edit with label retained |
| 2 · Existing issue, after upgrade | SPI-2 | #3 (existing) | #7 | #8 | Top-level comment, label removal, unrelated delivery and two title edits with label retained |

Each of these six runs began with **Intake received → Triage started** and reached **Accepted**. Five runs were new. We compared the stored identifiers, source IDs, titles and descriptions with Linear at creation and verified both replies against the parent details. The SPI-2 title and label were restored. The test threads remain in Linear.

Pass one used the verified webhook timestamp and run counts. The new delivery log starts at migration and has no historical backfill. Pass two recorded seven verified deliveries, including five ignored and two processed on the first attempt. All seven cleared their queue payloads. The six runs present at upgrade survived. The pilot had eight runs after pass two.

The live checks used the rules engine. Provider assessment and model quality remain in the [AI inference and triage handoff](ai-inference-plan.md).

## Delivery reliability

- [x] Move parent-issue lookup out of the webhook request path. Persist verified deliveries before acknowledging them and process them asynchronously with bounded retries.
- [x] Add delivery diagnostics for ignored events, duplicates and failed lookups. Define how an admin can retry a failed delivery without duplicating a run.

The worker claims up to eight queued items at once. It releases database locks before contacting Linear and retries failed lookups after 5 and 30 seconds. Claims expire after 30 seconds. After three attempts an admin can [retry a failed delivery](../README.md#inspect-and-retry-deliveries) at its original revision. The ticket, run and successful outcome commit together.

**Verification.** The project check passed with 15 tests. Signed fixtures covered disabled triggers, duplicates, unavailable parent issues, concurrent workers, expired claims, redeployment and retry. A separate browser check recovered a deliberately failed test delivery and opened its linked run. The Compose integration test verified container recreation and encrypted recovery in a fresh volume. The live pilot was backed up before migration and passed readiness checks after restart.

## References

- [Linear setup](../README.md#connect-a-real-linear-team) and [intake flow](../README.md#intake-and-triage)
- [Webhook route](../apps/api/app.ts), [Linear connector](../packages/connectors/index.js) and [factory definitions](../packages/factory/index.js)
- [Ticket and run transaction](../packages/database/index.js), [worker transitions](../apps/api/store.js) and [console](../apps/web/main.jsx)
- [Integration tests](../tests/pilot.test.js) cover signed fixtures, duplicate filtering, revision pinning and the transition into triage. Run `pnpm run check` from WSL to repeat them without live Linear credentials.
