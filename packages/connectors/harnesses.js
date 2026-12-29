import { constants } from "node:fs";
import { access, realpath, stat } from "node:fs/promises";
import { delimiter, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { nativeHarnesses } from "@cogs/contracts/providers";
import { codexStatus, runCodex } from "./codex.js";
import { claudeStatus, runClaude } from "./claude.js";
import { check } from "./errors.js";
import { checkModel } from "./catalog.js";

// Search only for known executables in absolute PATH entries. A request can
// select an ID, never supply an executable, working directory or arguments.
async function locate(name) {
  if (!name) return;
  const paths = isAbsolute(name)
    ? [name]
    : (process.env.PATH ?? "")
        .split(delimiter)
        .filter(isAbsolute)
        .map((dir) => join(dir, name));
  for (const path of paths) {
    try {
      await access(path, constants.X_OK);
      if ((await stat(path)).isFile()) return await realpath(path);
    } catch {
      // Missing or inaccessible PATH entry.
    }
  }
}

async function executable(id) {
  switch (id) {
    case "codex-bundled":
      return realpath(
        fileURLToPath(import.meta.resolve("@openai/codex/bin/codex.js")),
      );
    case "codex-configured":
      return locate(process.env.COGS_CODEX_BIN);
    case "codex-path":
      return locate("codex");
    case "codex-windows":
      return locate("codex.exe");
    case "claude-path":
      return locate("claude");
    case "claude-windows":
      return locate("claude.exe");
  }
}

async function probe(id, path, onProgress) {
  try {
    if (nativeHarnesses[id].family === "claude")
      return await claudeStatus(path, onProgress);
    const { signedIn, models } = await codexStatus(
      id === "codex-bundled" ? null : path,
      true,
    );
    return signedIn ? { status: "ready", models } : { status: "signed-out" };
  } catch {
    return { status: "unavailable" };
  }
}

export async function discoverHarnesses() {
  const entries = await Promise.all(
    Object.keys(nativeHarnesses).map(async (id) => [
      id,
      await executable(id).catch(() => undefined),
    ]),
  );
  const paths = Object.fromEntries(entries);
  const preferred =
    paths[process.env.COGS_CODEX_BIN ? "codex-configured" : "codex-bundled"];
  // The bundled, PATH and configured executables often point to the same CLI.
  const unique = new Map();
  for (const [id, path] of entries) {
    if (path && !unique.has(path)) unique.set(path, id);
  }
  return Promise.all(
    Array.from(unique, async ([path, id]) => ({
      id,
      ...(await probe(id, path)),
      ...(path === preferred && { codexDefault: true }),
    })),
  );
}

export async function requireHarness(
  { harness: id, model, thinkingLevel },
  onProgress,
) {
  const path = await executable(id);
  check(
    path,
    "Selected CLI is missing. Check the backend installation or choose another harness.",
    502,
  );
  const { status, models } = await probe(id, path, onProgress);
  check(
    status === "ready",
    status === "signed-out"
      ? "Sign in to the selected CLI on the backend host."
      : "Selected CLI is unavailable or incompatible. Check the installation.",
    502,
  );
  checkModel(models, { model, thinkingLevel });
  return path;
}

export async function runHarness({ harness: id, model, thinkingLevel }, task) {
  const input = { ...task, model, thinkingLevel };
  if (nativeHarnesses[id]?.family === "claude") {
    const deadline = Date.now() + 30000;
    const path = await requireHarness(
      { harness: id, model, thinkingLevel },
      task.onProgress,
    );
    const remaining = deadline - Date.now();
    check(remaining > 0, "Claude Code discovery timed out.", 502);
    return runClaude(input, path, remaining);
  }
  // The Codex thread checks its own account before accepting any ticket.
  const path = await executable(id);
  check(
    path,
    "Selected Codex CLI is missing. Check the backend installation.",
    502,
  );
  return runCodex(input, id === "codex-bundled" ? null : path);
}
