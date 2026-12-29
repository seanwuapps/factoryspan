import test from "node:test";
import assert from "node:assert/strict";
import { harnessSelection } from "@cogs/contracts";
import {
  resolveSelection,
  selectModel,
} from "../apps/web/harness-selection.js";

const codex = {
  id: "codex-path",
  status: "ready",
  models: [
    { id: "quick", thinkingLevels: [] },
    {
      id: "standard",
      isDefault: true,
      thinkingLevels: ["low", "high"],
      defaultThinkingLevel: "high",
    },
  ],
};
const claude = {
  id: "claude-path",
  status: "ready",
  models: [{ id: "other", thinkingLevels: ["medium"] }],
};

test("factory steps share discovery while choosing independent models and levels", () => {
  const catalog = [codex, claude];
  assert.equal(resolveSelection(catalog).valid, false);
  const first = resolveSelection([codex]).value;
  assert.deepEqual(first, {
    harness: codex.id,
    model: "standard",
    thinkingLevel: "high",
  });
  const second = selectModel(claude);
  assert.equal(second.thinkingLevel, undefined);
  for (const choice of [first, second]) {
    assert.deepEqual(harnessSelection.parse(choice), choice);
    assert.ok(resolveSelection(catalog, choice).valid);
  }
  const changed = selectModel(codex, "quick");
  assert.equal(changed.thinkingLevel, undefined);
  assert.deepEqual(resolveSelection(catalog, changed).levels, []);
  assert.deepEqual(resolveSelection(catalog, second).levels, ["medium"]);
});

test("saved selections stay pinned across refreshes, including absent or retired options", () => {
  const saved = { harness: codex.id, model: "standard" };
  assert.deepEqual(resolveSelection([codex], saved).value, saved);
  for (const [catalog, choice] of [
    [[claude], saved],
    [[{ ...codex, status: "signed-out" }], saved],
    [[codex], { ...saved, model: "retired" }],
    [[codex], { ...saved, thinkingLevel: "medium" }],
  ]) {
    const selection = resolveSelection(catalog, choice);
    assert.equal(selection.valid, false);
    assert.deepEqual(selection.value, choice);
  }
});
