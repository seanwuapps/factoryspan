import {
  intakes,
  codeHosts,
  inferenceProviders,
  nativeHarnesses,
} from "./providers.js";
import { z } from "zod";
const str = z.string(),
  flag = z.boolean(),
  num = z.number().int(),
  id = z.string().regex(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/);
const text = (n) => str.min(1).max(n);
const events = [
  ...new Set(Object.values(intakes).flatMap((provider) => provider.triggers)),
];
const triggers = z.array(z.enum(events)).min(1).max(events.length);
const org = z.object({ name: text(100), description: str.max(500) });
const intakeProvider = z.enum(Object.keys(intakes));
const codeForge = z.enum(Object.keys(codeHosts));
const repositoryHost = z.object({ codeForge });
const repositoryCursor = z.object({
  installation: num.nonnegative(),
  page: num.positive(),
});
const repository = z.object({
  codeForge,
  owner: text(200),
  name: text(100),
  repositoryId: num.positive().optional(),
});
const inference = z.object({
  provider: z.enum(Object.keys(inferenceProviders)).optional(),
  enabled: flag,
  baseUrl: text(500),
  model: text(160),
});
const harness = z.enum(Object.keys(nativeHarnesses));
const nativeModel = text(160).regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*(?:\[1m\])?$/);
const thinkingLevel = text(32).regex(/^[a-z][a-z0-9_-]*$/);
const enabled = z.literal(true).optional();
export const connectionPrompt = "Reply with exactly OK.";
// One record per line. Only known milestones and validated output may cross
// the boundary, never arbitrary CLI messages or partial model text.
export const inferenceTestEvent = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("prompt"),
    text: z.literal(connectionPrompt),
  }),
  z.strictObject({
    type: z.literal("progress"),
    stage: z.enum([
      "account/read",
      "model/list",
      "thread/start",
      "turn/start",
      "item/agentMessage/delta",
      "turn/completed",
      "auth status",
      "initialize",
      "--print",
      "result",
      "request",
    ]),
  }),
  z.strictObject({
    type: z.literal("result"),
    output: z.literal("OK"),
    tokens: num.nonnegative().optional(),
    testId: id,
  }),
  z.strictObject({ type: z.literal("error"), message: str }),
]);
export const harnessSelection = z.strictObject({
  harness,
  model: nativeModel,
  thinkingLevel: thinkingLevel.optional(),
});
export const harnessModel = z.object({
  id: nativeModel,
  name: text(160),
  thinkingLevels: z.array(thinkingLevel),
  defaultThinkingLevel: thinkingLevel.optional(),
  isDefault: flag.optional(),
});
const inferenceInput = z.union([
  harnessSelection.extend({
    provider: z.literal("native"),
    enabled,
  }),
  z.strictObject({
    provider: z.literal("codex"),
    enabled,
    model: nativeModel,
  }),
  inference
    .extend({
      enabled,
      provider: z
        .enum(
          Object.keys(inferenceProviders).filter(
            (p) => inferenceProviders[p].path,
          ),
        )
        .optional(),
      key: text(4096)
        .optional()
        .describe(
          "Write-only provider key. Omit to keep it for the same provider and endpoint.",
        ),
    })
    .strict(),
]);
const workflow = z.object({ name: text(70), reviewAll: flag.optional() });
const deploymentInput = workflow
  .extend({ id, revision: str.optional() })
  .strict();
const factory = workflow.extend({ id, revision: str, policy: str.optional() });
const settings = z.object({
  name: text(100),
  description: str.max(500).optional(),
  factory: id.describe("The single factory assigned to this project."),
  mode: z.enum(["sandbox", "live"]),
  intakeProvider: intakeProvider.optional(),
  repository: repository.nullable().optional(),
  teamKey: text(301).describe(
    "Linear team key or GitHub Issues owner/repository.",
  ),
  triggers,
  label: str.max(100).optional(),
});
const input = settings.extend({
  id,
  version: num
    .positive()
    .optional()
    .describe("Current project version, required when updating."),
  key: str
    .max(512)
    .optional()
    .describe("Linear personal API key. Omit on update to retain."),
  secret: str
    .max(512)
    .optional()
    .describe(
      "Webhook signing secret. Required when connecting a live project.",
    ),
});
const config = settings.extend({
  account: str.optional(),
  workspace: str.optional(),
  team: str.optional(),
  teamId: str.optional(),
  organisationId: str.optional(),
  labelId: str.optional(),
});
const project = config.extend({
  id,
  version: num.positive(),
  received: num.nullable(),
  routingConflict: flag.optional(),
});
const run = z.object({
  project: id,
  projectName: str,
  factoryName: str,
  version: num.positive(),
  repository: repository.nullable(),
  id: num,
  factory: id,
  revision: str,
  created: num,
  identifier: str,
  title: str,
  description: str,
  event: str,
  eventId: str,
  intakeProvider: intakeProvider.optional(),
  source: str.optional(),
  sample: flag.optional(),
  comment: str.optional(),
  category: str.optional(),
  risk: str.optional(),
  surfaces: str.array().optional(),
  assessment: z
    .object({
      model: str,
      thinkingLevel: thinkingLevel.optional(),
      provider: str,
      recommendation: str,
      questions: str.array(),
      reason: str,
      tokens: num.optional(),
      failed: flag,
    })
    .nullable()
    .optional(),
  context: str.optional(),
  status: z.enum([
    "intake",
    "triage",
    "review",
    "context",
    "accepted",
    "declined",
  ]),
  reason: str.nullable().optional(),
  benchmark: flag.optional(),
  history: z.array(z.object({ at: num, title: str, detail: str })),
});
const ok = z.object({ ok: z.literal(true) });
const state = z.object({
  org: org.extend({ setupComplete: flag, inferenceReviewed: flag }).optional(),
  legacyRepository: repository.optional(),
  requiredStep: z.enum(["organisation", "inference"]).optional(),
  inference: inference
    .extend({
      baseUrl: str.max(500),
      harness: harness.optional(),
      thinkingLevel: thinkingLevel.optional(),
      model: str.max(160),
      incomplete: flag.optional(),
    })
    .optional(),
  factories: factory.array(),
  projects: project.array(),
  assignments: z.array(
    z.object({
      project: id,
      factory: id,
      created: num,
      version: num.positive(),
    }),
  ),
  deployments: z.array(z.object({ factory: id, revision: str, created: num })),
  runs: run.array(),
  deliveries: z.array(
    z.object({
      id: num,
      factory: id,
      revision: str,
      project: id,
      version: num.positive(),
      delivery: str,
      received: num,
      event: str.nullable(),
      reason: str.nullable(),
      attempts: num,
      duplicates: num,
      status: z.enum([
        "queued",
        "processing",
        "retrying",
        "failed",
        "ignored",
        "duplicate",
        "created",
      ]),
      run: num.nullable(),
    }),
  ),
});
const login = z.union([
  z.object({ email: text(254), password: text(1024), setup: flag.optional() }),
  z.object({ demo: z.literal(true) }),
]);
const session = z.object({
  provider: str,
  setup: flag,
  demoEnabled: flag,
  email: str.optional(),
  demo: flag.optional(),
  hookBase: str,
});
export const routes = {
  session: {
    path: "/session",
    summary: "Inspect session and first-use setup",
    output: session,
    public: true,
  },
  login: {
    path: "/login",
    summary: "Start an admin or demo session",
    input: login,
    output: ok,
    public: true,
  },
  logout: {
    path: "/logout",
    summary: "Revoke this session",
    input: z.object({}),
    output: ok,
    public: true,
  },
  state: {
    path: "/state",
    summary:
      "Read organisation, projects, assignments, factories and run histories",
    output: state,
  },
  saveOrganisation: {
    path: "/org",
    summary: "Initialise or edit the organisation",
    input: org,
    output: ok,
  },
  confirmInference: {
    path: "/org/inference",
    summary: "Confirm the saved AI connection without changing credentials",
    input: z.object({ inference: z.literal("saved") }),
    output: ok,
  },
  completeSetup: {
    path: "/org/complete",
    summary: "Finish organisation setup with saved AI inference settings",
    input: z.object({ inference: z.literal("saved") }),
    output: ok,
  },
  discoverHarnesses: {
    path: "/inference/harnesses",
    summary:
      "Discover native CLIs, models and thinking levels without sending a prompt",
    input: z.strictObject({}),
    output: z.object({
      harnesses: z.array(
        z.object({
          id: harness,
          status: z.enum([
            "ready",
            "signed-out",
            "unavailable",
            "incompatible",
          ]),
          codexDefault: flag.optional(),
          models: z.array(harnessModel).optional(),
        }),
      ),
    }),
  },
  codexStatus: {
    path: "/inference/codex/status",
    summary:
      "Check the native Codex CLI for a ChatGPT login without sending a ticket",
    input: z.strictObject({}),
    output: z.object({ signedIn: flag }),
  },
  saveInference: {
    path: "/inference",
    summary:
      "Save inference settings. Supply the latest successful testId to save unchanged settings without another model call.",
    input: z.union(
      inferenceInput.options.map((shape) =>
        shape.extend({ testId: id.optional() }),
      ),
    ),
    output: ok,
  },
  testInference: {
    path: "/inference/test",
    summary:
      "Test without saving. Accept application/x-ndjson for live progress and a final result or error.",
    input: inferenceInput,
    output: ok,
    stream: inferenceTestEvent,
  },
  removeInference: {
    path: "/inference/remove",
    summary:
      "Remove stored credentials. Triage requires review until reconnected.",
    input: z.object({}),
    output: ok,
  },
  deployment: {
    path: "/deployments/{revision}",
    summary: "Review versioned factory files",
    output: z.record(str, str),
  },
  repositoryAccounts: {
    path: "/repository/accounts",
    summary: "List available code hosts and connected accounts",
    output: z.array(
      repositoryHost.extend({
        configured: flag,
        account: str.optional(),
        installUrl: str.optional(),
      }),
    ),
  },
  startRepositoryAuth: {
    path: "/repository/authorize",
    summary: "Start repository authorization in the current admin session",
    input: repositoryHost,
    output: z.object({ url: str }),
  },
  finishRepositoryAuth: {
    path: "/repository/callback",
    summary: "Consume a single-use repository authorization code",
    input: repositoryHost.extend({
      state: text(128),
      code: text(2048).optional(),
    }),
    output: ok,
  },
  disconnectRepository: {
    path: "/repository/disconnect",
    summary: "Remove the organisation's stored code host credentials",
    input: repositoryHost,
    output: z.object({ revoked: flag }),
  },
  listRepositories: {
    path: "/repository/list",
    summary: "List authorized repositories for a connected host",
    input: repositoryHost.extend({ cursor: repositoryCursor.optional() }),
    output: z.object({
      repositories: z.array(
        repository.extend({ repositoryId: num.positive(), private: flag }),
      ),
      next: repositoryCursor.optional(),
    }),
  },
  testRepository: {
    path: "/repository/test",
    summary:
      "Verify a public or authorized repository and read its default branch",
    input: repository,
    output: z.object({ defaultBranch: str }),
  },
  testConnection: {
    path: "/test",
    summary: "Test project intake without saving credentials",
    input,
    output: config,
  },
  saveProject: {
    path: "/projects",
    summary:
      "Create or update a project, its factory assignment, intake and repository",
    input,
    output: ok,
  },
  deploy: {
    path: "/deploy",
    summary: "Commit and activate a workflow for all assigned projects",
    input: deploymentInput,
    output: z.object({ revision: str }),
  },
  retryDelivery: {
    path: "/deliveries/retry",
    summary: "Requeue a failed delivery at its original revision",
    input: z.object({ id: num.positive() }),
    output: ok,
  },
  simulate: {
    path: "/simulate",
    summary: "Create a simulated ticket in a project",
    input: z.object({
      id: id.describe("Project ID"),
      title: text(300),
      description: str.max(5000),
    }),
    output: z.object({ id: num }),
  },
  decide: {
    path: "/decision",
    summary: "Add context, decide a review or toggle the benchmark flag",
    input: z.object({
      id: num,
      action: z.enum([
        "context",
        "accepted",
        "declined",
        "benchmark",
        "retriage",
      ]),
      note: str.max(5000).optional(),
    }),
    output: ok,
  },
};
function schema(shape, io = "output") {
  const { $schema, ...value } = z.toJSONSchema(shape, {
    target: "openapi-3.0",
    io,
  });
  return value;
}
const json = (schema) => ({ "application/json": { schema } });
const failure = {
  description: "Request rejected",
  content: json(schema(z.object({ error: str }))),
};
export function specification(cookieName = "cogs") {
  const paths = {};
  for (const [operationId, route] of Object.entries(routes)) {
    const parameters = route.path.includes("{revision}")
      ? [
          {
            name: "revision",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ]
      : [];
    const security = route.public
      ? [{ client: [] }]
      : [{ client: [], session: [] }];
    const operation = {
      operationId,
      summary: route.summary,
      parameters,
      security,
      responses: {
        200: {
          description: "Success",
          content: {
            ...json(schema(route.output)),
            ...(route.stream && {
              "application/x-ndjson": { schema: schema(route.stream) },
            }),
          },
        },
        default: failure,
      },
    };
    if (route.input)
      operation.requestBody = {
        required: true,
        content: json(schema(route.input, "input")),
      };
    paths["/api/v1" + route.path] = {
      [route.input ? "post" : "get"]: operation,
    };
  }
  for (const [idName, provider] of Object.entries(intakes)) {
    paths["/hooks/" + idName + "/{id}"] = {
      post: {
        operationId: idName + "Webhook",
        summary: "Receive a signed " + provider.name + " event for a project",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            description: "Project ID",
            schema: schema(id),
          },
          ...[
            provider.signatureHeader,
            provider.deliveryHeader,
            provider.eventHeader,
          ]
            .filter(Boolean)
            .map((name) => ({
              name,
              in: "header",
              required: true,
              schema: { type: "string" },
            })),
        ],
        requestBody: {
          required: true,
          content: json({ type: "object", additionalProperties: true }),
        },
        responses: {
          200: {
            description: "Acknowledged",
            content: json(schema(z.object({ received: flag }))),
          },
          default: failure,
        },
      },
    };
  }
  return {
    openapi: "3.0.3",
    info: {
      title: "Spinning Cogs",
      version: "1.0.0",
      description:
        "Send X-Cogs: 1 and keep the session cookie. Timestamps are Unix milliseconds.",
    },
    components: {
      securitySchemes: {
        client: {
          type: "apiKey",
          in: "header",
          name: "X-Cogs",
          description: "Enter 1",
        },
        session: { type: "apiKey", in: "cookie", name: cookieName },
      },
    },
    paths,
  };
}
