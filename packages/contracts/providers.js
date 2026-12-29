// Browser-safe provider metadata. Credentials and transports stay server-side.
export const defaultIntake = "linear";
export const intakes = {
  linear: {
    name: "Linear",
    triggers: ["issue_created", "comment_reply", "issue_labeled"],
    signatureHeader: "Linear-Signature",
    deliveryHeader: "Linear-Delivery",
    eventHeader: undefined,
    requiresKey: true,
    scopeLabel: "Team key",
    placeholder: "ENG",
    maxLength: 24,
    filter: ({ teamId, organisationId, labelId }, event) => ({
      teamId,
      organisationId,
      ...(event === "issue_labeled" ? { labelId } : {}),
    }),
  },
  github: {
    name: "GitHub Issues",
    triggers: ["issue_created", "issue_labeled"],
    signatureHeader: "X-Hub-Signature-256",
    deliveryHeader: "X-GitHub-Delivery",
    eventHeader: "X-GitHub-Event",
    requiresKey: false,
    scopeLabel: "Issues repository",
    placeholder: "owner/repository",
    maxLength: 301,
    filter: ({ teamKey, label }, event) => ({
      repository: teamKey,
      ...(event === "issue_labeled" ? { label } : {}),
    }),
  },
};

export const codeHosts = {
  github: { name: "GitHub" },
  gitlab: { name: "GitLab" },
};

export const defaultInference = "openai-compatible";
// Only these identifiers cross the API. Executable resolution stays on the host.
export const nativeHarnesses = {
  "codex-bundled": { name: "Codex CLI · Bundled", family: "codex" },
  "codex-path": { name: "Codex CLI · System", family: "codex" },
  "codex-windows": { name: "Codex CLI · Windows", family: "codex" },
  "codex-configured": { name: "Codex CLI · Configured", family: "codex" },
  "claude-path": { name: "Claude Code · System", family: "claude" },
  "claude-windows": { name: "Claude Code · Windows", family: "claude" },
};

export const inferenceProviders = {
  native: { name: "Native CLI · Auto-detect", baseUrl: "" },
  // Existing connections keep using the configured or bundled Codex CLI.
  codex: {
    name: "Codex CLI · ChatGPT subscription",
    baseUrl: "",
  },
  "openai-compatible": {
    name: "OpenAI-compatible",
    path: "/chat/completions",
    baseUrl: "",
  },
  anthropic: {
    name: "Anthropic Messages",
    path: "/messages",
    baseUrl: "https://api.anthropic.com/v1",
  },
};
