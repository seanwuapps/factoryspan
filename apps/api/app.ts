import {
  specification,
  routes,
  inferenceTestEvent,
  connectionPrompt,
} from "@cogs/contracts";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import type { database } from "@cogs/database";
import { Hono, type Context } from "hono";
import { stream } from "hono/streaming";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { secureHeaders } from "hono/secure-headers";
import { bodyLimit } from "hono/body-limit";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { rateLimiter } from "hono-rate-limiter";
import { getConnInfo } from "@hono/node-server/conninfo";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import {
  authProvider,
  intakeAdapters,
  createLogger,
  repositoryAdapter,
  repositoryProviders,
  InputError,
  inferenceAdapter,
  codexStatus,
  discoverHarnesses,
} from "@cogs/connectors";
import { defaultIntake, intakes } from "@cogs/contracts/providers";
import { openStore, seed, simulate } from "./store.js";
import { requiredSetupStep } from "./organisation.js";
import { repositoryAccess } from "./repository-access.js";
import { basicAuth } from "hono/basic-auth";
import { HTTPException } from "hono/http-exception";

export const root = fileURLToPath(new URL("../../", import.meta.url));
type Store = ReturnType<typeof openStore>;
type Session = {
  email: string;
  demo: boolean;
  until: number;
  remote: boolean;
  repositoryAuth?: {
    codeForge: string;
    state: string;
    verifier: string;
    redirect: string;
    until: number;
  };
  inferenceTest?: { id: string; fingerprint?: string };
};
type ApiEnv = {
  Bindings: { tunnel?: boolean };
  Variables: { store: Store; session: Session | undefined; token: string };
};
type Body = Record<string, unknown>;

function check(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw new InputError(message, status);
}
function field(value: unknown, max = 100, optional = false) {
  check(
    typeof value === "string" &&
      (optional || value.trim()) &&
      value.length <= max,
    "Check required fields and lengths.",
  );
  return value.trim();
}
const limit = (limit: number) =>
  rateLimiter<ApiEnv>({
    windowMs: 60000,
    limit,
    standardHeaders: "draft-6",
    keyGenerator: (c) =>
      c.env ? (getConnInfo(c).remote.address ?? "local") : "local",
    message: { error: "Too many attempts. Wait a minute." },
  });
const maxBody = (maxSize: number) =>
  bodyLimit({
    maxSize,
    onError: (c) => c.json({ error: "Invalid body." }, 400),
  });
function requireJson(c: Context) {
  check(
    c.req.header("Content-Type")?.split(";")[0].trim().toLowerCase() ===
      "application/json",
    "JSON required",
  );
  check(
    (c.req.header("Content-Encoding") ?? "identity").toLowerCase() ===
      "identity",
    "Unsupported encoding",
    415,
  );
}
async function readBody(c: Context): Promise<Body> {
  requireJson(c);
  const data = await c.req.json<Body>().catch(() => null);
  check(
    data && typeof data === "object" && !Array.isArray(data),
    "Invalid body.",
  );
  const route = Object.values(routes).find(
    (r) => c.req.path === "/api/v1" + r.path || c.req.path === "/api" + r.path,
  );
  if (route && "input" in route) {
    const parsed = route.input.safeParse(data);
    check(
      parsed.success,
      "Invalid request field: " +
        (parsed.error?.issues[0]?.path.join(".") || "body"),
    );
    return parsed.data;
  }
  return data;
}

export function createApp({
  env = process.env,
  dir = join(root, ".cogs"),
  intakeFor = intakeAdapters(),
  logger = createLogger(env.COGS_LOG_PROVIDER, dir),
  repositoryFor = repositoryAdapter,
  providers = repositoryProviders(env),
  infer = inferenceAdapter(),
  tunnel,
  db,
  key,
}: {
  db: ReturnType<typeof database>;
  key: Buffer;
  env?: NodeJS.ProcessEnv;
  dir?: string;
  intakeFor?: ReturnType<typeof intakeAdapters>;
  logger?: ReturnType<typeof createLogger>;
  repositoryFor?: typeof repositoryAdapter;
  providers?: ReturnType<typeof repositoryProviders>;
  infer?: ReturnType<typeof inferenceAdapter>;
  tunnel?: { host: string; password: string };
}) {
  const app = new Hono<ApiEnv>();
  const publicUrl = env.PUBLIC_URL?.replace(/\/$/, "") || "";
  check(
    !publicUrl || /^https:\/\/[^/]+$/.test(publicUrl),
    "Use an HTTPS origin for PUBLIC_URL.",
  );
  check(
    !publicUrl || (env.COGS_MASTER_KEY && env.AUTH_PROVIDER === "supabase"),
    "HTTPS console requires Supabase and an external encryption key.",
  );
  const allowed = publicUrl
    ? [new URL(publicUrl).hostname]
    : ["127.0.0.1", "localhost", "[::1]"];
  const hookBase = (
    env.HOOK_ORIGIN ||
    publicUrl ||
    (tunnel ? "https://" + tunnel.host : "")
  ).replace(/\/$/, "");
  const store = openStore(dir, key, db, { infer, intakeFor });
  const repositories = repositoryAccess(store, providers, repositoryFor);
  const auth = authProvider(env, store.db);
  const sessions = new Map<string, Session>();
  const demoEnabled = env.ENABLE_DEMO !== "false" && !publicUrl && !tunnel;
  let demo: Store | undefined, demoDir: string | undefined;
  let seeding: Promise<void> | undefined;
  async function seedDemo() {
    const isolated = await db.isolated();
    try {
      demoDir = mkdtempSync(join(tmpdir(), "cogs-demo-"));
      const workspace = openStore(demoDir, randomBytes(32), isolated, {
        demo: true,
      });
      await seed(workspace);
      demo = workspace;
    } catch (error) {
      await isolated.dispose();
      throw error;
    }
  }
  const cookieName = (c: Context<ApiEnv>) =>
    publicUrl || c.env?.tunnel
      ? "__Host-cogs"
      : env.COGS_DEV === "1"
        ? "cogs-dev"
        : "cogs";
  const cookie = (c: Context<ApiEnv>) =>
    ({
      httpOnly: true,
      sameSite: "Strict",
      secure: !!publicUrl || !!c.env?.tunnel,
      path: "/",
    }) as const;

  app.use(
    secureHeaders({
      strictTransportSecurity: !!publicUrl,
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"],
        ...(publicUrl ? { upgradeInsecureRequests: [] } : {}),
      },
    }),
  );

  if (tunnel) {
    check(
      !publicUrl &&
        /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(tunnel.host) &&
        tunnel.password.length >= 20,
      "Invalid tunnel host or password.",
    );
    const signedHook = new RegExp(
      "^/hooks/(" + Object.keys(intakes).join("|") + ")/[a-f0-9-]{36}$",
    );
    const requirePassword = basicAuth({
      username: "cogs",
      password: tunnel.password,
      realm: "Spinning Cogs",
    });
    app.use("*", async (c, next) => {
      if (!c.env?.tunnel) return next();
      c.header("Cache-Control", "private, no-store");
      const url = new URL(c.req.url);
      check(url.hostname === tunnel.host, "Unrecognised host", 403);
      if (c.req.header("X-Forwarded-Proto") !== "https")
        return c.redirect(
          "https://" + tunnel.host + url.pathname + url.search,
          308,
        );
      c.header("Strict-Transport-Security", "max-age=31536000");
      // The webhook handler checks the provider signature on the original body.
      if (c.req.method === "POST" && signedHook.test(c.req.path)) return next();
      return requirePassword(c, next);
    });
  }
  app.get("/openapi.json", (c) => c.json(specification(cookieName(c))));
  app.get("/health", (c) => c.json({ ok: true }));
  app.get("/ready", async (c) => {
    try {
      await db.ready();
      return c.json({ ok: true });
    } catch {
      return c.json({ ok: false }, 503);
    }
  });
  app.get("/docs", (c) =>
    c.html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Spinning Cogs API</title>
  <link rel="stylesheet" href="/docs/swagger-ui.css"></head><body><div id="docs"></div>
  <script src="/docs/swagger-ui-bundle.js"></script><script src="/docs/init.js"></script></body></html>`),
  );
  app.get("/docs/init.js", (c) =>
    c.body(
      'SwaggerUIBundle({url:"/openapi.json",dom_id:"#docs",validatorUrl:null,withCredentials:true,requestInterceptor:r=>{r.headers["X-Cogs"]="1";return r}})',
      200,
      { "Content-Type": "text/javascript" },
    ),
  );
  for (const file of ["swagger-ui.css", "swagger-ui-bundle.js"]) {
    const source = fileURLToPath(
      import.meta.resolve("swagger-ui-dist/" + file),
    );
    app.get("/docs/" + file, (c) =>
      c.body(readFileSync(source), 200, {
        "Content-Type": file.endsWith("css") ? "text/css" : "text/javascript",
      }),
    );
  }

  // Authenticate the original bytes before parsing or dispatching any event.
  app.post("/hooks/:provider/:id", maxBody(1024 * 1024), async (c) => {
    const id = c.req.param("id");
    const provider = c.req.param("provider");
    check(Object.hasOwn(intakes, provider), "Unknown provider", 404);
    const project = await store.project(id);
    check(
      project?.config.mode === "live" &&
        (project.config.intakeProvider ?? defaultIntake) === provider,
      "Unknown project",
      404,
    );
    requireJson(c);
    const { secret } = store.secrets.open(id, project.credentials);
    const payload = intakeFor(provider).receive(
      Buffer.from(await c.req.arrayBuffer()),
      c.req.raw.headers,
      secret,
      project.config,
    );
    const delivery = field(
      c.req.header(intakes[provider as keyof typeof intakes].deliveryHeader),
    );
    await store.receive(project, payload, delivery);
    return c.json({ received: true });
  });

  // Serve only static content on the cross-site redirect. The callback POST
  // below requires both the regular admin session and the client header.
  app.get("/api/repository/callback/:provider", (c) => {
    check(
      Object.hasOwn(providers, c.req.param("provider")),
      "Unknown code host.",
      404,
    );
    c.header("Cache-Control", "no-store");
    c.header("Referrer-Policy", "no-referrer");
    return c.html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Connect repository · Spinning Cogs</title></head>
      <body><p>Connecting account…</p><script src="/api/repository-callback.js"></script></body></html>`);
  });
  app.get("/api/repository-callback.js", (c) =>
    c.body(readFileSync(join(root, "apps/api/repository-callback.js")), 200, {
      "Content-Type": "text/javascript",
      "Cache-Control": "no-store",
    }),
  );

  const api = new Hono<ApiEnv>();
  api.use(
    "/*",
    async (c, next) => {
      c.header("Cache-Control", "no-store");
      check(
        !!c.env?.tunnel || allowed.includes(new URL(c.req.url).hostname),
        "Unrecognised host",
        403,
      );
      check(c.req.header("X-Cogs") === "1", "Missing client header", 403);
      const token = getCookie(c, cookieName(c)) ?? "";
      c.set("token", token);
      const session = sessions.get(token);
      if (
        session &&
        session.remote === !!c.env?.tunnel &&
        session.until > Date.now()
      )
        c.set("session", session);
      await next();
    },
    maxBody(128 * 1024),
  );
  api.get("/session", async (c) =>
    c.json({
      provider: auth.name,
      setup: !c.env?.tunnel && (await auth.setup()),
      demoEnabled,
      email: c.var.session?.email,
      demo: c.var.session?.demo,
      hookBase,
    }),
  );
  api.post("/login", limit(10), async (c) => {
    const body = await readBody(c);
    check(!c.env?.tunnel || !body.setup, "Initialise the admin locally.", 403);
    const isDemo = demoEnabled && body.demo === true;
    let email: string;
    if (isDemo) {
      if (!demo)
        await (seeding ??= seedDemo().finally(() => {
          seeding = undefined;
        }));
      email = "demo@acme.example";
    } else {
      const name = field(body.email, 254).toLowerCase();
      check(
        /^\S+@\S+\.\S+$/.test(name) &&
          typeof body.password === "string" &&
          body.password.length <= 1024,
        "Enter valid credentials.",
      );
      email = await auth.login(name, body.password, body.setup === true);
    }
    const token = randomBytes(32).toString("hex");
    const seconds = 3600;
    sessions.delete(c.var.token);
    sessions.set(token, {
      remote: !!c.env?.tunnel,
      email,
      demo: isDemo,
      until: Date.now() + seconds * 1000,
    });
    setCookie(c, cookieName(c), token, { ...cookie(c), maxAge: seconds });
    return c.json({ ok: true });
  });
  api.post("/logout", (c) => {
    sessions.delete(c.var.token);
    deleteCookie(c, cookieName(c), cookie(c));
    return c.json({ ok: true });
  });

  api.use("/*", async (c, next) => {
    const session = c.var.session;
    check(session, "Sign in again.", 401);
    const workspace = session.demo ? demo : store;
    check(workspace, "Sign in again.", 401);
    c.set("store", workspace);
    await next();
  });
  api.get("/state", async (c) => {
    const state = await c.var.store.snapshot();
    const requiredStep =
      c.var.store === store
        ? requiredSetupStep(state.org, state.inference)
        : undefined;
    return c.json({ ...state, requiredStep });
  });
  for (const path of ["/org/inference", "/org/complete"]) {
    api.post(path, async (c) => {
      check(c.var.store === store, "Sign in as the organisation admin.", 403);
      await readBody(c);
      check(
        (await store.inferenceSummary())?.enabled,
        "Connect and verify an AI provider first.",
        409,
      );
      check(
        await db.saveSetupProgress({ complete: path === "/org/complete" }),
        "Review your AI inference settings first.",
        409,
      );
      return c.json({ ok: true });
    });
  }
  api.post("/deliveries/retry", async (c) => {
    check(c.var.store === store, "Sign in as the organisation admin.", 403);
    const { id } = await readBody(c);
    check(
      await db.retryDelivery(id),
      "Only failed deliveries can be retried.",
      409,
    );
    return c.json({ ok: true });
  });
  api.post("/inference/harnesses", limit(10), async (c) => {
    check(c.var.store === store, "Sign in as the organisation admin.", 403);
    await readBody(c);
    check(await db.org(), "Create the organisation first.");
    return c.json({ harnesses: await discoverHarnesses() });
  });
  api.post("/inference/codex/status", limit(10), async (c) => {
    check(c.var.store === store, "Sign in as the organisation admin.", 403);
    await readBody(c);
    check(await db.org(), "Create the organisation first.");
    return c.json(await codexStatus());
  });
  api.post("/inference/remove", async (c) => {
    check(c.var.store === store, "Sign in as the organisation admin.", 403);
    await readBody(c);
    delete c.var.session!.inferenceTest;
    await db.saveInference(null);
    return c.json({ ok: true });
  });
  for (const path of ["/inference", "/inference/test"]) {
    api.post(path, limit(10), async (c) => {
      check(c.var.store === store, "Sign in as the organisation admin.", 403);
      const input = await readBody(c);
      const session = c.var.session!;
      if (path === "/inference") {
        const tested = session.inferenceTest;
        delete session.inferenceTest;
        await store.configure(
          input,
          tested && input.testId === tested.id ? tested.fingerprint : undefined,
        );
        return c.json({ ok: true });
      }
      // A retry invalidates the previous result immediately. A late response
      // can only update its own record, never a newer test in another tab.
      const test: NonNullable<Session["inferenceTest"]> = { id: randomUUID() };
      session.inferenceTest = test;
      if (c.req.header("Accept") === "application/x-ndjson") {
        c.header("Content-Type", "application/x-ndjson; charset=utf-8");
        c.header("X-Accel-Buffering", "no");
        return stream(c, async (out) => {
          const send = (event: unknown) =>
            out.writeln(JSON.stringify(inferenceTestEvent.parse(event)));
          try {
            await send({ type: "prompt", text: connectionPrompt });
            if (out.aborted) return;
            const { tokens, output, fingerprint } = await store.testConnection(
              input,
              (stage) => {
                void send({ type: "progress", stage });
              },
            );
            test.fingerprint = fingerprint;
            await send({ type: "result", output, tokens, testId: test.id });
          } catch (error) {
            await send({
              type: "error",
              message:
                error instanceof InputError
                  ? error.message
                  : "Connection test failed. Check the provider and try again.",
            });
          }
        });
      }
      await store.testConnection(input);
      return c.json({ ok: true });
    });
  }
  api.post("/org", async (c) => {
    const { name, description } = await readBody(c);
    await c.var.store.saveOrg(field(name), field(description, 500, true));
    return c.json({ ok: true });
  });
  api.get("/deployments/:revision", async (c) => {
    const files = await c.var.store.deploymentFiles(c.req.param("revision"));
    check(files, "Deployment not found", 404);
    return c.json(files);
  });

  api.use("/repository/*", async (c, next) => {
    check(c.var.store === store, "Sign in as the organisation admin.", 403);
    await next();
  });
  api.get("/repository/accounts", async (c) =>
    c.json(await repositories.accounts()),
  );
  api.post("/repository/authorize", limit(10), async (c) => {
    const { codeForge } = routes.startRepositoryAuth.input.parse(
      await readBody(c),
    );
    const origin =
      publicUrl ||
      (c.env?.tunnel ? "https://" + tunnel!.host : new URL(c.req.url).origin);
    const { url, pending } = providers[codeForge].start(origin);
    c.var.session!.repositoryAuth = pending;
    return c.json({ url });
  });
  api.post("/repository/callback", limit(10), async (c) => {
    const { codeForge, state, code } = routes.finishRepositoryAuth.input.parse(
      await readBody(c),
    );
    const session = c.var.session!;
    const pending = session.repositoryAuth;
    check(
      pending &&
        pending.state === state &&
        pending.codeForge === codeForge &&
        pending.until > Date.now(),
      "Authorization expired or mismatched. Connect again.",
      409,
    );
    delete session.repositoryAuth;
    check(code, "Authorization cancelled. Connect again when ready.");
    await repositories.connect(
      pending,
      code,
      () => sessions.get(c.var.token) === session && session.until > Date.now(),
    );
    return c.json({ ok: true });
  });
  api.post("/repository/disconnect", limit(10), async (c) => {
    const { codeForge } = routes.disconnectRepository.input.parse(
      await readBody(c),
    );
    for (const session of sessions.values())
      if (session.repositoryAuth?.codeForge === codeForge)
        delete session.repositoryAuth;
    return c.json(await repositories.disconnect(codeForge));
  });
  api.post("/repository/list", limit(60), async (c) =>
    c.json(
      await repositories.list(
        routes.listRepositories.input.parse(await readBody(c)),
      ),
    ),
  );
  api.post("/repository/test", limit(20), async (c) => {
    const repository = routes.testRepository.input.parse(await readBody(c));
    return c.json(await repositories.verify(repository, true));
  });

  async function requireSetup(workspace: Store, creating: boolean) {
    const org = await workspace.org();
    check(org, "Initialise your organisation first.");
    if (creating && workspace === store) {
      const inference = await store.inferenceSummary();
      check(
        org.setupComplete && !requiredSetupStep(org, inference),
        "Finish organisation setup before creating a factory or project.",
        409,
      );
    }
  }

  api.post("/deploy", limit(30), async (c) => {
    const body = routes.deploy.input.parse(await readBody(c));
    const workspace = c.var.store;
    await requireSetup(workspace, !(await workspace.factory(body.id)));
    const revision = await workspace.deploy(
      body.id,
      { name: field(body.name, 70), reviewAll: body.reviewAll === true },
      body.revision,
    );
    return c.json({ revision });
  });

  async function projectSettings(c: Context<ApiEnv>, saving = false) {
    const body = routes.saveProject.input.parse(await readBody(c));
    const { id, mode, triggers, factory, version } = body;
    const workspace = c.var.store;
    const old = await workspace.project(id);
    await requireSetup(workspace, !old);
    check(await workspace.factory(factory), "Unknown factory", 404);
    check(old?.version === version, "Project changed. Reopen the editor.", 409);
    check(
      mode === "sandbox" || workspace === store,
      "Invalid connection mode.",
    );
    const intakeProvider =
      body.intakeProvider ?? old?.config.intakeProvider ?? defaultIntake;
    const adapter = intakeFor(intakeProvider);
    const metadata = intakes[intakeProvider as keyof typeof intakes];
    check(
      new Set(triggers).size === triggers.length &&
        triggers.every((x) => metadata.triggers.includes(x)),
      "Choose distinct triggers supported by this intake provider.",
    );
    const label = triggers.includes("issue_labeled") ? field(body.label) : "";
    const repository =
      body.repository === undefined
        ? (old?.config.repository ?? null)
        : body.repository;
    check(
      !repository || workspace === store,
      "Sign in as the organisation admin.",
      403,
    );
    const config = {
      name: field(body.name, 100),
      description: field(body.description ?? "", 500, true),
      factory,
      intakeProvider,
      repository,
      teamKey: adapter.scope(field(body.teamKey, 301)),
      mode,
      triggers,
      label,
    };
    if (mode === "sandbox") {
      if (repository) await repositories.verify(repository, true);
      return { id, version, config };
    }
    const sameSource =
      old?.config.mode === "live" &&
      (old.config.intakeProvider ?? defaultIntake) === intakeProvider &&
      old.config.teamKey === config.teamKey;
    const existing = sameSource
      ? workspace.secrets.open(id, old.credentials)
      : {};
    check(
      metadata.requiresKey || !body.key,
      "This provider uses only a signing secret.",
    );
    const secret = body.secret ? field(body.secret, 512) : existing.secret;
    if (saving)
      check(secret?.length >= 16, "Enter the webhook signing secret.");
    const key = metadata.requiresKey
      ? field(body.key || existing.key, 512)
      : undefined;
    if (repository) await repositories.verify(repository, true);
    const connected = { ...config, ...(await adapter.connect(key, config)) };
    if (saving && !body.secret)
      check(
        sameSource && adapter.route(connected) === adapter.route(old.config),
        "Enter a signing secret for this intake source.",
      );
    return { id, version, config: connected, credentials: { key, secret } };
  }
  api.post("/test", limit(30), async (c) => {
    const { id, config } = await projectSettings(c);
    await c.var.store.checkRoute(id, config);
    return c.json(config);
  });
  api.post("/projects", limit(30), async (c) => {
    const { id, config, credentials, version } = await projectSettings(c, true);
    await c.var.store.saveProject(id, config, credentials, version);
    return c.json({ ok: true });
  });
  api.post("/simulate", async (c) => {
    const body = await readBody(c);
    const project = await c.var.store.project(field(body.id));
    check(project, "Unknown project", 404);
    const id = await simulate(
      c.var.store,
      project,
      field(body.title, 300),
      field(body.description, 5000, true),
    );
    return c.json({ id });
  });
  api.post("/decision", async (c) => {
    const { id, action, note } = await readBody(c);
    check(Number.isSafeInteger(id), "Invalid ticket");
    await c.var.store.decide(id, action, field(note ?? "", 5000, true));
    return c.json({ ok: true });
  });
  app.route("/api/v1", api);
  app.route("/api", api);
  app.notFound((c) => c.json({ error: "Not found" }, 404));
  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    if (err instanceof InputError)
      return c.json({ error: err.message }, err.status as ContentfulStatusCode);
    logger.error("Request failed", err);
    return c.json(
      { error: "Request failed. Check the server and Git setup." },
      500,
    );
  });
  async function tick() {
    for (const [token, s] of sessions)
      if (s.until <= Date.now()) sessions.delete(token);
    await demo?.advance();
  }
  async function close() {
    await demo?.db.dispose();
    if (demoDir) rmSync(demoDir, { recursive: true });
  }
  return { app, store, tick, close };
}
