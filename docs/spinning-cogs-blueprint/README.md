# Spinning Cogs · An enterprise software factory builder

**Architecture proposal · 12 December 2026 · Canberra**  
Start with a narrow promise. Give an agency a way to turn one difficult handoff into a repeatable, reviewable workflow using the systems it already trusts.

> **First demonstration**  
> A tester reports a missing course. An isolated worker reproduces the bug and hands an engineer one failing test, the evidence and a decision. Change the input to an unscreened support attachment and the factory stops **before** an agent sees it. Change the issue tracker and the same decision rules still apply.

[Interactive workshop](workshop.html) · [System map](system-map.svg) · [Builder and runtime](builder.md) · [Government and security](assurance.md) · [Pilot and teaching plan](pilot.md)

**For a ten-minute introduction**, open the workshop in a browser. Trace who can act, practise six decisions and adjust the review effort to find the break-even point. It runs offline with illustrative data. The sections below explain the design in depth.

## 1 · What are we building?

A **factory** is an organisation's versioned way of delivering a class of software changes. A **builder** helps a platform team define, check, simulate, install and improve many such workflows. One **run** handles one work item against a known version. One **attempt** is a particular execution of a step, including failed retries.

| Who | What they need from the product | What stays theirs |
|---|---|---|
| Agency platform team | Publish tested presets, approved adapters and permission limits | Hosting, identity, approved tools and support |
| Service team | Choose a preset, bind tools, add skills, dry-run a case and review the plan | Service intent, architecture, code and readiness |
| Delivery partners | Bring a repeatable pattern and leave behind usable configuration, tests and documentation | Their contracted delivery obligations |
| Security, privacy, records and assurance staff | Trace one action back to its authority and inspect exceptions | Risk advice, records rules and agency decisions |
| Executives and service owners | See which outcomes improved and what the change cost | Priorities, acceptable risk and the decision to expand |

### Where the Vite analogy works

A useful default works on day one. The team can inspect the resolved configuration, replace an integration, extend a stage and test locally. **The test of the abstraction is whether two agencies can run the same recipe with different tools and retain equivalent safeguards.** An integration that cannot enforce a required safeguard must fail validation or use an explicitly approved alternative.

| Builder concept | Example in Spinning Cogs |
|---|---|
| Project starter | `cogs init defect-reproduction` creates a small factory definition, fixture, owner file and tests |
| Plugin | A versioned package contributes a stage, a check, an adapter or a renderer with declared permissions |
| Adapter | Translates a capability such as `work.read` to Azure Boards, GitHub Issues, Linear or a fixture |
| Preset | Reusable stages, roles, gates and evidence requirements for a class of work |
| Build | Resolves compatible versions and policy into a signed, inspectable execution plan |
| Development loop | `cogs simulate` exercises fixtures with external writes disabled. `cogs explain` shows why an action was allowed or refused |
| Deployment | An agency installs an approved plan into its own runtime. Changes go through review |

All commands, names and contracts here are proposals. This design is independent of the current project implementation.

![How the builder, runtime, agency systems and evidence connect](system-map.svg)

**Read the map from the top.** The platform team builds the rules once. The coordinator applies them repeatedly. Workers return proposals. A separate component checks authority before calling any external system. Independent observations and human decisions determine what happens next.

## 2 · Redesign the lifecycle around decisions

Use three feedback loops. The **service loop** decides which problem merits attention. The **delivery loop** produces and tests a change. The **factory loop** checks whether the way we work is improving. They have different owners and time horizons.

```mermaid
flowchart TD
  signal["Service signals, policy requests, support"] --> screen["Screen data, deduplicate and route"]
  screen -->|incident| incident["Incident lead and existing response process"]
  screen -->|ordinary work| intent["Service owner confirms need, success measure and risk"]
  screen -->|unknown handling| hold["Hold for authorised review"]
  intent -->|no code needed| other["Content, training, process change or decline"]
  intent -->|software| plan["Agree examples, constraints and rollback"]
  plan --> base["Isolated workspace and baseline tests"]
  base --> change["Small patch, tests and draft docs"]
  change --> ci["Trusted build and automated checks"]
  ci -->|failed| rework["Return focused evidence or escalate"]
  rework -->|within budget| change
  ci -->|verified candidate| pr["Peer review and specialist review as required"]
  ci -->|same candidate| preview["Isolated preview, accessibility and user validation"]
  ci -->|same candidate| docs["Review changed guidance and runbook"]
  pr --> join["Check all required decisions on this version"]
  preview --> join
  docs --> join
  join -->|changes needed| rework
  join -->|merge permitted| merge["Protected merge and verify final build"]
  merge -->|changed inputs| recheck["Recheck affected controls and renew decisions"]
  recheck -->|failed| rework
  recheck -->|release evidence renewed| deploy
  merge -->|release evidence current| deploy["Authorised deployment with exposure controlled"]
  deploy --> expose["Release decision and staged exposure"]
  expose --> observe["Observe service outcome and guardrails"]
  observe -->|harm| restore["Pause, disable or recover"]
  restore --> incident
  observe -->|new learning| signal
  observe -->|review patterns| learn["Evaluate proposed factory changes offline"]
  learn -->|owner approves a new version| future["Install for future runs"]
```

The diagram shows the full destination. **The first pilot stops after reproducing a defect.** A missing approval, elapsed deadline or failed check never means consent. If an approval is unnecessary under the selected policy, record the rule that made it unnecessary.

### Who does what?

| Stage and systems | Useful automation | Human responsibility and evidence |
|---|---|---|
| 1. Discover · service desk, research, analytics, business requests | Aggregate permitted events, remove duplicates, link recurring problems. Send incidents directly to duty staff | Product manager verifies a real need, affected users and baseline. **Problem brief** |
| 2. Qualify · work tracker, service catalogue, data labels | Resolve owner, check allowed data and use case, flag sensitive or cross-service work | Triage lead resolves ambiguity and prioritises. Data owner resolves unknown handling. **Route and reason** |
| 3. Specify · tracker and design records | Draft acceptance examples, alternatives, dependencies, threat changes, accessibility checks and rollback | Service owner decides intended behaviour. Engineer challenges assumptions. **Change brief** |
| 4. Reproduce · Git, dependency mirror, sandbox | Pin source and tools, run baseline, reproduce with synthetic data. Distinguish environment failures from defects | Engineer accepts a reproducible test, requests information or ends the run. **Reproduction bundle** |
| 5. Implement · isolated branch | Propose the smallest patch, regression tests, documentation and operations changes together | Engineer owns approach and scope. **Diff and explanation** |
| 6. Verify · trusted CI, build registry | Build once per candidate, run independent tests, security and dependency checks, produce provenance and a software bill of materials | Engineering and security owners resolve failures or exceptions. **Candidate and check results** |
| 7. Validate · pull request, preview, UAT and documentation | Run independent checks concurrently. Publish a restricted preview after safety checks. Generate role-specific review requests | Code owner reviews the change. Users validate critical journeys. Content owner verifies guidance. **Decisions tied to this candidate** |
| 8. Integrate · protected Git branch and release pipeline | Verify required checks at merge. Rebuild and re-evaluate affected evidence if the integrated result changes | Maintainer accepts integration. Release owner separately decides readiness. **Merge reference and release manifest** |
| 9. Deploy and expose · pipeline, flags and operations | Promote verified bytes, check health, enable limited exposure if suitable. Rehearse recovery | Delegated operator authorises exposure, observes stop conditions and controls recovery. **Deployment and exposure receipts** |
| 10. Operate and retire · service monitoring, records and backlog | Compare to baseline, link incidents, remove old flags, propose follow-up work and retirement tasks | Owner checks benefits, unintended harm and support burden. On retirement, revoke access and manage data and records. **Outcome review** |

### Five changes to the original flow

1. **Test the premise first.** A log spike is evidence to investigate. It has no authority to order a code change.
2. **Bring assurance forward.** Decide data handling, security implications, accessibility and acceptance before coding. Verify the actual diff and environment again before a privileged action.
3. **Keep reviewers out of queues where possible.** Start documentation with the patch. Run checks concurrently. Offer a safe preview before merge if the agency permits it. Otherwise use protected staging after integration and hold release until user acceptance.
4. **Separate deployment, release and experimentation.** Deployment installs a build. Release exposes behaviour. A/B testing compares variants to answer a specific question. A bug fix can use a gradual release without an experiment. Do not randomise access to entitlements as a routine release technique.
5. **Finish at an outcome.** A merged pull request is an intermediate event. Confirm the service improved, close the loop with the reporter and retire temporary infrastructure.

## 3 · Follow one case through the factory

**Fictional staff service · COURSE-17 · synthetic data only.** The December filter omits a course starting at 00:15 on 1 December in Canberra. The stored UTC timestamp falls on 30 November. The user might reasonably expect venue time, their own time or UTC. Only the service owner can settle the requirement.

| Moment | What the system learns | Next decision |
|---|---|---|
| Intake | A screened fixture names the approved training service. No student identities are needed | Permit only a read of the specified source revision and disposable test execution |
| Reproduction | A course at `2026-11-30T13:15Z` belongs to December in `Australia/Sydney`. The month query omits it. Existing baseline checks pass | Show the owner the discrepancy. Confirm the rule is venue-local calendar month |
| Proposal | A change uses local calendar boundaries and converts those boundaries to UTC for the query | Request a small diff and cases just before, at and after each boundary, including a non-daylight-saving month |
| Review | An independent pipeline runs owner-approved examples. A tester validates filter results and keyboard navigation on the preview | A new commit invalidates the old candidate approval. Recheck the affected evidence before merge |
| Release | A verified build is deployed with the change disabled, then enabled for internal testers under the release plan | Pause exposure on a failed boundary check or a new access regression. Revert the flag or restore the previous build |
| Outcome | Compare incorrect month results in a fixed probe set and related support reports per 1,000 searches | Keep, adjust or reverse. Remove the temporary flag once stable |

**Counterfactuals to teach with**  
If the attachment contains an unclassified staff export, hold it at intake. If venue time is disputed, request clarification. If baseline tests cannot start, report an environment problem. Each of these is a useful outcome. None warrants a speculative patch.

### What the engineer actually sees

> **COURSE-17 · Reproduced · AI-assisted · Decision needed from the service owner**  
> The December filter drops a course at 00:15 Canberra time. The same record appears in November.  
> **Please confirm** whether the filter follows the venue's calendar.  
> **Evidence** · 1 failing boundary example · baseline passed · synthetic fixture · no repository write  
> **Available actions** · Confirm venue time · Request another example · Stop  
> **Details on demand** · Test diff · source revision · run log · policy decision

A reviewer receives the difference since their last decision. A business owner sees before and after behaviour. An investigator can follow the same run into restricted evidence. Generate each view from the same facts and label missing facts explicitly.

## 4 · Turn the ten selling points into tests

| Promise | Demonstration that would earn trust |
|---|---|
| Opinionated and flexible | Use one preset with two tracker adapters. A provider missing a required operation fails the build |
| Auditable | Pick a failed attempt at random. Reconstruct its authority, inputs, actions and outcome from one readable receipt |
| Customisable | Replace the team's reproduction skill and rerun the same fixtures. The new instructions cannot expand permissions |
| Existing AI investment | Show the permitted execution modes and costs. Run the workflow with a different approved provider or a human |
| Measurable | Include abandoned runs, corrections and review time in the comparison with ordinary work |
| Human communication | A reviewer can identify the decision, uncertainty and evidence without opening a transcript |
| Memory | Revoke access or supersede a source and demonstrate that retrieval stops, while managed records remain available to authorised staff |
| Improvement | Reproduce a recurring failure, test a proposed change on withheld cases and roll the change back |
| Cyber readiness | Show that an untrusted issue cannot grant a tool permission. Stop a running job and reconstruct the timeline |
| Better human work | Give time back to testing with users, mentoring and design. Check whether the review queue or after-hours work grew |

## 5 · What to borrow and what to test

| Reading | Design decision it informs | Question for a pilot |
|---|---|---|
| [No AI Slop manifesto](https://www.slopmanifesto.com/) | Budget reviewer attention and hold people responsible for outcomes | Can the reviewer explain the decision faster and still spot an error? |
| [Warp's guide](https://www.warp.dev/blog/a-guide-to-cloud-software-factories-for-engineering-leaders) and [Open Factory Spec](https://github.com/warpdotdev/open-factory-spec) | Reuse portable definitions where possible and evaluate changes to them | Does importing a definition preserve every permission and gate? |
| [Cloudflare's Astro triage case](https://blog.cloudflare.com/astro-issue-triage/) | Start with reproduction, use isolated handoffs and get feedback from the reporter | Does independent reproduction save time in our own environment? |
| [Factory](https://factory.com/) | Treat model choice, deployment flexibility and repository readiness as expected enterprise capabilities | Can the agency replace a provider and retain its evidence? |
| [Cortex's maturity model](https://www.cortex.io/post/enterprise-ai-software-factory-levels) | Expand autonomy by team, service and work type when ready | Which tasks should stay human-led indefinitely? |

These are a manifesto, supplier perspectives, an emerging specification and a case report. They provide design ideas. The [pilot](pilot.md) is how we test whether they help this agency.

**Recommended order** · [Design the builder](builder.md) → [Walk the assurance case](assurance.md) → [Teach and run the pilot](pilot.md)
