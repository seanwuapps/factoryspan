// Opt-in only. This uses the backend's real ChatGPT subscription for two turns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { database } from "@cogs/database";
import { createSdk } from "@cogs/sdk";
import { vault } from "@cogs/connectors";
import { nativeHarnesses } from "@cogs/contracts/providers";
import { createApp } from "../apps/api/app.ts";
import { advance } from "../apps/api/store.js";

test("sandbox factory → native Codex → validated assessment → local policy", async (t) => {
  const root = database({ connectionString: process.env.TEST_DATABASE_URL });
  const db = await root.isolated();
  const dir = await mkdtemp(join(tmpdir(), "cogs-native-"));
  const key = randomBytes(32);
  const { app, close } = createApp({ db, dir, key, env: {} });
  t.after(async () => {
    await close();
    await db.dispose();
    await root.close();
    await rm(dir, { recursive: true, force: true });
  });
  let cookie = "";
  const sdk = createSdk({
    baseUrl: "http://localhost",
    fetch: async (req) => {
      req.headers.set("cookie", cookie);
      const res = await app.request(req);
      cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
      return res;
    },
  });
  await sdk.login({
    email: "pilot@example.org",
    password: randomUUID(),
    setup: true,
  });
  await sdk.saveOrganisation({ name: "Native harness test", description: "" });
  const { harnesses } = await sdk.discoverHarnesses({});
  const selected = harnesses.find((h) => h.codexDefault);
  assert.equal(
    selected?.status,
    "ready",
    "Sign in with ChatGPT on the configured backend CLI first.",
  );
  const models = selected.models ?? [];
  const model =
    process.env.COGS_TEST_MODEL ||
    (models.find((m) => m.isDefault) ?? models[0])?.id;
  assert.ok(model, "The CLI did not advertise a model.");
  await sdk.saveInference({
    provider: "native",
    harness: selected.id,
    model,
    enabled: true,
  });
  await sdk.completeSetup({ inference: "saved" });
  const id = randomUUID();
  const factory = randomUUID();
  const { revision } = await sdk.deploy({
    id: factory,
    name: "Delivery",
    reviewAll: true,
  });
  await sdk.saveProject({
    id,
    factory,
    mode: "sandbox",
    name: "Native harness test",
    teamKey: "DEMO",
    triggers: ["issue_created"],
  });
  await sdk.simulate({
    id,
    title: "Correct the help heading",
    description:
      "Change the heading 'Geting started' to 'Getting started' on the help page. Leave all other text unchanged.",
  });
  const secrets = vault(key);
  const now = Date.now();
  await advance(db, now + 3000, secrets);
  await advance(db, now + 10000, secrets);
  const {
    runs: [run],
  } = await sdk.state();
  assert.equal(run.revision, revision);
  assert.equal(run.assessment?.failed, false, run.assessment?.reason);
  assert.equal(run.assessment.provider, nativeHarnesses[selected.id].name);
  assert.equal(run.assessment.model, model);
  assert.equal(run.status, "review");
  t.diagnostic(
    JSON.stringify({
      revision,
      run: run.id,
      model,
      tokens: run.assessment.tokens,
      recommendation: run.assessment.recommendation,
      decision: run.status,
    }),
  );
});
