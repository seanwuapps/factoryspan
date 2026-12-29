import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InputError } from "./errors.js";
import { modelCatalog } from "./catalog.js";

const printArgs = [
  "--print",
  "--safe-mode",
  "--tools",
  "",
  "--strict-mcp-config",
  "--disallowedTools",
  "mcp__*",
  "--no-session-persistence",
];

async function invoke(path, args, input, timeout) {
  const cwd = await mkdtemp(join(tmpdir(), "cogs-claude-"));
  try {
    const { HOME, PATH, WSL_INTEROP } = process.env;
    return await new Promise((resolve, reject) => {
      const child = execFile(
        path,
        args,
        {
          cwd,
          env: { HOME, PATH, WSL_INTEROP },
          timeout,
          killSignal: "SIGKILL",
          maxBuffer: 262144,
          windowsHide: true,
        },
        (error, stdout) => {
          if (error && !(args[0] === "auth" && error.code === 1))
            reject(Error());
          else resolve(stdout);
        },
      );
      child.stdin.on("error", () => {
        if (input) reject(Error());
      });
      child.stdin.end(input || undefined);
    });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

export async function claudeStatus(path, onProgress) {
  const help = await invoke(path, ["--help"], "", 4000);
  if (
    ![
      "--tools",
      "--strict-mcp-config",
      "--safe-mode",
      "--no-session-persistence",
    ].every((flag) => help.includes(flag))
  )
    return { status: "incompatible" };
  const auth = JSON.parse(await invoke(path, ["auth", "status"], "", 4000));
  if (!auth.loggedIn || auth.authMethod !== "claude.ai")
    return { status: "signed-out" };
  onProgress?.("auth status");

  // Claude Code's SDK initialization is a control message, never a user turn.
  const request = {
    type: "control_request",
    request_id: "catalog",
    request: { subtype: "initialize" },
  };
  const output = await invoke(
    path,
    [
      ...printArgs,
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--verbose",
    ],
    JSON.stringify(request) + "\n",
    8000,
  );
  for (const line of output.trim().split(/\r?\n/)) {
    const { type, response } = JSON.parse(line);
    if (
      type !== "control_response" ||
      response?.request_id !== request.request_id
    )
      continue;
    if (response.subtype !== "success") break;
    const models = modelCatalog(
      response.response.models.map((item) => ({
        id: item.value,
        name: item.displayName || item.value,
        thinkingLevels:
          help.includes("--effort") && item.supportsEffort !== false
            ? (item.supportedEffortLevels ?? [])
            : [],
      })),
    );
    onProgress?.("initialize");
    return { status: "ready", models };
  }
  return { status: "incompatible" };
}

export async function runClaude(
  { model, thinkingLevel, instructions, prompt, outputSchema, onProgress },
  path,
  timeout,
) {
  try {
    onProgress?.("--print");
    const response = JSON.parse(
      await invoke(
        path,
        [
          ...printArgs,
          "--model",
          model,
          ...(thinkingLevel ? ["--effort", thinkingLevel] : []),
          ...(instructions ? ["--system-prompt", instructions] : []),
          "--output-format",
          "json",
        ],
        prompt,
        timeout,
      ),
    );
    if (response.is_error || response.subtype !== "success") throw Error();
    onProgress?.("result");
    return {
      output: outputSchema ? JSON.parse(response.result) : response.result,
      total: response.usage?.input_tokens + response.usage?.output_tokens,
    };
  } catch {
    throw new InputError(
      "Claude Code could not complete the task. Check sign-in, model and usage limits.",
      502,
    );
  }
}
