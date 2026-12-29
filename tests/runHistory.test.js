import assert from "node:assert/strict";
import test from "node:test";
import { groupByTicket } from "../apps/web/runHistory.js";

test("ticket groups follow the latest matching run and retain older runs across renames", () => {
  const reply = {
    id: 3,
    source: "issue-a",
    identifier: "ENG-1",
    event: "comment_reply",
  };
  const other = { id: 2, source: "issue-b", identifier: "ENG-2" };
  const original = {
    id: 1,
    source: "issue-a",
    identifier: "OLD-1",
    event: "issue_created",
  };
  assert.deepEqual(
    [...groupByTicket([reply, other, original]).values()],
    [[reply, original], [other]],
  );
  assert.deepEqual(
    [...groupByTicket([other, original]).values()],
    [[other], [original]],
  );
});

test("distinct sources and simulations with the same identifier stay separate", () => {
  const live = { id: 4, identifier: "SIM-1", source: "a" };
  const other = { id: 3, identifier: "SIM-1", source: "b" };
  const github = { ...live, id: 5, intakeProvider: "github" };
  const sample = { id: 2, identifier: "SIM-1", sample: true };
  const older = { ...sample, id: 1 };
  assert.deepEqual(
    [...groupByTicket([live, sample, other, older]).values()],
    [[live], [sample, older], [other]],
  );
  assert.equal(
    groupByTicket([
      { ...live, project: "a" },
      { ...live, project: "b" },
    ]).size,
    2,
  );
  assert.equal(groupByTicket([]).size, 0);
  assert.equal(groupByTicket([live, github]).size, 2);
});
