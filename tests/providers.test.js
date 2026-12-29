import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parse } from "yaml";
import { database } from "@cogs/database";
import {
  createLogger,
  repositoryAdapter,
  inferenceAdapter,
} from "@cogs/connectors";
import { generate, runtimeConfig } from "@cogs/factory";
import { createApp } from "../apps/api/app.ts";
import { processDeliveries } from "../apps/api/store.js";
import { routes } from "@cogs/contracts";

const gitlab = { codeForge: "gitlab", owner: "org/platform", name: "service" };
const github = { codeForge: "github", owner: "org", name: "web" };
function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), "cogs-provider-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test("public repository adapters validate paths, refuse redirects and check provider identity", async () => {
  for (const [repo, url, data] of [
    [github, "https://api.github.com/repos/org/web", { full_name: "org/web" }],
    [
      gitlab,
      "https://gitlab.com/api/v4/projects/org%2Fplatform%2Fservice",
      { path_with_namespace: "org/platform/service" },
    ],
  ]) {
    const result = await repositoryAdapter(repo, async (endpoint, options) => {
      assert.equal(endpoint, url);
      assert.equal(options.redirect, "error");
      assert.equal(options.headers.Authorization, undefined);
      return Response.json({ ...data, default_branch: "main" });
    }).test();
    assert.equal(result.defaultBranch, "main");
    await assert.rejects(
      repositoryAdapter(repo, async () =>
        Response.json({ full_name: "other/repo", default_branch: "test" }),
      ).test(),
      /public repository/,
    );
  }
  for (const repo of [
    { ...github, owner: "org/other" },
    { ...gitlab, owner: "../a" },
    { ...github, name: "x?token" },
    { ...github, codeForge: "constructor" },
  ])
    assert.throws(() => repositoryAdapter(repo));
});

test("runtime logging can select console, structured streams or a private JSONL file", (t) => {
  const dir = temporary(t);
  const records = [];
  const output = {
    log: (line) => records.push(line),
    error: (line) => records.push(line),
  };
  createLogger(undefined, dir, output).info("Ready");
  assert.equal(records.shift(), "Ready");
  const error = Object.assign(new Error("sensitive provider body"), {
    code: "ECONNRESET",
  });
  createLogger("json", dir, output).error("Failure", error);
  const record = JSON.parse(records.shift());
  assert.equal(record.code, "ECONNRESET");
  assert.equal(record.level, "error");
  assert.ok(!JSON.stringify(record).includes(error.message));
  const file = createLogger("file", dir, output);
  file.info("Worker ready");
  file.error("Request failed", error);
  const lines = readFileSync(join(dir, "logs", "runtime.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.deepEqual(
    lines.map((row) => row.message),
    ["Worker ready", "Request failed"],
  );
  assert.equal(lines[1].code, "ECONNRESET");
  assert.throws(() => createLogger("unknown", dir), /COGS_LOG_PROVIDER/);
});

test("legacy Linear manifests still load and mismatched webhook policies are rejected", () => {
  const files = generate({ name: "Old factory" });
  files["factory.yaml"] += "  mode: sandbox\n";
  files["webhooks/linear.yaml"] =
    "authMode: signature\nsignatureScheme: linear\nenabled: false\ndeliveryIdHeader: Linear-Delivery\n";
  files["automations/linear/automation.md"] =
    "---\nstage: intake\ntriggers: [{provider: linear, event: issue_created, filter: {}}]\n---\n";
  assert.equal(runtimeConfig(files).intakeProvider, "linear");
  files["webhooks/linear.yaml"] = files["webhooks/linear.yaml"].replace(
    "signatureScheme: linear",
    "signatureScheme: github",
  );
  assert.throws(() => runtimeConfig(files), /Unsupported/);
});

test("signed GitHub Issues, GitLab code and Anthropic work independently through the API and queue", async (t) => {
  const root = database({ connectionString: process.env.TEST_DATABASE_URL });
  const db = await root.isolated();
  const key = randomUUID();
  const secret = randomUUID();
  const dir = temporary(t);
  const requests = [];
  const infer = inferenceAdapter(async (url, options) => {
    requests.push({ url, options });
    return Response.json({
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: !JSON.parse(options.body).system
            ? "OK"
            : JSON.stringify({
                category: "Feature",
                surfaces: ["Reports"],
                risk: "Standard",
                recommendation: "accepted",
                reason: "Clear scope",
                questions: [],
              }),
        },
      ],
      usage: { input_tokens: 30, output_tokens: 21 },
    });
  });
  const { app, store, close } = createApp({
    env: {},
    dir,
    key: randomBytes(32),
    db,
    infer,
    repositoryFor: (repo) =>
      repositoryAdapter(repo, async () =>
        Response.json({
          path_with_namespace: "org/platform/service",
          full_name: "org/web",
          default_branch: "main",
        }),
      ),
  });
  t.after(async () => {
    await close();
    await db.dispose();
    await root.close();
  });
  let cookie = "";
  async function api(path, data, status = 200) {
    const res = await app.request("/api/v1/" + path, {
      method: data ? "POST" : "GET",
      headers: { "content-type": "application/json", "x-cogs": "1", cookie },
      body: JSON.stringify(data),
    });
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    const body = await res.json();
    assert.equal(res.status, status, JSON.stringify(body));
    return body;
  }
  const intake = { intakeProvider: "github", teamKey: "org/requests" };
  const factory = { id: randomUUID(), name: "Shared workflow" };
  const project = {
    factory: factory.id,
    id: randomUUID(),
    mode: "live",
    ...intake,
    name: "Product",
    secret,
    triggers: ["issue_created", "issue_labeled"],
    label: "ready",
    repository: gitlab,
  };
  const model = {
    provider: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    model: "test-model",
    enabled: true,
  };
  await api("repository/test", gitlab, 401);
  await api("login", { demo: true });
  await api("repository/test", gitlab, 403);
  await api("login", {
    email: "test@example.org",
    password: randomUUID(),
    setup: true,
  });
  await api("org", { name: "Org", description: "" });
  await api("inference", { ...model, key });
  assert.equal((await api("state")).org.inferenceReviewed, true);
  await api("org/complete", { inference: "saved" });
  await api("inference/test", { ...model, provider: "openai-compatible" }, 400);
  await api("inference/test", { ...model, provider: "unknown", key }, 400);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(requests[0].options.headers["x-api-key"], key);
  const probe = JSON.parse(requests[0].options.body);
  assert.equal(probe.system, undefined);
  assert.deepEqual(probe.messages, [
    { role: "user", content: "Reply with exactly OK." },
  ]);
  assert.deepEqual(await api("repository/test", gitlab), {
    defaultBranch: "main",
  });
  const { revision } = await api("deploy", factory);
  await api("projects", { ...project, triggers: ["comment_reply"] }, 400);
  await api("projects", { ...project, key }, 400);
  await api("projects", { ...project, intakeProvider: "missing" }, 400);
  await api("projects", project);
  const files = await api("deployments/" + revision);
  assert.ok(!JSON.stringify(files).includes(secret));
  assert.deepEqual(parse(files["factory.yaml"]).repositories, []);
  assert.equal(runtimeConfig(files).teamKey, undefined);
  await api(
    "projects",
    { ...project, id: randomUUID(), teamKey: "ORG/Requests" },
    409,
  );
  await api(
    "projects",
    {
      ...project,
      version: 1,
      secret: "",
      teamKey: "org/changed",
    },
    400,
  );

  const issue = {
    number: 7,
    id: 123,
    title: "Fix billing export",
    body: "Export each invoice as a separate row.",
  };
  async function send({
    target = project.id,
    provider = "github",
    sign = secret,
    repo = intake.teamKey,
    action = "opened",
    label,
    delivery = randomUUID(),
  } = {}) {
    const body = JSON.stringify({
      action,
      issue,
      repository: { full_name: repo },
      label: { name: label },
    });
    const res = await app.request("/hooks/" + provider + "/" + target, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-GitHub-Delivery": delivery,
        "X-GitHub-Event": "issues",
        "X-Hub-Signature-256":
          "sha256=" + createHmac("sha256", sign).update(body).digest("hex"),
      },
      body,
    });
    return res.status;
  }
  assert.equal(await send({ sign: "wrong" }), 401);
  assert.equal(await send({ provider: "linear" }), 404);
  assert.equal(await send({ repo: "other/repo" }), 200);
  assert.equal(await send({ action: "labeled", label: "unrelated" }), 200);
  assert.equal(
    (await api("state")).deliveries.filter((d) => d.status === "ignored")
      .length,
    2,
  );
  assert.equal(await send({ delivery: "opened" }), 200);
  assert.equal(await send({ delivery: "opened" }), 200);
  assert.equal(await send(), 200);
  assert.equal(await send({ action: "labeled", label: "ready" }), 200);
  await api("projects", {
    ...project,
    version: 1,
    repository: github,
    secret: "",
    triggers: ["issue_created"],
  });
  const sibling = {
    ...project,
    name: "Other",
    id: randomUUID(),
    teamKey: "org/other",
    secret: randomUUID(),
    repository: github,
  };
  await api("projects", sibling);
  const routed = {
    target: sibling.id,
    repo: sibling.teamKey,
    delivery: "opened",
  };
  assert.equal(await send(routed), 401);
  assert.equal(await send({ ...routed, sign: sibling.secret }), 200);
  await processDeliveries(db, store.secrets);
  const now = Date.now();
  await store.advance(now + 2500);
  await store.advance(now + 7000);
  const state = routes.state.output.parse(await api("state"));
  assert.deepEqual(
    state.projects.find((p) => p.id === project.id).repository,
    github,
  );
  assert.deepEqual(state.inference, model);
  assert.equal(state.runs.length, 3);
  assert.equal(
    state.deliveries.find(
      (d) => d.project === project.id && d.delivery === "opened",
    ).duplicates,
    1,
  );
  for (const run of state.runs) {
    assert.equal(run.revision, revision);
    assert.equal(run.version, 1);
    assert.equal(run.factory, factory.id);
    const other = run.project === sibling.id;
    assert.deepEqual(run.repository, other ? github : gitlab);
    assert.equal(run.identifier, other ? "org/other#7" : "org/requests#7");
    assert.equal(run.intakeProvider, "github");
    assert.equal(run.status, "review");
    assert.equal(run.assessment.tokens, 51);
  }
  assert.equal(requests.length, 4);
  const prompt = JSON.parse(requests.at(-1).options.body).messages[0].content;
  assert.deepEqual(Object.keys(JSON.parse(prompt)), [
    "title",
    "description",
    "comment",
    "context",
  ]);
  for (const value of [key, secret])
    assert.ok(!JSON.stringify(state).includes(value));
});

test("Anthropic failures and malformed responses never expose the key or response body", async () => {
  const config = {
    provider: "anthropic",
    key: randomUUID(),
    model: "example",
    baseUrl: "https://model.example/v1/messages",
  };
  for (const [status, body] of [
    [403, { error: { message: config.key } }],
    [429, { error: { message: config.key } }],
    [
      200,
      {
        stop_reason: "end_turn",
        content: [{ type: "text", text: config.key }],
      },
    ],
    [
      200,
      { stop_reason: "max_tokens", content: [{ type: "text", text: "{}" }] },
    ],
  ]) {
    let request;
    const infer = inferenceAdapter(async (url, options) => {
      request = { url, redirect: options.redirect };
      return Response.json(body, { status });
    });
    await assert.rejects(
      infer(config, { title: "Test" }),
      (error) => error.status === 502 && !error.message.includes(config.key),
    );
    assert.deepEqual(request, { url: config.baseUrl, redirect: "error" });
  }
});
