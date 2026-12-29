import { defaultIntake } from "@cogs/contracts/providers";

// The project snapshot is newest first, so the first run also orders each group.
export function groupByTicket(runs) {
  const groups = new Map();
  for (const run of runs) {
    const source = run.sample
      ? "sample:" + run.identifier
      : run.source
        ? (run.intakeProvider ?? defaultIntake) + ":" + run.source
        : "identifier:" + run.identifier;
    const key = (run.project ?? "") + ":" + source;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(run);
  }
  return groups;
}
