# Assurance and evaluation

[Wiki index](index.md) · [Verification](evidence.md) · [Execution roadmap](roadmap.md)

**Proposal for an agency trial.** The [enterprise blueprint](../spinning-cogs-blueprint/README.md#who-does-what) asks how a team can reuse its existing systems and still verify individual actions. The [working mind map](../spinning-cogs-blueprint/mind-map.md) captures design goals. Neither establishes approval for a particular deployment.

## Who authorises what?

The [assurance proposal](../spinning-cogs-blueprint/assurance.md) separates approval of an AI use case, approval of a factory version in a specific environment and approval of an individual change. A reviewer needs the subject of the decision, the evidence, the uncertainty and the action being requested. A previous decision about another revision cannot settle that question.

A useful record connects the run and attempt to the exact revision, authority, result and evidence. Operational logs help diagnose failures. A durable approval or evidence receipt answers a different question about who authorised an action. Keep private payloads outside the wiki. The [memory model](../spinning-cogs-blueprint/assurance.md#6--memory-and-controlled-improvement) distinguishes temporary context, handoffs, reviewed guidance and retained evidence.

## Decision records

**Accepted product direction, implementation pending.** Each automatic or human approval or review decision across factory stages will have a durable record. The [decision contract](../delivery-plan.md#decision-records-across-factory-stages) requires a run, stage, attempt and policy reference, the exact approved proposal or action version and its evidence, a timestamp, outcome and mandatory rationale. Human decisions include the authenticated reviewer's identity and authority. Automated records identify the applicable policy or rule and AI provenance, and separate the model's recommendation from the actual decision.

New plan versions, retries and superseding decisions must preserve prior records. Approval covers an exact proposal and scope. Changes or revoked authority require revalidation. Earlier history stays inspectable even if the original approval is no longer valid. See [planning review](roadmap.md#planning-and-approval) and the [current triage history limitation](triage.md#what-triage-records-about-a-decision).

## What would count as success?

In the [proposed 90-day trial](../spinning-cogs-blueprint/pilot.md), a worker reproduces a screened defect and hands an engineer a repeatable example. Start with approved synthetic cases. An independent reviewer should be able to reproduce the result on the named revision. Keep ordinary triage available during the assisted phase.

Measure total staff time, incorrect conclusions, review queues, costs and recovery effort. Include failures and timeouts in the comparison. A faster worker may still increase review burden. The [offline workshop](../spinning-cogs-blueprint/workshop.html) lets a team explore that trade-off using illustrative data. Its examples are teaching material.

## Further reading

Follow the [example adapter contract](../spinning-cogs-blueprint/builder.md#minimal-adapter-contract) to see how a decision could be tied to an exact action and subject. Compare it with the [installed pilot's actual limits](factories.md).
