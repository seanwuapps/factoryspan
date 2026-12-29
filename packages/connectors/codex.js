import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { check, InputError } from "./errors.js";
import { checkModel, modelCatalog } from "./catalog.js";

// Run the CLI in an empty directory using the backend user's native
// login. Codex owns OAuth and refresh. Keep application secrets out of its env.
async function withCodex(signal, run, executable) {
  const cwd = await mkdtemp(join(tmpdir(), "cogs-codex-"));
  try {
    const { HOME, CODEX_HOME, PATH, WSL_INTEROP } = process.env;
    const bin =
      executable === undefined ? process.env.COGS_CODEX_BIN : executable;
    const args = ["app-server", "--stdio"];
    if (!bin)
      args.unshift(
        fileURLToPath(import.meta.resolve("@openai/codex/bin/codex.js")),
      );
    const child = spawn(bin || process.execPath, args, {
      cwd,
      env: { HOME, CODEX_HOME, PATH, WSL_INTEROP },
      stdio: ["pipe", "pipe", "ignore"],
    });
    const closed = new Promise((resolve) => child.once("close", resolve));
    const stop = () => {
      child.stdin.destroy();
      child.kill("SIGKILL");
    };
    child.on("error", stop);
    child.stdin.on("error", stop);
    signal.addEventListener("abort", stop, { once: true });
    const lines = createInterface({ input: child.stdout })[
      Symbol.asyncIterator
    ]();
    let id = 0;
    const send = (message) => child.stdin.write(JSON.stringify(message) + "\n");
    async function receive() {
      signal.throwIfAborted();
      const { value, done } = await lines.next();
      if (done) throw Error();
      const message = JSON.parse(value);
      // Never grant app-server requests (tools, approvals or extra input).
      if (message.method && message.id != null) throw Error();
      return message;
    }
    async function request(method, params) {
      send({ id: ++id, method, params });
      for (;;) {
        const response = await receive();
        if (response.id !== id) continue;
        if (response.error) {
          // CLI error messages can include private configuration or paths.
          if (method === "thread/start")
            throw new InputError(
              "Codex rejected thread/start. Check that the selected CLI supports isolated threads.",
              502,
            );
          throw Error();
        }
        return response.result;
      }
    }
    try {
      await request("initialize", {
        clientInfo: { name: "spinning_cogs", version: "0.1.0" },
        capabilities: { experimentalApi: true },
      });
      send({ method: "initialized" });
      const { account } = await request("account/read", {});
      return await run(request, receive, account?.type === "chatgpt");
    } finally {
      const forceClose = setTimeout(stop, 1000);
      child.stdin.end();
      await closed;
      clearTimeout(forceClose);
      signal.removeEventListener("abort", stop);
    }
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

async function listModels(request) {
  const entries = [];
  const seen = new Set();
  let cursor;
  do {
    if (seen.has(cursor) || seen.size >= 20) throw Error();
    seen.add(cursor);
    const page = await request("model/list", {
      modelProvider: "openai",
      includeHidden: false,
      limit: 100,
      cursor,
    });
    for (const item of page.data) {
      if (
        item.hidden ||
        (item.inputModalities && !item.inputModalities.includes("text"))
      )
        continue;
      entries.push({
        id: item.model ?? item.id,
        name: item.displayName || item.model || item.id,
        thinkingLevels: (item.supportedReasoningEfforts ?? []).map(
          (effort) => effort.reasoningEffort,
        ),
        defaultThinkingLevel: item.defaultReasoningEffort ?? undefined,
        ...(item.isDefault && { isDefault: true }),
      });
    }
    cursor = page.nextCursor;
  } while (cursor);
  return modelCatalog(entries);
}

export async function codexStatus(executable, includeModels = false) {
  try {
    return await withCodex(
      AbortSignal.timeout(10000),
      async (request, _, signedIn) => ({
        signedIn,
        ...(signedIn && includeModels && { models: await listModels(request) }),
      }),
      executable,
    );
  } catch {
    throw new InputError(
      "Could not start the backend Codex CLI. Check the installation and account.",
      502,
    );
  }
}

// A structured, tool-free task boundary. The caller owns the task prompt,
// response schema and policy decisions.
export async function runCodex(
  { model, thinkingLevel, prompt, instructions, outputSchema, onProgress },
  executable,
) {
  const signal = AbortSignal.timeout(30000);
  try {
    return await withCodex(
      signal,
      async (request, receive, signedIn) => {
        check(
          signedIn,
          "Sign in to Codex with ChatGPT on the backend host.",
          502,
        );
        onProgress?.("account/read");
        // Native selections use the same CLI session for validation and execution.
        // Legacy Codex connections predate discovery and use the configured binary.
        if (executable !== undefined) {
          checkModel(await listModels(request), { model, thinkingLevel });
          onProgress?.("model/list");
        }
        const session = await request("thread/start", {
          model,
          modelProvider: "openai",
          ephemeral: true,
          isolatedDynamicTools: true,
          dynamicTools: [],
          environments: [],
          sandbox: "read-only",
          approvalPolicy: "never",
          // Isolated dynamic tools require both instruction fields, even for a ping.
          baseInstructions: instructions ?? "Respond in plain text.",
          developerInstructions: outputSchema
            ? "Return only JSON matching the supplied schema."
            : "Return only the requested text without formatting or commentary.",
        });
        // Fail closed if a CLI upgrade no longer honours tool isolation.
        check(
          session.isolatedDynamicTools === true,
          "Codex did not confirm tool isolation. Update the selected CLI and retry.",
          502,
        );
        check(
          session.modelProvider === "openai" && session.model === model,
          "Codex started a thread with a different provider or model. Refresh the model list and retry.",
          502,
        );
        onProgress?.("thread/start");
        const threadId = session.thread.id;
        const { turn } = await request("turn/start", {
          threadId,
          effort: thinkingLevel,
          input: [{ type: "text", text: prompt, text_elements: [] }],
          outputSchema,
        });
        onProgress?.("turn/start");
        let text,
          total,
          receiving = false;
        for (;;) {
          const { method, params } = await receive();
          if (params?.threadId !== threadId) continue;
          if (
            !receiving &&
            method === "item/agentMessage/delta" &&
            params.turnId === turn.id
          ) {
            receiving = true;
            onProgress?.("item/agentMessage/delta");
          }
          if (method === "thread/tokenUsage/updated")
            total = params.tokenUsage.total.totalTokens;
          if (
            method === "item/completed" &&
            params.item.type === "agentMessage"
          )
            text = params.item.text;
          if (method === "turn/completed" && params.turn.id === turn.id) {
            const error = params.turn.error?.codexErrorInfo;
            check(
              !["usageLimitExceeded", "rateLimitExceeded"].includes(error),
              "Codex usage limit reached. Try again later.",
              502,
            );
            check(
              error !== "unauthorized",
              "Sign in to Codex with ChatGPT again on the backend host.",
              502,
            );
            if (params.turn.status !== "completed") throw Error();
            onProgress?.("turn/completed");
            return { output: outputSchema ? JSON.parse(text) : text, total };
          }
        }
      },
      executable,
    );
  } catch (error) {
    if (error instanceof InputError) throw error;
    signal.throwIfAborted();
    throw new InputError(
      "Codex could not complete the task. Check your model and subscription, or sign in again.",
      502,
    );
  }
}
