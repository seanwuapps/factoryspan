import { defaultIntake } from "@cogs/contracts/providers";
import { check } from "./errors.js";
import { linear, linearIntake } from "./linear.js";
import { githubIssues } from "./github-issues.js";

// Each adapter validates its own scope, authenticates the raw request, and
// produces a minimal ticket or an ignore reason. Only resolve may do worker I/O.
export function intakeAdapters(overrides = {}) {
  const adapters = {
    linear: linearIntake(linear()),
    github: githubIssues,
    ...overrides,
  };
  return (id = defaultIntake) => {
    check(Object.hasOwn(adapters, id), "Unknown intake provider.");
    return adapters[id];
  };
}
