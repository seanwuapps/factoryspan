import { createHash } from "node:crypto";
import { existsSync, watch, watchFile, writeFileSync } from "node:fs";
import { posix as path } from "node:path";
import { documents, parse, read } from "./wiki-markdown.js";
import MiniSearch from "minisearch";

const wiki = "docs/wiki/";
const catalog = wiki + "sources.md";
const manifest = wiki + "reviewed.json";
const index = wiki + "index.md";
const skill = ".agents/skills/cogs-wiki/SKILL.md";

function search(query) {
  if (!query.trim())
    throw Error(
      "Supply search terms, e.g. pnpm run wiki:search webhook retry",
    );
  const engine = new MiniSearch({
    fields: ["title", "text"],
    storeFields: ["title", "text"],
  });
  for (const file of ["README.md", ...documents("docs")]) {
    if (file.endsWith(".md") && file !== catalog)
      engine.addAll(parse(file).sections);
  }
  const results = engine.search(query, {
    prefix: true,
    boost: { title: 3 },
    boostDocument: (id) => (id.startsWith(wiki) ? 1.6 : 1),
  });
  for (const hit of results.slice(0, 8)) {
    const line = hit.text.replace(/\s+/g, " ").trim();
    const start = Math.max(0, line.toLowerCase().indexOf(hit.terms[0]) - 60);
    console.log(hit.id + "  " + hit.title);
    if (line)
      console.log(
        "  " +
          (start ? "…" : "") +
          line.slice(start, start + 190) +
          (line.length > start + 190 ? "…" : ""),
      );
  }
  if (!results.length) console.log("No matching sections.");
}

function inspect(refresh, paths) {
  const docs = ["README.md", ...documents("docs")].sort();
  const sources = docs.filter((f) => !f.startsWith(wiki));
  const pages = docs.filter(
    (f) => f.startsWith(wiki) && f.endsWith(".md") && f !== catalog,
  );
  const topics = pages.filter(
    (f) => ![index, wiki + "log.md", wiki + "maintenance.md"].includes(f),
  );
  const backlinks = new Map(sources.map((f) => [f, new Set()]));
  const cache = new Map(),
    errors = [];
  function page(file) {
    if (!cache.has(file)) cache.set(file, parse(file));
    return cache.get(file);
  }
  const indexed = new Set();
  for (const file of [...pages, skill, "README.md"]) {
    let cites = false;
    for (const href of page(file).links) {
      let target, anchor;
      try {
        const [name, fragment] = href.split("#");
        target = name
          ? path.join(path.dirname(file), decodeURIComponent(name))
          : file;
        anchor = decodeURIComponent(fragment ?? "");
      } catch {
        errors.push(file + " has an invalid URL " + href);
        continue;
      }
      if (file === "README.md" && !target.startsWith(wiki)) continue;
      const generated = target === catalog || target === manifest;
      if (target.startsWith("../") || (!generated && !existsSync(target))) {
        errors.push(file + " has a broken link to " + href);
        continue;
      }
      if (
        anchor &&
        target.endsWith(".md") &&
        !page(target).headings.has(anchor)
      )
        errors.push(file + " has a broken heading link to " + href);
      if (file === index) indexed.add(target);
      if (topics.includes(file) && backlinks.has(target)) {
        backlinks.get(target).add(file);
        cites = true;
      }
    }
    if (topics.includes(file) && !cites)
      errors.push(file + " needs a citation to a project source");
  }
  for (const file of [...pages, catalog]) {
    if (file !== index && !indexed.has(file))
      errors.push("Missing from wiki index: " + file);
  }
  for (const [source, refs] of backlinks) {
    if (!refs.size) errors.push("No topic cites " + source);
  }
  const reviewed = existsSync(manifest) ? JSON.parse(read(manifest)) : {};
  const hashes = new Map(
    sources.map((f) => [f, createHash("sha256").update(read(f)).digest("hex")]),
  );
  const selected = new Set(
    paths.map((f) => path.normalize(f.replaceAll("\\", "/"))),
  );
  for (const f of selected) {
    if (!hashes.has(f) && !Object.hasOwn(reviewed, f))
      errors.push("Unknown source: " + f);
  }

  const link = (file) =>
    "[" +
    path.basename(file).replace(/\.md$/, "") +
    "](" +
    encodeURI(path.relative(wiki, file)) +
    ")";
  const map = [
    "# Source map",
    "",
    "[Wiki index](index.md) · [How to refresh](maintenance.md)",
    "",
    "Generated from topic citations. When a source changes, review the pages in its row.",
    "",
    "| Source | Wiki pages |",
    "| --- | --- |",
    ...sources.map(
      (f) =>
        "| [" +
        f +
        "](" +
        encodeURI(path.relative(wiki, f)) +
        ") | " +
        [...backlinks.get(f)].map(link).join(", ") +
        " |",
    ),
    "",
  ].join("\n");
  // A refresh only acknowledges the named sources. Never clear unrelated drift.
  if (refresh && !errors.length) {
    for (const f of selected) {
      if (hashes.has(f)) reviewed[f] = hashes.get(f);
      else delete reviewed[f];
    }
    writeFileSync(
      manifest,
      JSON.stringify(reviewed, Object.keys(reviewed).sort(), 2) + "\n",
    );
    writeFileSync(catalog, map);
  }
  for (const [file, hash] of hashes) {
    if (reviewed[file] !== hash)
      errors.push(
        (reviewed[file] ? "Changed: " : "New: ") +
          file +
          " → review " +
          [...backlinks.get(file)].join(", "),
      );
  }
  for (const file of Object.keys(reviewed)) {
    if (!hashes.has(file))
      errors.push("Removed: " + file + " → review its former citations");
  }
  if (!existsSync(catalog) || read(catalog) !== map)
    errors.push("Source map needs pnpm run wiki:refresh");
  if (errors.length) console.error(errors.join("\n"));
  else
    console.log(
      "Wiki OK · " + topics.length + " topics · " + sources.length + " sources",
    );
  return !errors.length;
}

const [command, ...args] = process.argv.slice(2);
if (command === "search") search(args.join(" "));
else if (command === "watch") {
  let timer;
  const check = () => {
    try {
      inspect(false, []);
    } catch (error) {
      console.error(error.message);
    }
  };
  const changed = () => {
    clearTimeout(timer);
    timer = setTimeout(check, 250);
  };
  watch("docs", { recursive: true }, (_, file) => {
    if (!file || !file.replaceAll("\\", "/").startsWith(".vitepress/"))
      changed();
  });
  watchFile("README.md", { interval: 1000 }, changed);
  check();
} else if (command === "check" || command === "refresh") {
  if (!inspect(command === "refresh", args)) process.exitCode = 1;
} else throw Error("Use check, refresh, watch or search.");
