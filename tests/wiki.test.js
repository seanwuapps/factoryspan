import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { once } from "node:events";

const script = fileURLToPath(new URL("../scripts/wiki.js", import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "cogs-wiki-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const write = (f, text) => writeFileSync(join(cwd, f), text);
  const read = (f) => readFileSync(join(cwd, f), "utf8");
  mkdirSync(join(cwd, "docs/wiki"), { recursive: true });
  mkdirSync(join(cwd, ".agents/skills/cogs-wiki"), { recursive: true });
  write(
    ".agents/skills/cogs-wiki/SKILL.md",
    "[Wiki](../../../docs/wiki/index.md)",
  );
  write("README.md", "# Guide\n[Wiki](docs/wiki/index.md)");
  write(
    "docs/plan.md",
    "# Plan\n## First step\n## First step\nVerify a delivery.",
  );
  write(
    "docs/wiki/index.md",
    "# Wiki\n[Topic](topic.md) [Map](sources.md) [Help](maintenance.md) [Log](log.md)",
  );
  write(
    "docs/wiki/topic.md",
    "# Delivery\n[Plan](../plan.md#first-step-1) [Guide](../../README.md)\n\n~~~\n[Example](unavailable.md)\n~~~",
  );
  write("docs/wiki/maintenance.md", "# Maintenance");
  write("docs/wiki/log.md", "# Log");
  function run(...args) {
    const result = spawnSync(process.execPath, [script, ...args], {
      cwd,
      encoding: "utf8",
    });
    assert.equal(result.error, undefined);
    return result;
  }
  const first = run("refresh", "README.md", "docs/plan.md");
  assert.equal(first.status, 0, first.stderr);
  return { cwd, run, write, read };
}

test("wiki site follows checklist sections, citations and document changes", (t) => {
  const { cwd, run, write, read } = fixture(t);
  const module = new URL("../docs/.vitepress/content.js", import.meta.url);
  const generate = () => {
    const result = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        "import {generate} from " +
          JSON.stringify(module.href) +
          "; generate();",
      ],
      { cwd, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
  };
  const site = "docs/.vitepress/site/";
  mkdirSync(join(cwd, "node_modules/mermaid/dist"), { recursive: true });
  write("node_modules/mermaid/dist/mermaid.min.js", "// test asset");
  write("Dockerfile", "FROM scratch");
  write(".env", "private");
  write(
    "docs/plan.md",
    read("docs/plan.md") +
      "\n\n- [ ] **Check** the [guide](../README.md)\n- [X] Done\n\n~~~\n- [ ] Example\n~~~\n\n[Image](../Dockerfile)\n\n<!-- @include: ../.env -->",
  );
  generate();
  const tasks = read(site + "tasks.md");
  assert.match(tasks, /"done":false,"text":"Check the guide"/);
  assert.match(tasks, /"done":true,"text":"Done"/);
  assert.match(tasks, /plan.html#first-step-1/);
  assert.doesNotMatch(tasks, /Example/);
  assert.match(read(site + "docs/plan.md"), /\/docs\/wiki\/topic.html/);
  assert.doesNotMatch(read(site + "docs/plan.md"), /<!-- @include:|private/);
  assert.equal(read(site + "public/reference/Dockerfile.txt"), "FROM scratch");
  assert.equal(run("refresh", "docs/plan.md").status, 0);
  assert.equal(run("check").status, 0);
  write("docs/plan.md", "# Plan");
  generate();
  assert.doesNotMatch(read(site + "tasks.md"), /Check the guide/);
  assert.throws(() => read(site + "public/reference/Dockerfile.txt"), {
    code: "ENOENT",
  });
});

test("wiki refresh keeps unrelated source changes outstanding", (t) => {
  const { run, write, read } = fixture(t);
  write("README.md", read("README.md").replaceAll("\n", "\r\n"));
  assert.equal(run("check").status, 0);
  write("README.md", "# New guide");
  write("docs/plan.md", read("docs/plan.md") + "\nNew material");
  const partial = run("refresh", "README.md");
  assert.equal(partial.status, 1);
  assert.match(
    partial.stderr,
    /Changed: docs\/plan.md → review docs\/wiki\/topic.md/,
  );
  assert.doesNotMatch(partial.stderr, /Changed: README/);
  assert.equal(run("refresh", "docs/plan.md").status, 0);
  assert.equal(run("check").status, 0);
  const result = run("search", "verify");
  assert.match(result.stdout, /docs\/plan.md:3/);
});

test("wiki check reports broken headings, missing citations and unindexed topics", (t) => {
  const { run, write, read } = fixture(t);
  const baseline = read("docs/wiki/reviewed.json");
  write(
    "docs/wiki/topic.md",
    "[Missing section](../plan.md#missing) [Missing file](oops.md)",
  );
  write("docs/wiki/forgotten.md", "# Forgotten\nNo sources yet.");
  write("docs/new.md", "# New source");
  const result = run("refresh", "docs/new.md");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /broken heading link/);
  assert.match(result.stderr, /broken link to oops.md/);
  assert.match(result.stderr, /forgotten.md needs a citation/);
  assert.match(
    result.stderr,
    /Missing from wiki index: docs\/wiki\/forgotten.md/,
  );
  assert.match(result.stderr, /No topic cites docs\/new.md/);
  assert.equal(read("docs/wiki/reviewed.json"), baseline);
});

test(
  "wiki watcher reports edits without approving them",
  { timeout: 15000 },
  async (t) => {
    const { cwd, read, write } = fixture(t);
    const reviewed = read("docs/wiki/reviewed.json");
    const child = spawn(process.execPath, [script, "watch"], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });
    try {
      const [initial] = await once(child.stdout, "data", { signal: t.signal });
      assert.match(initial.toString(), /Wiki OK/);
      const change = once(child.stderr, "data", { signal: t.signal });
      write("docs/plan.md", read("docs/plan.md") + "\nChanged");
      assert.match((await change)[0].toString(), /Changed: docs\/plan.md/);
      assert.equal(read("docs/wiki/reviewed.json"), reviewed);
    } finally {
      child.kill();
    }
  },
);
