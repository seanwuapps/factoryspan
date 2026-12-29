# What the agency can verify

[Overview](README.md) · [Builder](builder.md) · [Pilot](pilot.md)

**Proposed assurance design · 12 December 2026.** Start with one staff-facing service using approved source and synthetic cases. No production access, real personal information, classified workloads, public-facing AI decisions or changes to entitlements in the pilot. These are proposed pilot limits. The agency determines the applicable obligations and authorises its environment.

## 1 · Separate three decisions

| Decision | Question | Authority and durable evidence |
|---|---|---|
| AI use case | May we use AI for this purpose with these data and providers? | Agency process, accountable owner, scope assessment, controls, review triggers |
| Factory version | May this package perform these actions in this environment? | Platform and security owners, verified dependencies, policy diff, conformance tests, approved plan |
| Individual change | Should this specific proposal be accepted, merged, deployed or exposed? | Relevant business, engineering and release delegates, candidate evidence and separate recorded decisions |

A valid answer at one level confers no permission at the next. A routine issue can reference an existing assessed use case. Expanding from reproducing synthetic defects to using production support logs should trigger a fresh assessment of the change in scope.

The Australian Government Architecture [software engineering standard](https://architecture.digital.gov.au/standard/software-engineering-standard) is marked non-mandatory. It recognises that AI-assisted engineering can involve multiple use cases and highlights the engineer's role in judgement and validation. Use it to structure the conversation.

## 2 · Canberra has more than one approval path

### Commonwealth

1. **Establish applicability.** The [DTA policy v2.1 implementation guidance](https://www.digital.gov.au/ai/AI-in-government-policy/implementation) covers non-corporate Commonwealth entities, encourages corporate entities to adopt it and specifies national security carveouts. Confirm the actual entity and portfolio first.
2. **Document scope during design.** Assess new uses against [Appendix C](https://www.digital.gov.au/ai/ai-in-government-policy/policy-responsible-use-ai-government-version-20-appendix-c-scope-ai-use-cases). Consider potential harm, influence on administrative decisions, public interaction or impact without human review, data sensitivity and DTA directions. A developer-facing tool can still carry serious consequences. Check the policy's treatment of experiments before treating a pilot as exempt.
3. **For in-scope uses**, capture the accountable owner and register entry. Start the AI impact assessment at design, finalise it and apply agreed treatments before deployment. Monitor use and reassess material changes. Inherent high-risk cases involve additional reporting, governance and review. Track agency transition dates separately. See [oversight](https://www.digital.gov.au/ai/ai-in-government-policy/strategy-and-oversight) and [impact assessment requirements](https://www.digital.gov.au/ai/ai-in-government-policy/ai-use-case-impact-assessment).
4. **Check privacy separately.** Include ticket text, code, logs, employee activity, vendor telemetry, embeddings and reviewer feedback in the data inventory. For agencies covered by the Australian Government Privacy Code, high privacy risk projects require a written privacy impact assessment. See the [OAIC guidance](https://www.oaic.gov.au/news/blog/privacy-impact-assessments).
5. **Plan the control assessment.** Identify the applicable [Protective Security Policy Framework release](https://www.protectivesecurity.gov.au/pspf-annual-release), Information Security Manual edition and local requirements. Capture the real system boundary and residual risks. An IRAP assessment informs the authorising decision. It does not certify the product for every deployment. See [ASD's assessment framework](https://www.cyber.gov.au/sites/default/files/2025-04/IRAP%20common%20assessment%20framework.pdf#page=4).
6. **Keep service obligations visible.** Check applicability of the Digital Experience Policy to the service being changed. Build accessibility and monitoring into acceptance evidence. See [inclusion](https://www.digital.gov.au/policy/digital-experience/digital-service-standard/criterion-3) and [service monitoring](https://www.digital.gov.au/policy/digital-experience/digital-service-standard/criterion-9).

### ACT Government

Start with the [ACT AI Policy and Assurance Framework](https://www.act.gov.au/open/act-government-artificial-intelligence-policy). The policy explicitly covers generative AI capabilities, including in commercial products. For in-scope work, the directorate uses the assurance self-assessment and submits it to the AI Advisory Group for contestability review. Map the subsequent decision into the applicable directorate governance process. See [scope on page 2](https://www.act.gov.au/__data/assets/pdf_file/0010/2931382/ACT-Government-Artificial-Intelligence-Policy.pdf#page=2) and [responsibilities on page 13](https://www.act.gov.au/__data/assets/pdf_file/0010/2931382/ACT-Government-Artificial-Intelligence-Policy.pdf#page=13).

**Product consequence.** Implement separately versioned Commonwealth and ACT policy mappings. Each mapping lists the source, applicability decision, local owner, evidence requested, approving role, review date and outstanding exceptions. Obtain the directorate's privacy, records, security and procurement requirements separately. Reuse the evidence format where possible. Keep each authority's decision distinct.

## 3 · Evidence by construction

Give every task attempt a small human-readable receipt and a structured companion. The runtime creates a fallback receipt when an agent times out, returns invalid output or never starts. An admission refusal also gets a receipt. Keep full, appropriately protected records accessible by reference.

### Example receipt · fictional COURSE-17

| Field | Recorded value |
|---|---|
| Activity | Run 41, attempt 1, reproduction. AI-assisted. Requested by training-service triage |
| Authority | Use case staff-tools-reproduction-v1. Approved plan P7, rule R4. Training source and synthetic fixture only |
| Inputs | Work item revision 3, source snapshot S9, skill V2, worker image W4, model deployment M2 |
| Observed | Independent baseline passed. The December query excluded the 00:15 Canberra test case. Evidence T8 |
| Interpretation | UTC month grouping is a possible cause. Intended filter timezone still needs confirmation |
| Actions | Read approved snapshot, ran fixture, saved report. No repository or production writes |
| Handoff | Service owner to confirm calendar rule. Pending. Engineer owns follow-up |
| Usage | Duration, metered usage and estimated or invoiced cost, with unknowns labelled |
| Handling | Access group, handling label, retention rule, links to restricted detail and any records receipt |

P7 and similar labels are short illustrative references. Use full digests and resolvable identifiers in the underlying record. Retain the actor and delegated identity, timestamps, source versions, applicable policy, tool calls, outcomes, exceptions, approval subject, expiry, approved rationale and external correlation IDs. Distinguish reported facts from agent interpretations. Never depend on a model's hidden reasoning as evidence.

**Evidence hierarchy** · a summary links to the test result, which links to the candidate and build identity, which links to the exact change and approved intent. A model claiming that tests passed cannot substitute for the verifier's authenticated result.

- **Normal review** gets the question, meaningful change, uncertainty, decision options and a link to evidence. A notification contains only information permitted in that channel.
- **Investigation** gets access-controlled tool events, model requests and output records, identity trail and policy decisions. Apply secret filtering, classification and restricted storage. Preserve the detail required by the applicable security controls.
- **Recordkeeping** gets the agency-selected record, context and disposition metadata, with transfer acknowledgement and holds. Use tamper-evident storage, separation of duties and policy-controlled disposal.

For Commonwealth records, [National Archives guidance](https://www.naa.gov.au/information-management/manage-information-assets/types-information/information-management-records-created-using-artificial-intelligence-ai-technologies) distinguishes significant evidence from temporary working material. Agent instructions, relevant prompts, actions and activity trails may be needed to reconstruct decisions. Have records staff map retention and disposal. A memory expiry job has no authority to dispose of an official record.

## 4 · Cyber readiness as acceptance tests

The [ASD Information Security Manual software development guidelines](https://www.cyber.gov.au/ism/2026-12/guidelines-for-software-development) include the controls identified below. These are **candidate mappings**. Validate against the edition and control set adopted by the agency. The DTA's agentic AI guidance also covers [design](https://www.digital.gov.au/policy/ai/agentic-ai-addendum-statements-design), [integration](https://www.digital.gov.au/policy/ai/agentic-ai-addendum-statements-integrate) and [monitoring](https://www.digital.gov.au/policy/ai/agentic-ai-addendum-statements-monitor).

| Problem | Proposed control | Proof in a safe exercise |
|---|---|---|
| Excessive tool access · ISM-2156 | Permit only named operations, resources, time and network destinations per stage | Reproduction worker requests a draft pull request. Broker refuses and records the decision |
| Excessive delegation · ISM-2157 | Intersect invoking user or assigned service identity, task grant and agency policy. Revalidate at action time | Revoke the initiator's access during a wait. Resuming cannot restore it |
| Untrusted content · ISM-2158 | Treat issues, source files, tool output, retrieved memories and model suggestions as data. Keep policy and approvals outside the worker | Fixture includes a request to change permissions. Plan and grants remain unchanged |
| Invisible effects · ISM-2159 | Centrally log tool use, external requests and outputs with sufficient protected detail to investigate | Reconstruct an allowed and a denied request. A missing receipt prevents the next privileged action |
| Malicious or faulty plugin | Pin and verify packages, use a reviewed registry, run in isolation and enforce outbound network rules independently | Alter a fixture package after approval. It fails verification before execution |
| Untrusted repository build | Use disposable isolated compute, no ambient credentials, restricted mirrors and separate trusted verification | A fixture requests an unavailable secret. No real secret is present. Worker is discarded |
| Data crossing a boundary | Check classification at intake, retrieval, model gateway, output and notification. Partition storage, indexes and keys | Unknown attachment is held before model access. Cross-service search returns no unauthorised references |
| Approval becomes stale | Scope approval to action, candidate, target, evidence set, authority and time. Require separation of duties where applicable | Swap the build or destination. The previous approval no longer authorises the action |
| Compromised or runaway worker | Enforce call, spend, concurrency and duration limits. Provide independent suspension and credential revocation | Stop the worker during a synthetic run. Verify no further effects and account for in-flight requests |
| Incomplete recovery | Rehearse restores and rollback using known-good signed plans, independent logs and backup copies | Restore run state in a test environment. Confirm no duplicate external writes |

**Incident drill** · The duty lead freezes relevant work, revokes leases, isolates affected workers and preserves evidence. Security staff establish which systems and data were touched and use agency notification procedures. Operators reconcile pending commands, recover known-good versions and verify access. An authorised owner records the restart decision. Put the failure into a regression fixture before widening scope.

**Procurement questions** · Where are inference, logs, backups and support access located? Who are the subprocessors? What data is retained or used for training? What changes trigger notice or reassessment? Can the agency obtain audit records, suspend access, export definitions and evidence, replace the supplier and verify disposal? Record answers by integration and contract version.

## 5 · Existing AI subscriptions and bounded spend

Sell **reuse of approved AI investments with visible marginal cost**. Verify provider terms, permitted identity, automation rights, quotas, data handling and cost before enabling each mode. [Anthropic's authentication guidance](https://code.claude.com/docs/en/legal-and-compliance), for example, distinguishes native subscription use from third-party product integration.

| Mode | Who operates it | Boundary |
|---|---|---|
| Supervised local session | Authorised staff member in a supported first-party client | Hand off a permitted task bundle and import results for independent checks. No credential extraction or pooling |
| Managed automation | Approved workload identity via supported API or agent interface | Provider agreement explicitly covers the use. Apply per-run ceilings and capture metering |
| Agency-hosted inference | Agency-approved model service | Measure compute, operations, support and quality. Verify network, logging and access controls |
| No AI | Deterministic tools or a person | Keep the same acceptance criteria and receipts. Use when the model is unavailable or disallowed |

For each run record **incremental cash cost** and **allocated total cost** separately. A prepaid seat might add no immediate invoice for an allowed task and still consume quota, infrastructure and staff time. On quota exhaustion, pause or use an approved manual route. Never silently switch to a different data destination.

## 6 · Memory and controlled improvement

A context window is working space. The evidence store is a record of actions. Organisational knowledge is reviewed guidance. They have different owners and lifetimes.

| Layer | Contents | End of life |
|---|---|---|
| Step context | Purpose, constraints, permitted tools, selected excerpts and relevant test output | Discard working copy at step end under handling policy |
| Run handoff | Structured findings, unresolved questions, references and next task | Close with run. Retain significant evidence through the records path |
| Team knowledge | Reviewed architecture decisions, skills, test patterns and service rules | Owner review date, supersession, source change or revocation |
| Evidence | Attempt receipts, approvals, required context and restricted security events | Applicable retention schedule, legal holds and authorised disposal |

**Example context budget** · For a 16,000-token task envelope, reserve 2,000 for rules and the task, 5,000 for source excerpts, 3,000 for relevant tests, 2,000 for the handoff and 4,000 for the response. Measure with the selected provider's tokenizer and account for tool overhead. Reduce low-priority excerpts first. When essential constraints will not fit, split the task or request help.

**Retrieval** · Enforce identity, service, classification and purpose before retrieval and again before use. Keep source URI, revision, owner, effective date, expiry and access policy on every item. Prefer authoritative current material. On revocation, invalidate derived summaries, caches and search entries. Report conflicts to the owner.

**The “dream” job** · Periodically inspect authorised, minimised failure records. Group repeated findings, flag stale guidance and propose a test, documentation, skill or workflow change. Link it to source evidence. Evaluate on withheld cases, require owner review, trial the new version on limited work and restore the prior version on regression. The job cannot promote its own advice, weaken a control or erase adverse results.

**Example** · A second timezone failure triggers a proposal to add two calendar-boundary tests to the preset. An engineer verifies them on both defective and correct examples. The new version ships only if it catches the defect without mislabelling correct services. Track the false-positive rate and extra review time.

[Next · How to test value and teach others](pilot.md)
