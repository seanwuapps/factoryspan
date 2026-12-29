import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { generate, publish, triage, runtimeConfig } from "@cogs/factory";
import {
  vault,
  intakeAdapters,
  check,
  InputError,
  inferenceAdapter,
  inferenceUrl,
} from "@cogs/connectors";
import {
  defaultInference,
  defaultIntake,
  intakes,
  nativeHarnesses,
} from "@cogs/contracts/providers";
const scope = "organisation:inference:v1";
// Hash the normalised connection, including the resolved key. Neither the
// credential nor its fingerprint goes to the browser in a test response.
const connectionFingerprint = (settings) =>
  createHash("sha256").update(JSON.stringify(settings)).digest("hex");
function incompleteInference(config) {
  if (config.provider === "native")
    return (
      !config.model?.trim() || !Object.hasOwn(nativeHarnesses, config.harness)
    );
  if (config.provider === "codex") return !config.model?.trim();
  return (
    !config.baseUrl?.trim() || !config.model?.trim() || !config.key?.trim()
  );
}
function initialState(request, now) {
  return {
    status: "intake",
    history: [
      {
        at: now,
        title: "Intake received",
        detail:
          request.identifier +
          " · " +
          (request.sample
            ? "Simulated event"
            : "Verified " +
              intakes[request.intakeProvider ?? defaultIntake].name +
              " webhook"),
      },
    ],
  };
}

const maxAttempts = 3;
const deliveryScope = (project, delivery, provider = defaultIntake) =>
  provider + ":" + project + ":" + delivery;

export async function processDeliveries(
  db,
  secrets,
  intakeFor = intakeAdapters(),
  now = Date.now(),
) {
  const jobs = await db.claimDeliveries(now, maxAttempts);
  await Promise.all(
    jobs.map(async (job) => {
      let request, reason;
      try {
        request = secrets.open(
          deliveryScope(job.project, job.delivery, job.config.intakeProvider),
          job.payload,
        );
        const intake = intakeFor(job.config.intakeProvider);
        ({ request, reason } = await intake.resolve(request, job.config, () =>
          secrets.open(job.project, job.credentials),
        ));
        if (request)
          request.intakeProvider = job.config.intakeProvider ?? defaultIntake;
      } catch (error) {
        const retry = job.attempts < maxAttempts;
        return db.finishDelivery(job, {
          status: retry ? "retrying" : "failed",
          reason:
            error instanceof InputError
              ? "Parent issue lookup failed"
              : "Could not read delivery or credentials",
          due: retry ? now + (job.attempts === 1 ? 5000 : 30000) : null,
        });
      }
      if (!request)
        return db.finishDelivery(job, { status: "ignored", reason });
      return db.finishDelivery(
        job,
        { request },
        initialState(request, job.received),
      );
    }),
  );
  return jobs.length;
}

export function openStore(
  dir,
  key,
  db,
  {
    infer = inferenceAdapter(),
    intakeFor = intakeAdapters(),
    demo = false,
  } = {},
) {
  const secrets = vault(key);
  async function settings() {
    const blob = await db.inference();
    return blob ? secrets.open(scope, blob) : undefined;
  }
  async function inferenceSummary() {
    const config = await settings();
    if (!config) return;
    const { baseUrl, model, provider } = config;
    const incomplete = incompleteInference(config);
    return {
      baseUrl: baseUrl ?? "",
      model: model ?? "",
      ...(provider === "native" && {
        harness: config.harness,
        thinkingLevel: config.thinkingLevel,
      }),
      enabled: config.enabled === true && !incomplete,
      provider,
      ...(incomplete && { incomplete: true }),
    };
  }
  function routeKey(config) {
    if (config.mode !== "live") return;
    const provider = config.intakeProvider ?? defaultIntake;
    return provider + ":" + intakeFor(provider).route(config);
  }
  function validateRoute(projects, id, config) {
    const key = routeKey(config);
    check(
      !key || !projects.some((p) => p.id !== id && routeKey(p) === key),
      "Another live project uses this intake source. Choose a different source or switch it to sandbox mode.",
      409,
    );
  }
  async function checkRoute(id, config) {
    validateRoute(await db.currentProjects(), id, config);
  }
  async function saveProject(id, config, credentials, previous) {
    const encrypted = credentials ? secrets.seal(id, credentials) : null;
    const saved = await db.saveProject(
      id,
      config,
      encrypted,
      previous,
      (projects) => validateRoute(projects, id, config),
    );
    check(saved, "Project changed. Reopen the editor.", 409);
  }
  async function snapshot() {
    const [state, inference] = await Promise.all([
      db.snapshot(),
      inferenceSummary(),
    ]);
    // Old factories could listen on identical scopes. Keep all their data,
    // but pause both endpoints until an administrator resolves the overlap.
    const routes = new Map();
    for (const project of state.projects) {
      const key = routeKey(project);
      if (!key) continue;
      const prior = routes.get(key);
      if (prior) prior.routingConflict = project.routingConflict = true;
      routes.set(key, project);
    }
    return { ...state, inference };
  }
  async function connection(input) {
    check(await db.org(), "Create the organisation first.");
    check(input.enabled !== false, "AI is required for triage.");
    const { provider, model: modelId } = input;
    if (provider === "native") {
      const { harness, thinkingLevel } = input;
      return { provider, harness, model: modelId, thinkingLevel };
    }
    if (provider === "codex") return { provider, model: modelId };
    const baseUrl = inferenceUrl(input.baseUrl, provider);
    const model = modelId.trim();
    const previous = await settings();
    const key =
      input.key?.trim() ||
      (previous?.baseUrl === baseUrl &&
        (previous.provider ?? defaultInference) ===
          (provider ?? defaultInference) &&
        previous.key);
    check(
      key && /^[!-~]+$/.test(key),
      "Enter a valid API key for this endpoint.",
    );
    check(
      model && !model.includes(key) && !baseUrl.includes(key),
      "Use a model ID and endpoint without the API key.",
    );
    return { provider, baseUrl, model, key };
  }
  /** @param {(stage: string) => void} [onProgress] */
  async function testConnection(input, onProgress) {
    const next = { ...(await connection(input)), enabled: true };
    const answer = await infer.testConnection(next, onProgress);
    return { ...answer, fingerprint: connectionFingerprint(next) };
  }
  /** @param {string} [verifiedFingerprint] */
  async function configure(input, verifiedFingerprint) {
    const next = { ...(await connection(input)), enabled: true };
    if (input.testId) {
      check(
        verifiedFingerprint === connectionFingerprint(next),
        "Settings changed or the test is no longer current. Test the connection again.",
        409,
      );
    } else {
      await infer.testConnection(next);
    }
    await db.saveInference(secrets.seal(scope, next));
  }
  async function deploy(id, config, previous) {
    const files = generate(config);
    const deployed = runtimeConfig(files);
    const revision = await db.activate(id, deployed, files, previous, () =>
      publish(join(dir, "factories", id), files, id),
    );
    check(revision, "Settings changed. Reopen the editor.", 409);
    return revision;
  }
  async function intake(f, request, delivery, now = Date.now()) {
    const initial = initialState(request, now);
    const id = await db.intake(f, request, delivery, now, initial);
    check(id !== undefined, "Deployment changed. Retry delivery.", 409);
    return id;
  }
  const advanceStep = (now) => advance(db, now, secrets, infer, demo);
  async function decide(id, action, note) {
    const now = Date.now();
    const change = (changes, title, detail, due = null) => ({
      changes,
      entry: { at: now, title, detail },
      due,
    });
    const count = await db.transition(id, now, (r) => {
      if (action === "benchmark") {
        return change(
          { benchmark: !r.benchmark },
          r.benchmark ? "Benchmark flag removed" : "Flagged for benchmarking",
          "Admin decision",
          r.due,
        );
      }
      if (action === "retriage") {
        check(
          !["intake", "triage"].includes(r.status),
          "Triage is already running.",
          409,
        );
        return change(
          {
            status: "triage",
            reason: null,
            assessment: null,
            category: undefined,
            risk: undefined,
            surfaces: undefined,
          },
          "Triage requested again",
          "Admin requested a new assessment using current organisation settings.",
          now,
        );
      }
      check(
        ["review", "context"].includes(r.status),
        "This run is no longer waiting.",
        409,
      );
      check(note, "Enter a reason or context.");
      if (action === "context") {
        return change(
          {
            context: [r.context, note].filter(Boolean).join("\n"),
            status: "triage",
            reason: null,
            assessment: null,
            category: undefined,
            risk: undefined,
            surfaces: undefined,
          },
          "Context added",
          note,
          now + 2000,
        );
      } else {
        check(
          action === "declined" ||
            (action === "accepted" && r.status === "review"),
          "Invalid decision",
        );
        return change(
          { status: action, reason: note },
          action === "accepted" ? "Accepted by admin" : "Declined by admin",
          note,
        );
      }
    });
    check(count, "Unknown run", 404);
  }
  return {
    db,
    secrets,
    deploy,
    intake,
    advance: advanceStep,
    decide,
    org: db.org,
    saveOrg: db.saveOrg,
    factory: db.factory,
    project: db.project,
    saveProject,
    checkRoute,
    processDeliveries: (now) => processDeliveries(db, secrets, intakeFor, now),
    async receive(f, { event, reason, request, sameWorkspace }, delivery) {
      await checkRoute(f.id, f.config);
      const received = Date.now();
      const accepted = await db.receive(
        f,
        {
          delivery,
          event,
          eventKey: request
            ? createHash("sha256").update(request.eventId).digest("hex")
            : null,
          reason,
          received,
          status: request ? "queued" : "ignored",
          payload: request
            ? secrets.seal(
                deliveryScope(f.id, delivery, f.config.intakeProvider),
                request,
              )
            : null,
          due: request ? received : null,
        },
        sameWorkspace,
      );
      check(accepted, "Deployment changed. Retry delivery.", 409);
    },
    snapshot,
    inferenceSummary,
    testConnection,
    configure,
    deploymentFiles: db.deploymentFiles,
  };
}

export function simulate(
  store,
  f,
  title,
  description,
  now = Date.now(),
  number = undefined,
) {
  const eventId = randomUUID();
  return store.intake(
    f,
    {
      event: f.config.triggers[0],
      eventId,
      identifier: number ? "SIM-" + number : undefined,
      title,
      description,
      sample: true,
    },
    eventId,
    now,
  );
}

export async function seed(store) {
  await store.saveOrg("Acme Studio", "Product development");
  const id = randomUUID();
  await store.deploy(id, { name: "Software delivery", reviewAll: false });
  const projectId = randomUUID();
  await store.saveProject(projectId, {
    name: "Acme Dashboard",
    description: "Reports and billing for Acme customers",
    factory: id,
    teamKey: "ENG",
    mode: "sandbox",
    triggers: ["issue_created"],
  });
  const f = await store.project(projectId);
  const examples = [
    [
      "Add CSV export to reports",
      "Export the current filtered view as a UTF-8 CSV file.",
    ],
    [
      "Fix missing avatars in search",
      "A user without a photo should display initials.",
    ],
    [
      "Update API documentation",
      "Include an example of filtering by date in the quickstart.",
    ],
    ["Improve dashboard loading", ""],
    [
      "Add keyboard shortcuts to inbox",
      "Allow users to navigate the inbox with J and K.",
    ],
    [
      "Fix billing page timeout",
      "The invoices list fails after ten seconds on large accounts.",
    ],
    [
      "Add dark mode to workspace",
      "Use system appearance when the theme is set to automatic.",
    ],
    [
      "Support SSO for team members",
      "Allow members to sign in using the corporate identity provider.",
    ],
  ];
  for (const [i, [title, description]] of examples.entries()) {
    const now = Date.now() - [1805, 920, 486, 212, 88, 41, 14, 3][i] * 60000;
    await simulate(store, f, title, description, now, 101 + i);
    await store.advance(now + 2000);
    await store.advance(now + 5500);
  }
}
function outcome(result, now, assessment) {
  const title = {
    review: "Review required",
    context: "Context requested",
    accepted: "Accepted",
  }[result.status];
  const detail = [
    assessment &&
      (assessment.failed
        ? "Inference failed"
        : "AI recommendation: " + assessment.recommendation) +
        " · " +
        assessment.provider +
        " / " +
        assessment.model +
        (assessment.thinkingLevel
          ? " · " + assessment.thinkingLevel + " thinking"
          : "") +
        (assessment.tokens !== undefined
          ? " · " + assessment.tokens + " tokens"
          : ""),
    result.reason,
    ...(assessment?.questions || []),
  ]
    .filter(Boolean)
    .join("\n");
  return {
    changes: {
      ...result,
      assessment: assessment ?? null,
      pendingAI: undefined,
    },
    entry: { at: now, title, detail },
    due: null,
  };
}

function assessed(r, metadata, answer, now) {
  const local = triage(r, r.config);
  const risk =
    local.risk === "High" || answer.risk === "High" ? "High" : "Standard";
  const needsContext =
    local.status === "context" || answer.recommendation === "context";
  const review =
    r.config.reviewAll || risk === "High" || answer.recommendation === "review";
  const status = needsContext ? "context" : review ? "review" : "accepted";
  const policy =
    local.status !== "accepted" && local.status === status
      ? local.reason
      : status === "review" && answer.risk === "High"
        ? "High risk requires an admin decision."
        : "";
  const { category, surfaces, ...assessment } = answer;
  return outcome(
    {
      status,
      risk,
      category,
      surfaces,
      reason: [answer.reason, policy].filter(Boolean).join(" "),
    },
    now,
    { ...metadata, ...assessment, failed: false },
  );
}
function failed(r, metadata, reason, now) {
  return outcome({ ...triage(r, r.config), status: "review", reason }, now, {
    ...metadata,
    failed: true,
    reason,
    questions: [],
    recommendation: "review",
  });
}

export async function advance(
  db,
  now = Date.now(),
  secrets,
  infer = inferenceAdapter(),
  demo = false,
) {
  const blob = await db.inference();
  const config = blob ? secrets.open(scope, blob) : null;
  const jobs = [];
  // A committed lease keeps the run visible and releases row locks before I/O.
  // An interrupted request goes to review instead of charging for an automatic replay.
  const count = await db.transition(
    null,
    now,
    (r) => {
      if (r.status === "intake")
        return {
          changes: { status: "triage" },
          entry: {
            at: now,
            title: "Triage started",
            detail: "Checking context and sensitive scope.",
          },
          due: now + 3500,
        };
      check(r.status === "triage", "Invalid scheduled stage");
      if (r.pendingAI)
        return failed(
          r,
          r.pendingAI,
          "The worker stopped before finishing inference. Retry triage or review manually.",
          now,
        );
      // Only the isolated demo runs without a provider.
      if (demo) return outcome(triage(r, r.config), now);
      if (config?.enabled !== true || incompleteInference(config))
        return failed(
          r,
          { model: config?.model || "Unconfigured", provider: "Unconfigured" },
          "Connect and verify an AI provider in organisation setup, then rerun triage.",
          now,
        );
      const metadata = {
        model: config.model,
        ...(config.thinkingLevel && { thinkingLevel: config.thinkingLevel }),
        provider:
          config.provider === "native"
            ? nativeHarnesses[config.harness].name
            : config.provider === "codex"
              ? "Codex CLI"
              : new URL(config.baseUrl).hostname,
      };
      const due = now + 60000;
      jobs.push({ r, metadata, due });
      return {
        changes: { pendingAI: metadata },
        entry: {
          at: now,
          title: "AI assessment started",
          detail: metadata.provider + " · " + metadata.model,
        },
        due,
      };
    },
    config?.enabled
      ? ["native", "codex"].includes(config.provider)
        ? 1
        : 3
      : 100,
  );
  await Promise.all(
    jobs.map(async ({ r, metadata, due }) => {
      let result;
      try {
        const answer = await infer(config, r);
        check(
          blob.equals((await db.inference()) ?? Buffer.alloc(0)),
          "AI settings changed during assessment. Retry triage.",
        );
        result = assessed(r, metadata, answer, Date.now());
      } catch (error) {
        result = failed(
          r,
          metadata,
          error instanceof InputError
            ? error.message
            : "Inference failed. Retry triage or review manually.",
          Date.now(),
        );
      }
      await db.transition(r.id, Date.now(), (current) =>
        current.status === "triage" && current.pendingAI && current.due === due
          ? result
          : null,
      );
    }),
  );
  return count;
}
