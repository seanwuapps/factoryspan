import { database } from "@cogs/database";
import { createSdk } from "@cogs/sdk";
import { routes } from "@cogs/contracts";
import { DatabaseSync } from "node:sqlite";
import { importPilot } from "../packages/database/import.js";
const rootDb = database({ connectionString: process.env.TEST_DATABASE_URL });
test.after(() => rootDb.close());
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHmac, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  symlinkSync,
} from "node:fs";
import { join, dirname, delimiter } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { createApp } from "../apps/api/app.ts";
import { serve } from "@hono/node-server";
import { openStore, simulate } from "../apps/api/store.js";
import {
  linear,
  intakeAdapters,
  linearIntake,
  vault,
  authProvider,
  chatCompletions,
  inferenceUrl,
} from "@cogs/connectors";
import { publicLookup } from "../packages/connectors/inference.js";
import { generate, triage } from "@cogs/factory";
import { parse } from "yaml";

const key = "test-private-api-value",
  secret = "test-private-signing-value";
const issue = {
  id: "issue",
  identifier: "ENG-1",
  title: "Export a CSV",
  description: "Download all reports in CSV format",
  teamId: "team",
  team: { id: "team" },
};
const workflow = { id: randomUUID(), name: "Delivery" };
const config = {
  factory: workflow.id,
  id: randomUUID(),
  name: "Engineering",
  mode: "live",
  teamKey: "ENG",
  triggers: ["issue_created", "comment_reply", "issue_labeled"],
  label: "pilot",
  key,
  secret,
};
const request = async (url, options) => {
  assert.equal(url, "https://api.linear.app/graphql");
  assert.equal(options.headers.Authorization, key);
  const { query, variables } = JSON.parse(options.body);
  if (variables.key === "BAD")
    return Response.json({ errors: [{ message: "upstream error" }] });
  const data = query.includes("query Team")
    ? {
        viewer: { name: "Test", organization: { id: "org", name: "Studio" } },
        teams: { nodes: [{ id: "team", name: "Engineering" }] },
      }
    : query.includes("query Labels")
      ? { issueLabels: { nodes: [{ id: "target", team: { id: "team" } }] } }
      : { issue };
  return Response.json({ data });
};
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), "cogs-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const testConnection = {
  baseUrl: "https://model.example/v1",
  key: "test-model-secret",
  model: "test-model",
};
async function testInference(config, ticket) {
  assert.equal(config.enabled, true);
  const { category, surfaces, risk } = triage(ticket, {});
  return {
    category,
    surfaces,
    risk,
    recommendation: "accepted",
    reason: "Clear scope",
    questions: [],
  };
}
testInference.testConnection = async (config) => {
  assert.equal(config.enabled, true);
  return { output: "OK" };
};
async function fixture(t, infer = testInference, transport = request) {
  const dir = temp(t);
  const db = await rootDb.isolated();
  const { app, store, close } = createApp({
    db,
    key: randomBytes(32),
    dir,
    env: {},
    infer,
    intakeFor: intakeAdapters({ linear: linearIntake(linear(transport)) }),
  });
  const server = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" });
  await once(server, "listening");
  t.after(async () => {
    server.close();
    await close();
    await db.dispose();
  });
  let cookie = "";
  const url = "http://127.0.0.1:" + server.address().port;
  async function api(path, data, status = 200) {
    const response = await fetch(url + "/api/" + path, {
      method: data ? "POST" : "GET",
      body: JSON.stringify(data),
      headers: { cookie, "x-cogs": "1", "content-type": "application/json" },
    });
    if (response.headers.has("set-cookie"))
      cookie = response.headers.get("set-cookie").split(";")[0];
    const result = await response.json();
    if (Array.isArray(status))
      assert.ok(status.includes(response.status), JSON.stringify(result));
    else assert.equal(response.status, status, JSON.stringify(result));
    return result;
  }
  async function send(event, delivery = randomUUID(), sign = secret) {
    const body = JSON.stringify(
      {
        organizationId: "org",
        webhookTimestamp: Date.now(),
        ...event,
      },
      null,
      2,
    );
    const signature = createHmac("sha256", sign).update(body).digest("hex");
    const response = await fetch(url + "/hooks/linear/" + config.id, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "linear-signature": signature,
        "linear-delivery": delivery,
      },
      body,
    });
    return response.status;
  }
  const sdk = createSdk({
    baseUrl: url,
    fetch(req) {
      req.headers.set("cookie", cookie);
      return fetch(req);
    },
  });
  return { api, send, store, dir, url, streamTest: sdk.streamTestInference };
}
async function launch(api, project = config) {
  const deployment = await api("deploy", workflow);
  await api("projects", project);
  return deployment;
}
async function completeSetup(api, connected = false) {
  if (!connected) await api("inference", testConnection);
  await api("org/inference", { inference: "saved" });
  await api("org/complete", { inference: "saved" });
}
const login = {
  email: "test@example.org",
  password: "this is only a test",
  setup: true,
};
test("tunnel password protects the console and preserves signed webhook intake", async (t) => {
  const tunnel = { host: "console.example.org", password: randomUUID() };
  const db = await rootDb.isolated();
  const { app, close } = createApp({
    db,
    dir: temp(t),
    env: {},
    tunnel,
    infer: testInference,
    key: randomBytes(32),
    intakeFor: intakeAdapters({ linear: linearIntake(linear(request)) }),
  });
  t.after(async () => {
    await close();
    await db.dispose();
  });
  const origin = "https://" + tunnel.host;
  const authorization =
    "Basic " + Buffer.from("cogs:" + tunnel.password).toString("base64");
  const call = (path, headers = {}, body) =>
    app.request(
      origin + path,
      {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          "X-Cogs": "1",
          "X-Forwarded-Proto": "https",
          ...headers,
        },
        body: body && JSON.stringify(body),
      },
      { tunnel: true, incoming: { socket: {} } },
    );
  for (const path of [
    "/",
    "/docs",
    "/openapi.json",
    "/assets/a.js",
    "/api/v1/session",
    "/hooks/linear/" + config.id,
  ]) {
    const res = await call(path);
    assert.equal(res.status, 401);
    assert.match(res.headers.get("www-authenticate"), /^Basic/);
  }
  assert.equal((await call("/", { "X-Forwarded-Proto": "http" })).status, 308);
  assert.equal(
    (await call("/health", { authorization: "Basic YmFkOmJhZA==" })).status,
    401,
  );
  assert.equal((await call("/health", { authorization })).status, 200);
  assert.equal(
    (await call("/api/v1/login", { authorization }, login)).status,
    403,
  );
  const local = await app.request("http://localhost/api/v1/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Cogs": "1" },
    body: JSON.stringify(login),
  });
  assert.equal(local.status, 200);
  assert.doesNotMatch(local.headers.get("set-cookie"), /Secure/);
  const response = await call(
    "/api/v1/login",
    { authorization },
    { ...login, setup: false },
  );
  assert.equal(response.status, 200);
  const header = response.headers.get("set-cookie");
  assert.match(header, /^__Host-cogs=.*Secure/);
  const cookie = header.split(";")[0];
  assert.equal(
    (await call("/api/v1/state", { authorization, cookie })).status,
    200,
  );
  await call(
    "/api/v1/org",
    { authorization, cookie },
    { name: "Studio", description: "Pilot" },
  );
  await completeSetup(async (path, data) => {
    const response = await call(
      "/api/v1/" + path,
      { authorization, cookie },
      data,
    );
    assert.equal(response.status, 200);
  });
  assert.equal(
    (await call("/api/v1/deploy", { authorization, cookie }, workflow)).status,
    200,
  );
  assert.equal(
    (await call("/api/v1/projects", { authorization, cookie }, config)).status,
    200,
  );
  const hook = "/hooks/linear/" + config.id;
  assert.equal((await call(hook, {}, {})).status, 401);
  const event = {
    type: "Issue",
    action: "create",
    data: issue,
    organizationId: "org",
    webhookTimestamp: Date.now(),
  };
  const signature = createHmac("sha256", secret)
    .update(JSON.stringify(event))
    .digest("hex");
  assert.equal(
    (
      await call(
        hook,
        { "Linear-Signature": signature, "Linear-Delivery": randomUUID() },
        event,
      )
    ).status,
    200,
  );
});

test("hosted inference excludes unsafe destinations", async () => {
  assert.equal(
    inferenceUrl("https://models.example/v1/chat/completions/"),
    "https://models.example/v1",
  );
  for (const value of [
    "http://models.example/api",
    "https://localhost/",
    "https://models.example/?key=abc",
    "https://user:pw@host.example",
    "https://[::1]/",
    "https://127.0.0.1",
  ])
    assert.throws(() => inferenceUrl(value));
  await new Promise((resolve, reject) =>
    publicLookup("localhost", {}, (error) =>
      error ? resolve() : reject(Error("loopback accepted")),
    ),
  );
});

test("the SDK decodes split UTF-8 test events and rejects truncated responses", async () => {
  const events = [
    { type: "progress", stage: "request" },
    { type: "error", message: "Unavailable … retry" },
  ];
  const bytes = new TextEncoder().encode(
    events.map((event) => JSON.stringify(event) + "\n").join(""),
  );
  const split = bytes.indexOf(0xe2) + 1;
  const read = (end) => {
    const client = createSdk({
      baseUrl: "http://localhost",
      fetch: async () =>
        new Response(
          new ReadableStream({
            start(out) {
              out.enqueue(bytes.slice(0, split));
              out.enqueue(bytes.slice(split, end));
              out.close();
            },
          }),
        ),
    });
    return Array.fromAsync(client.streamTestInference(testConnection));
  };
  assert.deepEqual(await read(bytes.length), events);
  await assert.rejects(read(bytes.length - 3), /interrupted/);
});

test(
  "connection tests stream progress before completion without saving or exposing credentials",
  { timeout: 10000 },
  async (t) => {
    const gate = Promise.withResolvers();
    t.after(() => gate.resolve());
    let calls = 0;
    const { api, streamTest } = await fixture(t, {
      async testConnection(config, progress) {
        calls++;
        progress("request");
        await gate.promise;
        if (config.model === "failure") throw Error(config.key);
        return { output: "OK" };
      },
    });
    await assert.rejects(Array.fromAsync(streamTest(testConnection)), {
      status: 401,
    });
    await api("login", { demo: true });
    await assert.rejects(Array.fromAsync(streamTest(testConnection)), {
      status: 403,
    });
    await api("login", login);
    await api("org", { name: "Live tests", description: "" });
    const events = streamTest(testConnection);
    const prompt = (await events.next()).value;
    assert.deepEqual(prompt, {
      type: "prompt",
      text: "Reply with exactly OK.",
    });
    assert.deepEqual((await events.next()).value, {
      type: "progress",
      stage: "request",
    });
    assert.equal(calls, 1);
    gate.resolve();
    const done = await Array.fromAsync(events);
    assert.equal(done.length, 1);
    assert.equal(done[0].type, "result");
    assert.equal(done[0].output, "OK");
    const failed = await Array.fromAsync(
      streamTest({ ...testConnection, model: "failure" }),
    );
    assert.equal(failed.at(-1).type, "error");
    await api("inference", { ...testConnection, testId: done[0].testId }, 409);
    assert.ok(
      !JSON.stringify([prompt, done, failed]).includes(testConnection.key),
    );
    assert.equal(calls, 2);
    assert.equal((await api("state")).inference, undefined);
  },
);

test("only unchanged settings can reuse a successful test once in the same session", async (t) => {
  let calls = 0;
  const { api, streamTest, store } = await fixture(t, {
    async testConnection() {
      calls++;
      return { output: "OK" };
    },
  });
  await api("login", login);
  await api("org", { name: "Save tests", description: "" });
  const test = async (settings) => {
    const result = (await Array.fromAsync(streamTest(settings))).at(-1);
    assert.equal(result.type, "result");
    assert.ok(result.testId);
    assert.equal(result.fingerprint, undefined);
    return { ...settings, testId: result.testId };
  };
  const native = {
    provider: "native",
    harness: "codex-path",
    model: "fixture",
    thinkingLevel: "high",
  };
  const verified = await test(native);
  await api("inference", verified);
  assert.equal(calls, 1);
  assert.deepEqual((await api("state")).inference, {
    ...native,
    enabled: true,
    baseUrl: "",
  });
  await api("inference", verified, 409);
  for (const change of [
    { model: "other" },
    { harness: "codex-bundled" },
    { thinkingLevel: "low" },
  ]) {
    await api("inference", { ...(await test(native)), ...change }, 409);
  }
  const hosted = await test(testConnection);
  await api("inference", hosted);
  assert.equal(calls, 5);
  const { key, ...reuse } = testConnection;
  const savedKeyTest = await test(reuse);
  await store.db.saveInference(
    store.secrets.seal("organisation:inference:v1", {
      ...testConnection,
      key: randomUUID(),
      enabled: true,
    }),
  );
  await api("inference", savedKeyTest, 409);
  const previousSession = await test(testConnection);
  await api("logout", {});
  await api("login", { ...login, setup: false });
  await api("inference", previousSession, 409);
  assert.equal(calls, 7);
  await api("inference", { ...testConnection, model: "changed" });
  assert.equal(calls, 8);
});

test("CLI discovery checks sign-ins without sending a ticket and pins the chosen harness", async (t) => {
  const { api, store, streamTest } = await fixture(t, chatCompletions());
  const dir = temp(t);
  const route = "inference/harnesses";
  await api(route, {}, 401);
  await api("login", { demo: true });
  await api(route, {}, 403);
  await api("login", login);
  await api(route, {}, 400);
  await api("org", { name: "Studio", description: "" });
  const original = { ...process.env };
  t.after(() => {
    for (const key of ["PATH", "COGS_CODEX_BIN", "CODEX_HOME"]) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  });
  process.env.PATH = [dir, dirname(process.execPath), "/usr/bin"].join(
    delimiter,
  );
  process.env.CODEX_HOME = temp(t);
  process.env.COGS_CODEX_BIN = "codex.exe";
  for (const [bin, fixture] of [
    ["codex.mjs", "codex"],
    ["claude", "claude"],
  ]) {
    writeFileSync(
      join(dir, bin),
      readFileSync(new URL("./fixtures/" + fixture + ".mjs", import.meta.url)),
      { mode: 0o700 },
    );
  }
  symlinkSync("codex.mjs", join(dir, "codex.exe"));
  writeFileSync(join(dir, "claude.exe"), "#!/bin/sh\necho older-version\n", {
    mode: 0o700,
  });
  await api(route, { command: "other" }, 400);
  const { harnesses } = await api(route, {});
  assert.deepEqual(harnesses, [
    { id: "codex-bundled", status: "signed-out" },
    {
      id: "codex-windows",
      status: "ready",
      codexDefault: true,
      models: [
        { id: "fast", name: "fast", thinkingLevels: [] },
        {
          id: "fixture",
          name: "Test model",
          thinkingLevels: ["low", "high"],
          defaultThinkingLevel: "low",
          isDefault: true,
        },
      ],
    },
    {
      id: "claude-path",
      status: "ready",
      models: [
        { id: "sonnet", name: "Sonnet", thinkingLevels: ["medium", "max"] },
        { id: "opus[1m]", name: "Opus", thinkingLevels: [] },
      ],
    },
    { id: "claude-windows", status: "incompatible" },
  ]);
  assert.equal((await api("state")).inference, undefined);
  const input = { provider: "native", model: "sonnet", enabled: true };
  await api("inference", input, 400);
  await api("inference", { ...input, harness: join(dir, "claude") }, 400);
  await api("inference", { ...input, harness: "claude-windows" }, 502);
  const codex = {
    ...input,
    harness: "codex-windows",
    model: "fixture",
    thinkingLevel: "high",
  };
  await api("inference/test", { ...codex, model: "hidden" }, 400);
  await api("inference/test", { ...codex, model: "fast" }, 400);
  await api("inference/test", codex);
  const selected = { ...input, harness: "claude-path", thinkingLevel: "max" };
  const codexEvents = await Array.fromAsync(streamTest(codex));
  const claudeEvents = await Array.fromAsync(streamTest(selected));
  const stages = (events) => events.map((event) => event.stage ?? event.type);
  assert.deepEqual(stages(codexEvents), [
    "prompt",
    "account/read",
    "model/list",
    "thread/start",
    "turn/start",
    "item/agentMessage/delta",
    "turn/completed",
    "result",
  ]);
  assert.deepEqual(stages(claudeEvents), [
    "prompt",
    "auth status",
    "initialize",
    "--print",
    "result",
    "result",
  ]);
  assert.equal(codexEvents.at(-1).output, "OK");
  assert.equal(codexEvents.at(-1).tokens, 42);
  assert.equal(claudeEvents.at(-1).output, "OK");
  assert.equal(claudeEvents.at(-1).tokens, 56);
  assert.doesNotMatch(
    JSON.stringify([codexEvents, claudeEvents]),
    /private|second fragment/,
  );
  assert.equal((await api("state")).inference, undefined);
  await api("inference", { ...selected, thinkingLevel: "--tools" }, 400);
  await api("inference", { ...selected, thinkingLevel: "high" }, 400);
  await api("inference", { ...selected, model: "fixture" }, 400);
  await api("inference", { ...selected, enabled: false }, 400);
  await api("inference", selected);
  assert.deepEqual((await api("state")).inference, {
    ...selected,
    baseUrl: "",
  });
  await completeSetup(api, true);
  await launch(api);
  await api("simulate", {
    id: config.id,
    title: issue.title,
    description: issue.description,
  });
  const now = Date.now();
  await store.advance(now + 3000);
  await store.advance(now + 10000);
  const run = (await api("state")).runs[0];
  assert.equal(run.assessment.provider, "Claude Code · System");
  assert.equal(run.assessment.thinkingLevel, "max");
  assert.equal(run.assessment.tokens, 56);
  await api("decision", { id: run.id, action: "retriage" });
  rmSync(join(dir, "claude"));
  await store.advance(now + 20000);
  const review = (await api("state")).runs[0];
  assert.equal(review.status, "review");
  assert.ok(review.assessment.failed);
  await api("inference", { ...selected, enabled: false }, 400);
});

test("native Codex requires ChatGPT, isolates ticket data and fails closed", async (t) => {
  const { api, store, streamTest } = await fixture(t, chatCompletions());
  const dir = temp(t);
  const original = process.env.COGS_CODEX_BIN;
  t.after(() => {
    if (original === undefined) delete process.env.COGS_CODEX_BIN;
    else process.env.COGS_CODEX_BIN = original;
  });
  function cli(name) {
    const path = join(dir, name + ".mjs");
    writeFileSync(
      path,
      readFileSync(new URL("./fixtures/codex.mjs", import.meta.url)),
      { mode: 0o700 },
    );
    process.env.COGS_CODEX_BIN = path;
  }
  cli("signed-out");
  const status = "inference/codex/status";
  const input = { provider: "codex", model: "fixture", enabled: true };
  await api(status, {}, 401);
  await api("login", { demo: true });
  await api(status, {}, 403);
  await api("login", login);
  await api("org", { name: "Acme", description: "" });
  assert.deepEqual(await api(status, {}), { signedIn: false });
  await api("inference", input, 502);
  cli("signed-in");
  assert.deepEqual(await api(status, {}), { signedIn: true });
  for (const extra of [
    { key },
    { baseUrl: "https://example.org" },
    { model: "--config foo" },
    { command: "other" },
  ])
    await api("inference", { ...input, ...extra }, 400);
  await api("inference/test", input);
  assert.equal((await api("state")).inference, undefined);
  await api("inference", input);
  for (const model of ["broken", "unsafe", "invalid", "rejected"]) {
    const result = await api("inference", { ...input, model }, 502);
    assert.ok(!JSON.stringify(result).includes("private@example.org"));
    const events = await Array.fromAsync(streamTest({ ...input, model }));
    assert.equal(events.at(-1).type, "error");
    if (model === "rejected" || model === "unsafe") {
      assert.match(
        events.at(-1).message,
        model === "rejected" ? /thread\/start/ : /tool isolation/,
      );
      assert.ok(!events.some((event) => event.stage === "turn/start"));
    }
    assert.doesNotMatch(JSON.stringify(events), /private|second fragment/);
  }
  assert.deepEqual((await api("state")).inference, { ...input, baseUrl: "" });
  assert.deepEqual(
    store.secrets.open("organisation:inference:v1", await store.db.inference()),
    input,
  );
  await completeSetup(api, true);
  await launch(api);
  await api("simulate", {
    id: config.id,
    title: issue.title,
    description: issue.description,
  });
  const now = Date.now();
  await store.advance(now + 3000);
  await store.advance(now + 10000);
  const run = (await api("state")).runs[0];
  assert.equal(run.assessment.tokens, 42);
  assert.equal(run.assessment.provider, "Codex CLI");
  await api("decision", { id: run.id, action: "retriage" });
  cli("signed-out");
  await store.advance(now + 20000);
  const review = (await api("state")).runs[0];
  assert.equal(review.status, "review");
  assert.ok(review.assessment.failed);
});

test("AI SDK triage uses encrypted organisation settings, enforces policy and preserves decisions", async (t) => {
  const saved = {
    baseUrl: "https://model.example/v1",
    model: "team-model",
    enabled: true,
  };
  const credentials = { ...saved, key: "secret-inference-" + randomUUID() };
  const calls = [];
  const answer = {
    category: "Feature",
    surfaces: ["Reports"],
    risk: "Standard",
    reason: "The export format and scope are clear.",
    questions: [],
    recommendation: "accepted",
  };
  let output = answer,
    status = 200;
  const fake = chatCompletions(async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({
      url,
      auth: new Headers(init.headers).get("authorization"),
      body,
    });
    if (status !== 200)
      return Response.json({ error: { message: credentials.key } }, { status });
    return Response.json({
      id: "example",
      created: 1,
      model: body.model,
      object: "chat.completion",
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: {
            role: "assistant",
            content: body.messages.length === 1 ? "OK" : JSON.stringify(output),
          },
        },
      ],
      usage: { prompt_tokens: 120, completion_tokens: 40, total_tokens: 160 },
    });
  });
  const { api, store, send } = await fixture(t, fake);
  await api("inference", credentials, 401);
  await api("login", { demo: true });
  await api("inference/test", credentials, 403);
  await api("login", login);
  await api("org", { name: "Acme", description: "Internal" });
  await api("inference/test", credentials);
  assert.equal((await api("state")).inference, undefined);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://model.example/v1/chat/completions");
  assert.equal(calls[0].auth, "Bearer " + credentials.key);
  assert.equal(calls[0].body.model, saved.model);
  assert.deepEqual(calls[0].body.messages, [
    { role: "user", content: "Reply with exactly OK." },
  ]);
  assert.equal(calls[0].body.response_format, undefined);
  await api("inference", credentials);
  assert.deepEqual(calls[1].body.messages, calls[0].body.messages);
  await completeSetup(api, true);
  assert.deepEqual((await api("state")).inference, saved);
  assert.equal((await store.db.inference()).includes(credentials.key), false);
  await api(
    "inference/test",
    { ...saved, baseUrl: "https://other.example/v1" },
    400,
  );
  assert.equal(calls.length, 2);
  status = 401;
  const denied = await api("inference", { ...saved, model: "bad" }, 502);
  assert(!JSON.stringify(denied).includes(credentials.key));
  assert.equal(calls.length, 3);
  status = 200;
  await launch(api);
  assert.equal(
    await send({ type: "Issue", action: "create", data: issue }),
    200,
  );
  await store.processDeliveries();
  const first = async () => (await api("state")).runs[0];
  const id = (await first()).id;
  const step = () => store.advance(Date.now() + 10000);
  await store.advance(Date.now() + 2500);
  output = {
    ...answer,
    recommendation: "context",
    reason: "Missing scope.",
    questions: ["Which filters should apply?"],
  };
  await Promise.all([step(), step()]);
  let run = await first();
  assert.equal(calls.length, 4);
  assert.deepEqual(
    Object.keys(JSON.parse(calls.at(-1).body.messages[1].content)),
    ["title", "description", "comment", "context"],
  );
  assert.equal(run.status, "context");
  assert.equal(run.assessment.tokens, 160);
  assert.equal(run.assessment.questions[0], output.questions[0]);
  await api("decision", {
    id,
    action: "context",
    note: "Use the current filters.",
  });
  output = answer;
  await step();
  assert.equal((await first()).status, "accepted");
  assert.match(calls.at(-1).body.messages[1].content, /current filters/);
  await api("decision", { id, action: "retriage", note: "" });
  output = { ...answer, risk: "High" };
  await step();
  assert.equal((await first()).status, "review");
  await api("decision", {
    id,
    action: "context",
    note: "Include billing details.",
  });
  output = answer;
  await step();
  assert.equal((await first()).risk, "High");
  assert.equal((await first()).status, "review");
  await api("decision", { id, action: "retriage", note: "" });
  output = { recommendation: "accepted", reason: credentials.key };
  await step();
  run = await first();
  assert.equal(run.status, "review");
  assert.equal(run.assessment.failed, true);
  assert(run.history.some((h) => h.title === "Accepted"));
  assert(!JSON.stringify(await api("state")).includes(credentials.key));
  const before = calls.length;
  await api("inference", { ...saved, enabled: false }, 400);
  assert.deepEqual((await api("state")).inference, saved);
  await api("inference/remove", {});
  await api("decision", { id, action: "retriage", note: "" });
  await step();
  assert.equal(calls.length, before);
  assert.equal((await first()).status, "review");
  assert.equal((await first()).assessment.failed, true);
  assert.equal((await api("state")).requiredStep, "inference");
  assert.equal((await api("state")).inference, undefined);
  assert.equal(await store.db.inference(), null);
});

test("only one local admin, logout revocation and isolated demo", async (t) => {
  const { api } = await fixture(t);
  await api("state", undefined, 401);
  await api("login", { demo: true });
  assert.equal((await api("state")).runs.length, 8);
  await api("deploy", config, 400);
  await api("logout", {});
  await api("login", login);
  assert.equal((await api("state")).runs.length, 0);
  await api("logout", {});
  await api("state", undefined, 401);
  await api("login", { ...login, email: "another@example.org" }, 401);
  await api("login", { ...login, setup: false });
  assert.equal((await api("session")).email, login.email);
});

test("organisation setup resumes without intake and project credentials stay scoped", async (t) => {
  const { api, store } = await fixture(t);
  const rules = { inference: "rules" };
  await api("org/complete", rules, 401);
  await api("login", { demo: true });
  await api("org/inference", rules, 403);
  await api(
    "projects",
    { ...config, factory: (await api("state")).factories[0].id },
    400,
  );
  await api("org/complete", rules, 403);
  await api("login", login);
  assert.equal((await api("state")).requiredStep, "organisation");
  await api("org", { name: "Studio", description: "" });
  assert.equal((await api("state")).requiredStep, "inference");
  assert.equal((await api("state")).org.inferenceReviewed, false);
  await api("org/inference", { inference: "saved" }, 409);
  await api("org/inference", rules, 400);
  await api("org/complete", rules, 400);
  await api("inference", testConnection);
  assert.equal((await api("state")).inference.enabled, true);
  await api("org/inference", { inference: "saved" });
  const reviewed = await api("state");
  assert.equal(reviewed.org.inferenceReviewed, true);
  assert.equal(reviewed.requiredStep, undefined);
  assert.equal(reviewed.org.setupComplete, false);
  assert.equal("defaults" in reviewed, false);
  await api("deploy", workflow, 409);
  await api("v1/deploy", workflow, 409);
  await api("projects", config, 409);
  await api("logout", {});
  await api("login", { ...login, setup: false });
  const state = await api("state");
  assert.equal(state.org.setupComplete, false);
  assert.equal(state.org.inferenceReviewed, true);
  assert.equal(state.requiredStep, undefined);
  await api("org/complete", rules, 400);
  await api("deploy", workflow, 409);
  await api("org/complete", { inference: "saved" });
  await api("org", { name: "Renamed", description: "" });
  assert.equal((await api("state")).org.setupComplete, true);
  assert.equal((await api("state")).requiredStep, undefined);
  await api("deploy", workflow);
  await api("test", { ...config, key: undefined }, 400);
  await api("projects", { ...config, key: undefined }, 400);
  await api("test", { ...config, teamKey: "BAD" }, 502);
  const tested = await api("test", config);
  assert.equal(tested.workspace, "Studio");
  assert.equal(tested.team, "Engineering");
  assert.equal((await api("state")).projects.length, 0);
  await api("projects", config);
  const saved = await store.db.project(config.id);
  assert.equal(saved.credentials.includes(key), false);
  assert.equal(JSON.stringify(await api("state")).includes(key), false);
  assert.deepEqual(
    await api("test", { ...config, version: 1, key: undefined }),
    tested,
  );
  await api("projects", { ...config, version: 1, key: undefined });
  await api("test", { ...config, id: randomUUID(), key: undefined }, 400);
  const github = {
    ...config,
    id: randomUUID(),
    intakeProvider: "github",
    teamKey: "owner/repo",
    triggers: ["issue_created"],
    key: undefined,
  };
  await api("test", { ...github, teamKey: "invalid" }, 400);
  await api("projects", github);
  const projects = (await api("state")).projects;
  assert.equal(
    projects.find((p) => p.id === config.id).intakeProvider,
    "linear",
  );
  assert.equal(
    projects.find((p) => p.id === github.id).intakeProvider,
    "github",
  );
});

test("missing AI details after setup preserve history and block only new factories", async (t) => {
  const { api, store } = await fixture(t, {
    testConnection: testInference.testConnection,
  });
  await api("login", login);
  await api("org", { name: "Studio", description: "" });
  await completeSetup(api);
  const factory = workflow;
  const { revision } = await launch(api, {
    ...config,
    mode: "sandbox",
    secret: undefined,
    key: undefined,
  });
  const { id } = await api("simulate", {
    id: config.id,
    title: "Report",
    description: "Add an export button",
  });
  const saved = {
    baseUrl: "https://example.org/v1",
    model: "example",
    key,
    enabled: true,
  };
  for (const missing of ["baseUrl", "model", "key"]) {
    await store.db.saveInference(
      store.secrets.seal("organisation:inference:v1", {
        ...saved,
        [missing]: undefined,
      }),
    );
    const state = routes.state.output.parse(await api("state"));
    assert.equal(state.requiredStep, "inference");
    assert.equal(state.inference.incomplete, true);
    assert.equal(state.runs[0].id, id);
    assert.equal(JSON.stringify(state).includes(key), false);
    await api("deploy", { ...factory, id: randomUUID() }, 409);
    await api("org/complete", { inference: "saved" }, 409);
  }
  await api("deploy", { ...factory, revision, name: "Updated" });
  const now = Date.now();
  await store.advance(now + 5000);
  await store.advance(now + 10000);
  assert.equal((await api("state")).runs[0].status, "review");
  await store.db.saveInference(
    store.secrets.seal("organisation:inference:v1", {
      ...saved,
      enabled: false,
    }),
  );
  assert.equal((await api("state")).requiredStep, "inference");
  await api("org/inference", { inference: "saved" }, 409);
  await api("org/complete", { inference: "saved" }, 409);
  await api("inference/remove", {});
  assert.equal((await api("state")).requiredStep, "inference");
  await api("deploy", { ...factory, id: randomUUID() }, 409);
  await api("inference", testConnection);
  assert.equal((await api("state")).requiredStep, undefined);
  const second = await api("deploy", { ...factory, id: randomUUID() });
  assert.notEqual(second.revision, revision);
});

test("projects share workflow revisions, keep independent histories and reassign only future events", async (t) => {
  const { api, send, store } = await fixture(t);
  await api("login", login);
  await api("org", { name: "Studio", description: "" });
  await completeSetup(api);
  const { revision } = await launch(api);
  const other = {
    id: randomUUID(),
    name: "Second project",
    factory: workflow.id,
    mode: "sandbox",
    teamKey: "OTHER",
    triggers: ["issue_created"],
  };
  await api("projects", { ...other, factory: undefined }, 400);
  await api("projects", { ...other, factory: randomUUID() }, 404);
  await api("deploy", { ...workflow, revision, repository: null }, 400);
  await api("projects", other);
  const sample = { id: other.id, title: "CSV", description: issue.description };
  await api("simulate", { ...sample, id: workflow.id }, 404);
  const first = await api("simulate", sample);
  const event = { action: "create", type: "Issue", data: issue };
  assert.equal(await send(event, "before"), 200);
  const next = await api("deploy", {
    ...workflow,
    name: "Delivery v2",
    revision,
    reviewAll: true,
  });
  const second = await api("simulate", sample);
  const alternate = { id: randomUUID(), name: "Alternate workflow" };
  const assigned = await api("deploy", alternate);
  const changed = {
    ...config,
    version: 1,
    name: "Renamed",
    factory: alternate.id,
    key: "",
    secret: "",
  };
  await api("projects", changed);
  await api("projects", changed, 409);
  await api("projects", { ...config, id: randomUUID() }, 409);
  await api("test", { ...config, id: randomUUID() }, 409);
  assert.equal(await send(event, "before"), 200);
  assert.equal(
    await send(
      { ...event, data: { ...issue, id: "new-issue", identifier: "ENG-2" } },
      "after",
    ),
    200,
  );
  await send(event, "redelivered");
  await store.processDeliveries();
  const now = Date.now();
  await store.advance(now + 3000);
  await store.advance(now + 8000);
  const state = routes.state.output.parse(await api("state"));
  assert.equal(state.runs.length, 4);
  const before = state.runs.find((r) => r.identifier === "ENG-1");
  const after = state.runs.find((r) => r.identifier === "ENG-2");
  assert.deepEqual(
    [
      before.project,
      before.projectName,
      before.version,
      before.factory,
      before.factoryName,
      before.revision,
    ],
    [config.id, config.name, 1, workflow.id, workflow.name, revision],
  );
  assert.deepEqual(
    [
      after.project,
      after.projectName,
      after.version,
      after.factory,
      after.revision,
    ],
    [config.id, "Renamed", 2, alternate.id, assigned.revision],
  );
  assert.equal(
    state.deliveries.find((d) => d.delivery === "redelivered").run,
    before.id,
  );
  assert.equal(
    state.deliveries.find((d) => d.delivery === "before").duplicates,
    1,
  );
  const info = ({ id }) => {
    const r = state.runs.find((r) => r.id === id);
    return [r.project, r.factory, r.revision, r.status];
  };
  assert.deepEqual(info(first), [other.id, workflow.id, revision, "accepted"]);
  assert.deepEqual(info(second), [
    other.id,
    workflow.id,
    next.revision,
    "review",
  ]);
  assert.deepEqual(
    state.assignments
      .filter((a) => a.project === config.id)
      .map((a) => a.factory),
    [alternate.id, workflow.id],
  );
});

test("concurrent live project saves cannot claim the same upstream source", async (t) => {
  const { api } = await fixture(t);
  await api("login", login);
  await api("org", { name: "Studio", description: "" });
  await completeSetup(api);
  await api("deploy", workflow);
  const results = await Promise.all(
    [config, { ...config, id: randomUUID() }].map((project) =>
      api("projects", project, [200, 409]),
    ),
  );
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal((await api("state")).projects.length, 1);
});

test("HTTP deployment, signed events, duplicate filtering, revision pinning and decisions", async (t) => {
  const { api, store, dir, send } = await fixture(t);
  await api("login", login);
  await api("org", { name: "Studio", description: "Pilot" });
  await completeSetup(api);
  const { revision } = await api("deploy", workflow);
  await api("test", { ...config, teamKey: "BAD" }, 502);
  assert.equal((await api("test", config)).teamId, "team");
  await api("projects", config);
  const files = await api("deployments/" + revision);
  const repo = join(dir, "factories", workflow.id);
  for (const [path, content] of Object.entries(files)) {
    assert.equal(
      execFileSync("git", ["show", revision + ":" + path], {
        cwd: repo,
        encoding: "utf8",
      }),
      content,
    );
    assert(!content.includes(secret) && !content.includes(key));
  }
  const saved = await store.project(config.id);
  assert(!Buffer.from(saved.credentials).includes(key));
  assert(!JSON.stringify(await api("state")).includes(secret));
  const event = { action: "create", type: "Issue", data: issue };
  assert.equal(await send(event, randomUUID(), "wrong"), 401);
  assert.equal(await send({ ...event, webhookTimestamp: 1 }), 401);
  assert.equal(await send({ ...event, organizationId: "other" }), 200);
  assert.equal(
    await send({ ...event, data: { ...issue, teamId: "other" } }),
    200,
  );
  assert.equal((await api("state")).runs.length, 0);
  assert.equal(await send(event, "delivery"), 200);
  assert.equal(await send(event, "delivery"), 200);
  assert.equal(await send(event), 200);
  const runs = async () => (await api("state")).runs;
  assert.equal((await runs()).length, 0);
  await store.processDeliveries();
  const { deliveries } = routes.state.output.parse(await api("state"));
  assert.equal(deliveries.filter((d) => d.status === "ignored").length, 2);
  assert.equal(deliveries.find((d) => d.delivery === "delivery").duplicates, 1);
  assert.equal(
    deliveries.find((d) => d.status === "duplicate").run,
    (await runs())[0].id,
  );
  assert.equal((await runs()).length, 1);
  assert.equal((await runs())[0].status, "intake");
  const edited = { ...workflow, revision, reviewAll: true };
  const deployed = await api("deploy", edited);
  assert.notEqual(deployed.revision, revision);
  await api("deploy", edited, 409);
  const reply = {
    type: "Comment",
    action: "create",
    data: {
      id: "comment",
      body: "Please include the current month only.",
      issueId: "issue",
    },
  };
  await send(reply);
  assert.equal((await runs()).length, 1);
  assert.equal(
    await send({ ...reply, data: { ...reply.data, parentId: "thread" } }),
    200,
  );
  const update = {
    type: "Issue",
    action: "update",
    data: { ...issue, updatedAt: "now", labelIds: ["target"] },
    updatedFrom: { labelIds: ["target"] },
  };
  await send(update);
  await store.processDeliveries();
  assert.equal((await runs()).length, 2);
  await send({ ...update, updatedFrom: { labelIds: [] } });
  await store.processDeliveries();
  assert.equal((await runs()).length, 3);
  const now = Date.now();
  await store.advance(now + 2500);
  assert((await runs()).every((r) => r.status === "triage"));
  await store.advance(now + 6500);
  const [label, comment, initial] = await runs();
  assert.equal(label.event, "issue_labeled");
  assert.equal(comment.event, "comment_reply");
  assert.equal(comment.status, "review");
  assert.equal(initial.status, "accepted");
  assert.equal(initial.revision, revision);
  assert.equal(initial.history.length, 4);
  await api("decision", {
    id: comment.id,
    action: "accepted",
    note: "Approved for pilot",
  });
  await api(
    "decision",
    { id: comment.id, action: "declined", note: "Too late" },
    409,
  );
  await api("decision", {
    id: label.id,
    action: "declined",
    note: "Out of scope",
  });
  assert.deepEqual(
    (await runs()).map((r) => r.status),
    ["declined", "accepted", "accepted"],
  );
});

test("pending runs survive restart, context loops back to triage, benchmark flag retained", async (t) => {
  const dir = temp(t);
  const db = await rootDb.isolated();
  const key = randomBytes(32);
  let s = openStore(dir, key, db, { infer: testInference });
  await s.saveOrg("Studio", "");
  await s.configure(testConnection);
  const id = randomUUID();
  await s.deploy(workflow.id, { name: workflow.name, reviewAll: false });
  await s.saveProject(id, {
    factory: workflow.id,
    name: "Test",
    mode: "sandbox",
    teamKey: "ENG",
    triggers: ["issue_created"],
    description: "",
  });
  const n = await simulate(s, await s.project(id), "Fix billing", "", 100);
  await s.decide(n, "benchmark", "");
  s = openStore(dir, key, db, { infer: testInference });
  t.after(() => db.dispose());
  await s.advance(2200);
  await s.advance(6000);
  const first = async () => (await s.snapshot()).runs[0];
  assert.equal((await first()).status, "context");
  assert.equal((await first()).benchmark, true);
  await s.decide(n, "context", "Invoices should load within a second.");
  await s.advance(Date.now() + 3000);
  assert.equal((await first()).status, "review");
  assert.equal((await first()).benchmark, true);
  assert.deepEqual((await first()).surfaces, ["Payments"]);
  assert.equal((await first()).category, "Bug");
});
test("Open Factory graph and worker references resolve", () => {
  const tree = generate(workflow);
  const factory = parse(tree["factory.yaml"]);
  assert.equal(factory.schemaVersion, "0.2.0");
  const bp = factory.blueprint;
  assert.equal(bp.start.to, "intake");
  assert.equal(bp.stages.intake.to, "triage");
  assert.equal(bp.stages.triage.to, "end");
  const front = (file) => parse(tree[file].split("---")[1]);
  assert.equal(
    front("workers/" + bp.worker + "/worker.md").workerRole,
    "foreman",
  );
  assert.deepEqual(factory.repositories, []);
  assert.equal(factory["x-spinning-cogs"].teamKey, undefined);
  assert.equal(triage(issue, {}).status, "accepted");
});
test("ciphertext is bound to its project and tampering fails closed", () => {
  const v = vault(randomBytes(32)),
    sealed = v.seal("one", { key, secret });
  assert.deepEqual(v.open("one", sealed), { key, secret });
  assert.throws(() => v.open("two", sealed));
  sealed[31] ^= 1;
  assert.throws(() => v.open("one", sealed));
  assert.throws(() => authProvider({ AUTH_PROVIDER: "supabase" }, {}));
});
test("Supabase password exchange only admits the pinned admin", async () => {
  const env = {
    AUTH_PROVIDER: "supabase",
    SUPABASE_ADMIN_ID: "admin-id",
    SUPABASE_PUBLISHABLE_KEY: "public-test-key",
    SUPABASE_URL: "https://project.example.org",
  };
  let id = "admin-id";
  const provider = authProvider(env, {}, async (url, options) => {
    assert.match(String(url), /auth\/v1\/token\?grant_type=password/);
    assert.equal(JSON.parse(options.body).email, login.email);
    return Response.json({
      access_token: "access",
      refresh_token: "refresh",
      expires_in: 3600,
      token_type: "bearer",
      user: { id, email: login.email },
    });
  });
  assert.equal(provider.setup(), false);
  assert.equal(await provider.login(login.email, login.password), login.email);
  id = "someone-else";
  await assert.rejects(provider.login(login.email, login.password), {
    status: 401,
  });
});

test("Hono enforces API request guards and session cookie lifetime", async (t) => {
  const { url } = await fixture(t);
  const headers = { "X-Cogs": "1", "Content-Type": "application/json" };
  const post = (body, fields = headers) =>
    fetch(url + "/api/login", { method: "POST", headers: fields, body });
  // The API works standalone even when the console has been built.
  assert.equal((await fetch(url + "/")).status, 404);
  const blocked = await fetch(url + "/api/session");
  assert.equal(blocked.status, 403);
  assert.equal(blocked.headers.get("cache-control"), "no-store");
  assert.match(
    blocked.headers.get("content-security-policy"),
    /default-src 'self'/,
  );
  assert.equal((await post("{")).status, 400);
  assert.equal((await post("null")).status, 400);
  // The server may close this socket before consuming the oversized body.
  assert.equal(
    (
      await post("x".repeat(128 * 1024 + 1), {
        ...headers,
        Connection: "close",
      })
    ).status,
    400,
  );
  assert.equal(
    (await post("{}", { "X-Cogs": "1", "Content-Type": "text/plain" })).status,
    400,
  );
  const response = await post(JSON.stringify({ demo: true }));
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /Max-Age=3600\b/i);
  const credentials = { ...headers, Cookie: cookie.split(";")[0] };
  const state = () => fetch(url + "/api/state", { headers: credentials });
  assert.equal((await state()).status, 200);
  await fetch(url + "/api/logout", {
    method: "POST",
    headers: credentials,
    body: "{}",
  });
  assert.equal((await state()).status, 401);
});
test("Hono rate limits repeated login attempts and returns JSON", async (t) => {
  const { api } = await fixture(t);
  for (let i = 0; i < 10; i++) await api("login", {}, 400);
  assert.match((await api("login", {}, 429)).error, /Too many attempts/);
});
test("generated SDK drives the versioned API and workers claim once", async (t) => {
  const { url, store, api } = await fixture(t);
  let cookie = "";
  const sdk = createSdk({
    baseUrl: url,
    fetch: async (req) => {
      req.headers.set("cookie", cookie);
      const response = await fetch(req);
      if (response.headers.has("set-cookie"))
        cookie = response.headers.get("set-cookie").split(";")[0];
      return response;
    },
  });
  assert.equal((await sdk.session()).setup, true);
  await sdk.login(login);
  await sdk.saveOrganisation({ name: "Example", description: "Testing" });
  await sdk.saveInference(testConnection);
  await sdk.confirmInference({ inference: "saved" });
  await sdk.completeSetup({ inference: "saved" });
  const project = {
    factory: workflow.id,
    id: randomUUID(),
    name: "Pilot",
    mode: "sandbox",
    teamKey: "TEST",
    triggers: ["issue_created"],
  };
  const { revision } = await sdk.deploy(workflow);
  await sdk.saveProject(project);
  const { id } = await sdk.simulate({
    id: project.id,
    title: "Export CSV",
    description: "Export filtered results for this month",
  });
  const now = Date.now();
  for (const time of [now + 3000, now + 7000]) {
    const claims = await Promise.all([
      store.advance(time),
      store.advance(time),
    ]);
    assert.equal(claims[0] + claims[1], 1);
  }
  const state = routes.state.output.parse(await sdk.state());
  assert.equal(state.runs[0].id, id);
  assert.equal(state.runs[0].history.length, 4);
  assert.ok((await sdk.deployment(revision))["factory.yaml"]);
  const doc = await (await fetch(url + "/openapi.json")).json();
  for (const { path } of Object.values(routes))
    assert.ok(doc.paths["/api/v1" + path]);
  for (const path of [
    "/ready",
    "/health",
    "/docs",
    "/docs/swagger-ui-bundle.js",
  ])
    assert.equal((await fetch(url + path)).status, 200);
  await sdk.logout({});
  await assert.rejects(sdk.state(), { status: 401 });
  await api("state", undefined, 401);
});

test("PostgreSQL upgrade preserves historical bindings, queued work, account credentials and unresolved source conflicts", async (t) => {
  const schema = "isolated_" + randomUUID().replaceAll("-", "");
  await rootDb.pool.query("CREATE SCHEMA " + schema);
  const db = database(
    { connectionString: process.env.TEST_DATABASE_URL },
    schema,
  );
  t.after(() => db.dispose());
  const query = (sql, params) => db.pool.query(sql, params);
  const file = (name) =>
    readFileSync(
      new URL("../packages/database/migrations/" + name, import.meta.url),
      "utf8",
    );
  const journal = JSON.parse(file("meta/_journal.json")).entries.slice(0, 6);
  for (const entry of journal) await query(file(entry.tag + ".sql"));
  await query(
    "create table __drizzle_migrations (id serial primary key, hash text not null, created_at bigint)",
  );
  await query(
    "insert into __drizzle_migrations(hash,created_at) values('fixture',$1)",
    [journal.at(-1).when],
  );
  const master = randomBytes(32);
  const crypto = vault(master);
  const id = config.id;
  const conflict = randomUUID();
  const previous = {
    codeForge: "gitlab",
    owner: "team/group",
    name: "service",
    repositoryId: 15,
  };
  const current = { codeForge: "github", owner: "team", name: "service" };
  const unassigned = {
    codeForge: "github",
    owner: "team",
    name: "other",
    repositoryId: 18,
  };
  const account = crypto.seal("organisation:repository:v1:github", {
    account: "legacy",
    access: "private",
  });
  await query("insert into repository_accounts values('github',$1)", [account]);
  await query(
    "insert into org(name,description,repository,intake,setup_complete) values('Studio','',$1,$2,true)",
    [
      { repository: unassigned },
      crypto.seal("organisation:intake:v1", {
        intakeProvider: "linear",
        teamKey: "ENG",
        key,
      }),
    ],
  );
  const source = {
    mode: "live",
    teamKey: "org/requests",
    intakeProvider: "github",
    triggers: ["issue_created"],
    reviewAll: false,
  };
  for (const [revision, factory, created, name, repository] of [
    ["past", id, 100, "Earlier", previous],
    ["now", id, 200, "Current", current],
    ["overlap", conflict, 300, "Duplicate", null],
  ])
    await query("insert into deployments values($1,$2,$3,$4,$5)", [
      revision,
      factory,
      created,
      { ...source, name, repository },
      { "factory.yaml": name },
    ]);
  for (const [factory, revision] of [
    [id, "now"],
    [conflict, "overlap"],
  ])
    await query("insert into factories values($1,$2,$3,345)", [
      factory,
      revision,
      crypto.seal(factory, { secret }),
    ]);
  await query(
    "insert into tickets(factory,event_id,delivery,request) values($1,'old','old',$2)",
    [id, { ...issue, eventId: "old", event: "issue_created" }],
  );
  await query("insert into runs values(1,'past',125,null,$1)", [
    {
      status: "accepted",
      history: [{ at: 125, title: "Done", detail: "Old" }],
    },
  ]);
  const payload = crypto.seal("github:" + id + ":queued", {
    ...issue,
    event: "issue_created",
    eventId: "queued",
  });
  await query(
    "insert into deliveries(factory,revision,delivery,received,status,due,payload) values($1,'past','queued',150,'queued',150,$2)",
    [id, payload],
  );
  await db.upgrade();
  await db.upgrade();
  const store = openStore(temp(t), master, db);
  const state = await store.snapshot();
  assert.deepEqual(state.legacyRepository, unassigned);
  assert.equal(state.org.setupComplete, true);
  assert.deepEqual((await db.repositoryAccounts())[0].credentials, account);
  assert.equal(state.projects.length, 2);
  assert.ok(state.projects.every((p) => p.routingConflict));
  const p = await db.project(id);
  assert.equal(p.received, 345);
  assert.deepEqual(p.config.repository, current);
  assert.equal(crypto.open(id, p.credentials).secret, secret);
  assert.equal(state.assignments.length, 3);
  assert.deepEqual(await db.deploymentFiles("past"), {
    "factory.yaml": "Earlier",
  });
  assert.equal(state.runs[0].history[0].title, "Done");
  assert.equal(state.deliveries[0].version, 1);
  await assert.rejects(store.checkRoute(id, p.config), /Another live project/);
  await store.saveProject(
    conflict,
    { ...source, mode: "sandbox", factory: conflict, name: "Separate" },
    undefined,
    1,
  );
  await store.checkRoute(id, p.config);
  await store.processDeliveries();
  const history = await store.snapshot();
  assert.equal(history.runs.length, 2);
  for (const run of history.runs) {
    assert.deepEqual(
      [run.project, run.factory, run.revision, run.projectName, run.version],
      [id, id, "past", "Earlier", 1],
    );
    assert.deepEqual(run.repository, previous);
  }
  assert.equal(history.deliveries[0].status, "created");
  await store.saveProject(randomUUID(), {
    ...source,
    name: "Adopted",
    mode: "sandbox",
    factory: id,
    repository: unassigned,
  });
  assert.equal((await store.snapshot()).legacyRepository, undefined);
});

test("SQLite migration preserves encrypted credentials, IDs and history and refuses overwrite", async (t) => {
  const db = await rootDb.isolated();
  t.after(() => db.dispose());
  const path = join(temp(t), "legacy.sqlite");
  const legacy = new DatabaseSync(path);
  legacy.exec(`
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS admin(email TEXT PRIMARY KEY,salt BLOB, hash BLOB);
 CREATE TABLE IF NOT EXISTS org(id INTEGER PRIMARY KEY CHECK(id=1), name TEXT, description TEXT);
 CREATE TABLE IF NOT EXISTS factories(id TEXT PRIMARY KEY, revision TEXT, credentials BLOB, received INTEGER);
 CREATE TABLE IF NOT EXISTS deployments(revision TEXT PRIMARY KEY, factory TEXT, created INTEGER, config TEXT, files TEXT);
 CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY, factory TEXT, eventId TEXT, delivery TEXT, request TEXT, UNIQUE(factory,eventId), UNIQUE(factory,delivery));
 CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY REFERENCES tickets(id), revision TEXT REFERENCES deployments(revision), created INTEGER, due INTEGER, state TEXT);
 CREATE INDEX IF NOT EXISTS pending ON runs(due);
 `);
  const v = vault(randomBytes(32));
  legacy
    .prepare("INSERT INTO admin VALUES(?,?,?)")
    .run(login.email, randomBytes(16), randomBytes(64));
  legacy.prepare("INSERT INTO org VALUES(1,?,?)").run("Test", "Pilot");
  legacy
    .prepare("INSERT INTO deployments VALUES(?,?,?,?,?)")
    .run("sha", config.id, 1, '{"mode":"live"}', "{}");
  legacy
    .prepare("INSERT INTO factories VALUES(?,?,?,?)")
    .run(config.id, "sha", v.seal(config.id, { key, secret }), null);
  legacy
    .prepare("INSERT INTO tickets VALUES(?,?,?,?,?)")
    .run(45, config.id, "event", "delivery", JSON.stringify(issue));
  legacy
    .prepare("INSERT INTO runs VALUES(?,?,?,?,?)")
    .run(45, "sha", 1, null, '{"status":"accepted","history":[{"at":1}]}');
  legacy.close();
  await assert.rejects(importPilot(db, path, vault(randomBytes(32)).open));
  assert.equal(await db.org(), undefined);
  await importPilot(db, path, v.open);
  assert.equal((await db.admin()).email, login.email);
  const f = await db.project(config.id);
  assert.equal(v.open(config.id, f.credentials).key, key);
  assert.equal((await db.snapshot()).runs[0].history[0].at, 1);
  assert.equal(await db.intake(f, { eventId: "other" }, "next", 10, {}), 46);
  await assert.rejects(importPilot(db, path, v.open), /empty/);
});

test("reply lookup survives redeploy, retries with a bound and can be recovered once", async (t) => {
  let calls = 0,
    offline = true;
  const { api, send, store } = await fixture(
    t,
    undefined,
    async (url, opts) => {
      if (JSON.parse(opts.body).query.includes("query Issue")) {
        calls++;
        if (offline) return Response.json({ data: { issue: null } });
      }
      return request(url, opts);
    },
  );
  await api("deliveries/retry", { id: 1 }, 401);
  await api("login", login);
  await api("org", { name: "Studio", description: "Pilot" });
  await completeSetup(api);
  const { revision } = await launch(api);
  const data = {
    id: "reply",
    issueId: "issue",
    parentId: "top",
    body: "Private reply",
  };
  const reply = { type: "Comment", action: "create", data };
  assert.equal(await send(reply, "a"), 200);
  assert.equal(await send(reply, "a"), 200);
  const read = async () =>
    (await api("state")).deliveries.find((d) => d.delivery === "a");
  const queued = await read();
  assert.equal(queued.status, "queued");
  assert.equal(queued.duplicates, 1);
  assert.equal(calls, 0);
  const row = (await store.db.pool.query("select payload from deliveries"))
    .rows[0];
  assert(!row.payload.includes(data.body));
  assert(!JSON.stringify(await api("state")).includes(data.body));
  await api("deliveries/retry", { id: queued.id }, 409);
  await api("deploy", { ...workflow, revision, reviewAll: true });
  await api("projects", { ...config, version: 1, triggers: ["issue_created"] });
  await send(reply, "disabled");
  assert.equal((await api("state")).deliveries[0].status, "ignored");
  const now = Date.now();
  await Promise.all([
    store.processDeliveries(now),
    store.processDeliveries(now),
  ]);
  assert.equal(calls, 1);
  assert.equal((await read()).status, "retrying");
  assert.equal(await store.processDeliveries(now + 4999), 0);
  await store.processDeliveries(now + 5000);
  assert.equal(await store.processDeliveries(now + 34999), 0);
  await store.processDeliveries(now + 35000);
  await store.processDeliveries(now + 100000);
  assert.equal(calls, 3);
  const failed = await read();
  assert.equal(failed.status, "failed");
  assert.equal(failed.attempts, 3);
  assert.equal(failed.reason, "Parent issue lookup failed");
  assert.equal((await api("state")).runs.length, 0);
  offline = false;
  await api("deliveries/retry", { id: queued.id });
  await api("deliveries/retry", { id: queued.id }, 409);
  await store.processDeliveries();
  await api("deliveries/retry", { id: queued.id }, 409);
  const { runs } = await api("state");
  assert.equal(runs.length, 1);
  assert.equal(runs[0].revision, revision);
  assert.equal(runs[0].comment, data.body);
  assert.equal(runs[0].description, issue.description);
  assert.equal(runs[0].id, (await read()).run);
  assert.equal(
    (
      await store.db.pool.query(
        "select count(*)::int as n from deliveries where payload is not null",
      )
    ).rows[0].n,
    0,
  );
});

test("expired claims cannot overwrite a recovered delivery or create another run", async (t) => {
  const { api, send, store } = await fixture(t);
  await api("login", login);
  await api("org", { name: "Studio", description: "Pilot" });
  await completeSetup(api);
  await launch(api);
  const event = { type: "Issue", action: "create", data: issue };
  await send(event, "lost");
  const now = Date.now();
  const [abandoned] = await store.db.claimDeliveries(now, 3);
  assert.equal(await store.processDeliveries(now + 29999), 0);
  await store.processDeliveries(now + 30000);
  await store.db.finishDelivery(abandoned, { status: "failed" });
  const state = await api("state");
  assert.equal(state.runs.length, 1);
  assert.equal(state.deliveries[0].status, "created");
  assert.equal(state.deliveries[0].attempts, 2);
  await send(event, "separate");
  await store.processDeliveries();
  const latest = await api("state");
  assert.equal(latest.runs.length, 1);
  assert.equal(latest.deliveries[0].status, "duplicate");
  assert.equal(latest.deliveries[0].run, state.runs[0].id);
});
