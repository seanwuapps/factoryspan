// Test the release image with an isolated volume and generated administrator.
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  readFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { createSdk } from "@cogs/sdk";

const name = "cogs-smoke-" + randomUUID();
const cwd = mkdtempSync(join(process.cwd(), ".cogs/smoke-"));
const env = {
  ...process.env,
  COGS_VOLUME: name,
  COGS_UID: String(process.getuid()),
  COGS_GID: String(process.getgid()),
  CONSOLE_PORT: "0",
  COGS_LOG_PROVIDER: "file",
};
Object.assign(env, {
  COMPOSE_PROJECT_NAME: name,
  COGS_BACKUP_PASSPHRASE_FILE: join(cwd, "passphrase"),
  GNUPGHOME: join(cwd, "gnupg"),
});
mkdirSync(env.GNUPGHOME, { mode: 0o700 });
writeFileSync(env.COGS_BACKUP_PASSPHRASE_FILE, randomUUID(), { mode: 0o600 });
const run = (cmd, ...args) =>
  execFileSync(cmd, args, {
    cwd,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
const compose = (...args) => run("docker", "compose", "-p", name, ...args);
function start() {
  compose("up", "--no-build", "-d", "--wait", "--wait-timeout", "90");
  const baseUrl = "http://" + compose("port", "api", "3490");
  let cookie = "";
  return createSdk({
    baseUrl,
    fetch: async (req) => {
      req.headers.set("cookie", cookie);
      const res = await fetch(req);
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      return res;
    },
  });
}
const login = { email: "smoke@example.org", password: randomUUID() };
try {
  for (const d of ["scripts", "infra"]) mkdirSync(join(cwd, d));
  for (const p of [
    "scripts/setup.sh",
    "scripts/backup.sh",
    "scripts/restore.sh",
    "infra/init-db.sh",
    "compose.yaml",
  ])
    copyFileSync(p, join(cwd, p));
  // Exercise the same CLI in both containers without using a real account.
  copyFileSync("tests/fixtures/codex.mjs", join(cwd, "codex.mjs"));
  chmodSync(join(cwd, "codex.mjs"), 0o755);
  writeFileSync(
    join(cwd, "compose.override.yaml"),
    `services:
  api: &fixture
    environment:
      COGS_CODEX_BIN: /tmp/codex.mjs
    volumes:
      - ./codex.mjs:/tmp/codex.mjs:ro
  worker: *fixture
`,
  );
  run("sh", "scripts/setup.sh");
  run("docker", "volume", "create", name);
  const sdk = start();
  await sdk.login({ ...login, setup: true });
  await sdk.saveOrganisation({
    name: "Persistence check",
    description: "Compose",
  });
  const model = {
    provider: "native",
    harness: "codex-configured",
    model: "fixture",
    thinkingLevel: "high",
    enabled: true,
  };
  await sdk.saveInference(model);
  await sdk.completeSetup({ inference: "saved" });
  assert.deepEqual((await sdk.state()).inference, { ...model, baseUrl: "" });
  const id = randomUUID();
  const factory = randomUUID();
  const { revision } = await sdk.deploy({ id: factory, name: "Delivery" });
  await sdk.saveProject({
    id,
    factory,
    mode: "sandbox",
    name: "Inspection",
    teamKey: "ORG",
    triggers: ["issue_created"],
  });
  await sdk.simulate({
    id,
    title: "Reports",
    description: "Add filters for the previous quarter.",
  });
  for (let i = 0; i < 25; i++) {
    if ((await sdk.state()).runs[0]?.status === "accepted") break;
    await sleep(500);
  }
  const log = readFileSync(join(cwd, ".cogs/logs/runtime.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line).message);
  assert.ok(log.some((message) => message.includes("worker ready")));
  assert.ok(log.some((message) => message.includes("Spinning Cogs API")));
  const before = await sdk.state();
  assert.equal(before.runs[0].status, "accepted");
  assert.equal(before.runs[0].revision, revision);
  assert.equal(before.runs[0].project, id);
  assert.equal(before.runs[0].factory, factory);
  assert.equal(before.runs[0].assessment.thinkingLevel, "high");
  assert.equal(before.runs[0].history.length, 4);
  compose("down");
  const restarted = start();
  await restarted.login(login);
  assert.deepEqual(await restarted.state(), before);
  assert.equal(
    run("git", "-C", ".cogs/factories/" + factory, "rev-parse", "HEAD"),
    revision,
  );
  console.log(
    "PASS: admin, organisation, factory Git revision and completed run survived container recreation",
  );
  compose("stop", "api", "worker");
  run("bash", "scripts/backup.sh", "test.tar.gpg");
  compose("down");
  renameSync(join(cwd, ".cogs/factories"), join(cwd, ".cogs/previous"));
  mkdirSync(join(cwd, ".cogs/factories"));
  env.COGS_VOLUME = name + "-recovered";
  run("docker", "volume", "create", env.COGS_VOLUME);
  compose("up", "-d", "--wait", "db");
  run("bash", "scripts/restore.sh", "test.tar.gpg");
  const recovered = start();
  await recovered.login(login);
  assert.deepEqual(await recovered.state(), before);
  assert.equal(
    run("git", "-C", ".cogs/factories/" + factory, "rev-parse", "HEAD"),
    revision,
  );
  console.log(
    "PASS: encrypted backup restored in a fresh volume with original Git history",
  );
} catch (error) {
  console.error(compose("logs", "--tail", "15", "api", "migrate", "worker"));
  throw error;
} finally {
  compose("down");
  if (env.COGS_VOLUME !== name) run("docker", "volume", "rm", env.COGS_VOLUME);
  run("docker", "volume", "rm", name);
  rmSync(cwd, { recursive: true, force: true });
}
