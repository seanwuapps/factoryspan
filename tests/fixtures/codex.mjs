#!/usr/bin/env node
import assert from "node:assert/strict";
import { createInterface } from "node:readline";
import { readdirSync } from "node:fs";

assert.deepEqual(process.argv.slice(2), ["app-server", "--stdio"]);
assert.deepEqual(readdirSync("."), []);
assert.equal(process.env.OPENAI_API_KEY, undefined);
assert.equal(process.env.TEST_DATABASE_URL, undefined);
const send = (message) => console.log(JSON.stringify(message));
let model, structured;
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line);
  if (method === "initialized") continue;
  if (method === "initialize") {
    assert.ok(params.capabilities.experimentalApi);
    send({ id, result: {} });
  } else if (method === "account/read") {
    send({
      id,
      result: {
        account: {
          type: process.argv[1].endsWith("signed-out.mjs")
            ? "apiKey"
            : "chatgpt",
          email: "private@example.org",
        },
      },
    });
  } else if (method === "model/list") {
    assert.equal(params.modelProvider, "openai");
    assert.equal(params.includeHidden, false);
    const page = params.cursor === "next";
    send({
      id,
      result: {
        data: page
          ? [
              {
                model: "fixture",
                displayName: "Test model",
                isDefault: true,
                defaultReasoningEffort: "low",
                supportedReasoningEfforts: [
                  {
                    reasoningEffort: "low",
                    description: "private@example.org",
                  },
                  { reasoningEffort: "high" },
                ],
              },
            ]
          : [
              { model: "hidden", hidden: true },
              { model: "image", inputModalities: ["image"] },
              { model: "fast" },
            ],
        nextCursor: page ? null : "next",
      },
    });
  } else if (method === "thread/start") {
    assert.equal(params.sandbox, "read-only");
    assert.equal(params.approvalPolicy, "never");
    assert.ok(params.ephemeral && params.isolatedDynamicTools);
    assert.deepEqual(params.dynamicTools, []);
    assert.deepEqual(params.environments, []);
    if (
      !params.baseInstructions?.trim() ||
      !params.developerInstructions?.trim() ||
      params.model === "rejected"
    ) {
      send({ id, error: { code: -32600, message: "private@example.org" } });
      continue;
    }
    structured = params.baseInstructions !== "Respond in plain text.";
    if (!structured)
      assert.doesNotMatch(params.developerInstructions, /JSON|triage/i);
    model = params.model;
    send({
      id,
      result: {
        thread: { id: "thread" },
        isolatedDynamicTools: model !== "unsafe",
        modelProvider: "openai",
        model,
      },
    });
  } else {
    assert.equal(method, "turn/start");
    assert.equal(
      params.effort,
      process.argv[1].endsWith("codex.mjs") ? "high" : undefined,
    );
    assert.equal(params.threadId, "thread");
    if (structured) {
      assert.equal(params.outputSchema.additionalProperties, false);
      const ticket = JSON.parse(params.input[0].text);
      assert.deepEqual(Object.keys(ticket), [
        "title",
        "description",
        "comment",
        "context",
      ]);
    } else {
      assert.equal(params.outputSchema, undefined);
      assert.equal(params.input[0].text, "Reply with exactly OK.");
    }
    if (model === "broken") {
      send({ id, error: { message: "private@example.org" } });
      continue;
    }
    send({ id, result: { turn: { id: "turn" } } });
    const notify = (method, fields) =>
      send({
        method,
        params: { threadId: "thread", turnId: "turn", ...fields },
      });
    const answer = {
      category: "Docs",
      recommendation: "accepted",
      risk: "Standard",
      surfaces: [],
      questions: [],
      reason: "Clear change",
    };
    notify("item/agentMessage/delta", { delta: "unvalidated private content" });
    notify("item/agentMessage/delta", { delta: "second fragment" });
    notify("item/completed", {
      item: {
        type: "agentMessage",
        text:
          model === "invalid"
            ? "private@example.org"
            : structured
              ? JSON.stringify(answer)
              : "OK",
      },
    });
    notify("thread/tokenUsage/updated", {
      tokenUsage: { total: { totalTokens: 42 } },
    });
    notify("turn/completed", { turn: { id: "turn", status: "completed" } });
  }
}
