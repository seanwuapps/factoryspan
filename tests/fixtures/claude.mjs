#!/usr/bin/env node
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

assert.deepEqual(readdirSync("."), []);
assert.equal(process.env.TEST_DATABASE_URL, undefined);
assert.equal(process.env.ANTHROPIC_API_KEY, undefined);
const args = process.argv.slice(2);
if (args[0] === "--help") {
  console.log(
    "--tools --strict-mcp-config --safe-mode --no-session-persistence --effort",
  );
} else if (args[0] === "auth") {
  assert.deepEqual(args, ["auth", "status"]);
  console.log(
    JSON.stringify({
      loggedIn: true,
      authMethod: "claude.ai",
      email: "private@example.org",
    }),
  );
} else {
  assert.equal(args[0], "--print");
  for (const flag of [
    "--safe-mode",
    "--strict-mcp-config",
    "--no-session-persistence",
  ])
    assert.ok(args.includes(flag));
  assert.equal(args[args.indexOf("--tools") + 1], "");
  if (args.includes("--input-format")) {
    assert.equal(args[args.indexOf("--input-format") + 1], "stream-json");
    assert.equal(args[args.indexOf("--output-format") + 1], "stream-json");
    const input = JSON.parse(readFileSync(0, "utf8"));
    assert.equal(input.type, "control_request");
    assert.deepEqual(input.request, { subtype: "initialize" });
    console.log(JSON.stringify({ type: "system" }));
    console.log(
      JSON.stringify({
        type: "control_response",
        response: {
          request_id: input.request_id,
          subtype: "success",
          response: {
            account: { email: "private@example.org" },
            models: [
              {
                value: "sonnet",
                displayName: "Sonnet",
                supportedEffortLevels: ["medium", "max"],
              },
              { value: "opus[1m]", displayName: "Opus", supportsEffort: false },
              { value: "--tools" },
            ],
          },
        },
      }),
    );
  } else {
    assert.equal(args[args.indexOf("--model") + 1], "sonnet");
    assert.equal(args[args.indexOf("--effort") + 1], "max");
    const prompt = readFileSync(0, "utf8");
    const structured = args.includes("--system-prompt");
    if (structured) {
      const ticket = JSON.parse(prompt);
      assert.deepEqual(Object.keys(ticket), [
        "title",
        "description",
        "comment",
        "context",
      ]);
      assert.ok(!args.includes(ticket.title));
    } else assert.equal(prompt, "Reply with exactly OK.");
    console.log(
      JSON.stringify({
        subtype: "success",
        result: !structured
          ? "OK"
          : JSON.stringify({
              category: "Docs",
              risk: "Standard",
              recommendation: "accepted",
              reason: "Clear scope",
              questions: [],
              surfaces: [],
            }),
        usage: { input_tokens: 20, output_tokens: 36 },
      }),
    );
  }
}
