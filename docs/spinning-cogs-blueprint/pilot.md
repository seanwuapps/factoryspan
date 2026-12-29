# A 90-day learning plan for a Canberra delivery team

[Overview](README.md) · [Builder](builder.md) · [Government and security](assurance.md)

**Hypothesis** · For a narrow class of staff-service defects, giving an engineer an independently reproducible example should reduce total human effort without increasing incorrect conclusions, review queues or service risk.

**First sponsor** · A service owner with an existing backlog and an engineering lead who can explain the test environment. Bring the platform team, security, privacy, records, product, frontline staff and a workforce representative into design. Use the agency's ordinary approval processes.

## 1 · Choose an automation boundary

| Candidate | How would we know it worked? | Decision |
|---|---|---|
| Screen and route incoming defects | Compare routing with the responsible team. Check missed incidents and sensitive items | Useful prerequisite. Keep priority and disputed routes with humans |
| Reproduce a screened defect | An independent person or clean runner can repeat the observed behaviour on the named revision | **First pilot.** Clear evidence, reversible, useful without a code write |
| Generate a patch and draft pull request | Tests fail before and pass after. Reviewer confirms scope and maintainability | Next experiment after reproduction proves useful |
| Change production exposure | Verified build, service-level evidence, operator authority, rehearsed recovery | Observe the existing process first. Defer control |
| Change eligibility or entitlement rules | Requires authoritative policy interpretation, legal and operational assurance | Exclude from this pilot |

A strong candidate combines high repeated effort, a stable input, an independent way to check the result, low consequence of error and a named person who wants the handoff. If the team cannot reproduce tests manually, fix its environment first.

### Four levels of authority for each task

1. **Observe** · Measure the current process and replay approved examples offline.
2. **Recommend** · Return a proposed explanation or test to a named reviewer.
3. **Prepare** · Create a reversible draft or restricted preview within explicit limits.
4. **Execute a bounded action** · Only after the agency approves that specific operation, with independent verification and recovery.

These are proposed operating modes for individual tasks. A team may keep service prioritisation human-led while automating disposable test runs indefinitely.

## 2 · Build a comparison people can trust

**Before the trial**, agree eligibility, outcome definitions, risk limits, comparison periods and decision rules with the team. Record all eligible cases and reasons for exclusion. Use pre-approved, minimised examples. Withhold the answers and later fixes from both the worker and retrieval index.

| Phase | Deliverable | Evidence to advance |
|---|---|---|
| Days 1–15 · Discover | Map ten recent defects from first report to outcome. Observe touch time versus waiting. Agree boundaries, baseline and owner | The problem is measurable, the service can be run safely and the agency agrees to the scope |
| Days 16–30 · Simulate | Build a fixture reader, one isolated runner, a receipt and a decision card. Include duplicates, non-bugs, missing context and forbidden inputs | A fresh reviewer can reproduce the result. Every unsafe fixture stops in the expected place |
| Days 31–50 · Shadow | Compare against historical or parallel human triage without influencing live decisions. Test one real read-only integration if authorised | Independent adjudication identifies errors, costs and gaps. Access and evidence tests pass |
| Days 51–75 · Assist | Offer evidence to one team on eligible cases. Keep ordinary triage available. Limit concurrent work to reviewer capacity | Measure total staff effort, queue age, usefulness and correction rate. Capture failures and dissent |
| Days 76–90 · Decide | Demonstrate a second binding, exercise suspension and recovery, and present the evaluation with costs and uncertainty | Sponsor chooses to stop, improve, repeat, or trial draft pull requests. No automatic increase in authority |

The dates are a teaching cadence. Agency approval and sufficient evidence determine whether to progress. Remain on fixtures when access is unavailable.

**Comparison design** · Prefer random assignment of eligible low-risk cases to ordinary or assisted triage when appropriate and approved. Otherwise match on service, defect class, complexity and period, and document confounders. On replay, freeze the historical source and available information. Have independent reviewers adjudicate without knowing the method where practicable. Include timeouts, abstentions, refusals and manual recovery in the original assigned group. Report counts, medians, 90th percentiles where sample size supports them and uncertainty. Limit conclusions to the work and team studied.

## 3 · A scorecard that locates the problem

| Question | Measure and source | What to investigate |
|---|---|---|
| Did we help users? | For COURSE-17, wrong-month results in a fixed probe suite and related tickets per 1,000 searches, from service telemetry and support | Fewer tickets could reflect fewer searches. Verify the denominator and look for accessibility regressions |
| Did we help staff? | Total human minutes across intake, reproduction, review, correction and fallback divided by eligible cases. Use a short team diary or sampled timings | Faster drafting with longer reviews may shift work downstream |
| Is evidence reliable? | Independently confirmed reproductions divided by all claimed reproductions. Also show correct reproductions divided by all known reproducible cases, plus inconclusive counts | High precision with low coverage may mean the factory only selects easy tasks |
| Where does work wait? | Median and p90 time from intake to verified disposition, split into queue, setup, active work, review and rework. Use transition timestamps | Long setup suggests tooling work. Review delay suggests smaller batches or less concurrency |
| Did it respect authority? | Missing required receipts per expected attempt, invalid approvals accepted, unauthorised effects, time to suspend and reconcile. Compare independent gateway logs to the run index | A single prohibited action triggers investigation. A large count of correct denials can still indicate a broken integration |
| What did it cost? | Whole cohort labour, model, compute, licence allocation, storage and support divided by independently accepted dispositions. Include failed work. Show one-off setup separately | A low model bill can coexist with high support costs |
| Are people learning? | Voluntary team pulse on confidence, ability to challenge the result, interruptions and time available for mentoring. Compare with sampled review load | People who feel unable to reject recommendations need a changed process |
| Can the service operate independently? | Time to replace an adapter, restore a run, export records and hand the playbook to a second team | Repeated dependence on one supplier or expert is a capability gap |

**After release integration**, track [DORA's five delivery measures](https://dora.dev/guides/dora-metrics/) by service over time. Use commit-to-production lead time, deployment frequency, failed deployment recovery time, change fail rate and deployment rework rate. Link commit, build, deployment and incident IDs. Record exposure separately from deployment. A reproduction-only pilot cannot establish an improvement in production delivery.

**Instrument the handoffs** · Emit timestamps for intake, admission, queue entry, worker start and finish, review request and decision, correction, completion and, when applicable, deployment, exposure and recovery. Join them with a run ID, service, work class and plan version. Overlapping stages need critical-path elapsed time. Staff effort is the sum of active person-minutes. Do not infer it from elapsed queue time or rank individuals.

### Worked example · invented numbers, two groups of 20

| Cohort | Initial work | Review | Rework and fallback | Total staff time | Independently correct dispositions |
|---|---:|---:|---:|---:|---:|
| Ordinary | 600 min | 100 min | 100 min | 800 min | 18 of 20 |
| Assisted | 200 min | 260 min | 180 min | 640 min | 18 of 20 |

Initial work fell by 400 minutes. Review and recovery consumed another 240. **The net benefit is 160 minutes, or eight minutes per case.** At an illustrative fully loaded A$90 per hour, this frees A$240 of staff capacity. If additional operating costs were A$120 for the cohort, the remaining capacity value is A$120 before setup. This is time available for other work. Cash savings require a separate financial case.

The next question is why review took 160 extra minutes. Inspect the slowest handoffs with reviewers. Test a shorter decision card against the same examples, including deliberately incorrect reports. Faster acceptance with more missed errors is a regression.

### Proposed decision rule to negotiate before the pilot

- **Stop and investigate** any unauthorised effect, prohibited disclosure, accepted invalid approval or missing critical audit trail. Suspend the affected capability and use ordinary triage.
- **Keep the scope fixed** if evidence is too thin, the review backlog rises, corrections worsen or the team cannot confidently challenge outputs.
- **Consider the next trial** only if safety tests pass, quality meets the agreed tolerance, review queues are sustainable and total effort falls enough to cover ongoing cost. An illustrative target is 20% fewer staff minutes per eligible case. Set the actual threshold with the sponsor before seeing the results.

## 4 · Shift the work deliberately

| Role | Work to reduce | Where to invest recovered time |
|---|---|---|
| Business analyst and product manager | Re-keying reports and summarising duplicates | Validate need with staff, clarify rules, choose the measure and review benefit |
| Junior engineer | Rebuilding environments and searching stale notes | Predict a failure, reproduce it independently and present a counterexample to a mentor |
| Senior engineer | Repeated boilerplate and low-value review comments | Architecture, coaching, maintainability and difficult failure modes |
| Test and accessibility specialist | Repetitive setup and evidence assembly | Exploratory testing, assistive technology checks and designing independent examples |
| Security, privacy and records staff | Chasing screenshots and missing context | Review exceptions, control effectiveness, lifecycle risks and incident exercises |
| Release and operations team | Collating release notes and checking dashboards manually | Recovery exercises, service health and post-release learning |

Set an explicit limit on unreviewed work. For example, if two engineers can review four cases per day, admitting twelve daily adds eight to the queue each day. Start with admission at or below observed review capacity, reduce it when queue age grows and preserve time for mentoring. Review any change in work design with staff.

## 5 · Teach it in a room

### A 45-minute workshop

1. **0–10 min** · Ask a service owner to walk through the last defect that took too long. Draw who touched it and where it waited.
2. **10–20 min** · Mark each step as deterministic, uncertain or an exercise of authority. Use normal software for deterministic work, bounded assistance for uncertainty and named delegates for decisions.
3. **20–30 min** · Run COURSE-17. Ask who can decide the timezone. Replace the fixture with an unscreened attachment and ask what is allowed to leave intake.
4. **30–38 min** · Change the tracker and the proposed build. Ask which evidence survives and why the old approval is invalid.
5. **38–45 min** · Agree the first measurable experiment, owner, stop conditions and evidence the sponsor would accept.

### Five questions to practise answering without slides

| Question from the room | A convincing answer shows |
|---|---|
| “Why would we buy this if we have CI and an AI tool?” | Trace a single decision across the tracker, worker, verifier and approval system. If the existing pipeline already does that cheaply for one team, start there |
| “How can I stop it today?” | Demonstrate suspension, credential revocation, pending-effect reconciliation and the manual path |
| “Who is accountable when the result is wrong?” | Show the service owner, decision authority, execution identity, evidence and incident route |
| “Can we take it over when your contract ends?” | Give a second team the definition, adapter contracts, test fixtures, export format, runbook and recovery exercise |
| “Did you actually make things better?” | Show all eligible work, quality, cost, uncertainty and the task people spent recovered time on |

**Your capstone** · Deliver a ten-minute demonstration with one successful reproduction, one refusal and one uncertain outcome. Then let another engineer change the tracker binding and repeat it without you. Publish a sanitised pattern only with agency approval. The leadership skill is helping a second team make and defend a sound decision independently.
