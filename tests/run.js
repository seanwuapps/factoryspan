import { spawnSync, execFileSync } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
const name = "cogs-test-" + randomUUID();
const password = randomBytes(24).toString("hex");
function docker(...args) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, POSTGRES_PASSWORD: password },
  }).trim();
}
const existing = process.env.TEST_DATABASE_URL;
if (!existing)
  docker(
    "run",
    "-d",
    "--rm",
    "--name",
    name,
    "--tmpfs",
    "/var/lib/postgresql/data",
    "-e",
    "POSTGRES_PASSWORD",
    "-p",
    "127.0.0.1::5432",
    "postgres:17-alpine",
  );
try {
  let url = existing;
  if (!url) {
    const port = docker("port", name, "5432/tcp").split(":").at(-1);
    for (let i = 0; i < 60; i++) {
      try {
        docker("exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "postgres");
        break;
      } catch {
        if (i === 59) throw Error("Test PostgreSQL startup timed out");
        await delay(500);
      }
    }
    url =
      "postgres://postgres:" + password + "@127.0.0.1:" + port + "/postgres";
  }
  const suite = process.argv.includes("--codex")
    ? "tests/codex.live.js"
    : "tests/*.test.js";
  const result = spawnSync(process.execPath, ["--test", suite], {
    stdio: "inherit",
    env: { ...process.env, TEST_DATABASE_URL: url },
  });
  process.exitCode = result.status ?? 1;
} finally {
  if (!existing) docker("stop", "--timeout", "3", name);
}
