import {
  existsSync,
  mkdirSync,
  realpathSync,
  readdirSync,
  statSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { posix as path, relative } from "node:path";
import { documents, parse, read } from "../../scripts/wiki-markdown.js";

const site = "docs/.vitepress/site";
const statuses = {
  "docs/connector-strategy.md": "Accepted direction",
  "docs/wiki/permissions.md": "Open question",
  "docs/intake-plan.md": "Complete",
  "docs/infrastructure-plan.md": "Proposed",
  "docs/delivery-plan.md": "TODO",
  "docs/ai-inference-plan.md": "In progress",
};
const sourceFiles = [
  /^(?:apps\/(?:api|web)|packages\/(?:connectors|contracts|database|factory)|tests|scripts|infra)\/[\w-][\w.-]*\.(?:js|ts|jsx|sh)$/,
  /^packages\/(?:contracts\/openapi|factory\/schemas\/[\w-]+\.schema)\.json$/,
  /^(?:compose(?:\.\w+)?\.yaml|package\.json|pnpm-(?:lock|workspace)\.yaml|Dockerfile|\.dockerignore|\.env\.example)$/,
  /^(?:\.agents\/skills\/cogs-wiki\/SKILL\.md|docs\/wiki\/reviewed\.json)$/,
];
const directories = new Set([
  "packages/connectors",
  "packages/factory/schemas",
  "packages/sdk",
]);

function local(file, href) {
  return path
    .join(path.dirname(file), decodeURI(href.split("#")[0]))
    .replace(/\/$/, "");
}

function route(file) {
  return "/" + file.replace(/(^|\/)index\.md$/, "$1").replace(/\.md$/, ".html");
}

function page(meta, body) {
  return (
    "---\n" +
    Object.entries(meta)
      .map(([key, val]) => key + ": " + JSON.stringify(val))
      .join("\n") +
    "\n---\n\n" +
    body
  );
}

// Keep the site independent of the repository root. Expose only cited implementation
// files, as plain text, and never follow links to files outside the allowlist.
export function snapshot(file) {
  if (
    sourceFiles.some((pattern) => pattern.test(file)) ||
    directories.has(file)
  )
    return "/reference/" + file.replace(/^\./, "_") + ".txt";
}

export function generate() {
  const stale = new Set(
    existsSync(site)
      ? readdirSync(site, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => path.join(entry.parentPath, entry.name))
      : [],
  );
  function put(name, body) {
    const file = path.join(site, name);
    if (!stale.delete(file) || read(file) !== body) {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, body);
    }
  }
  const pages = new Map();
  const tasks = [];
  for (const file of ["README.md", ...documents("docs")]) {
    if (!file.endsWith(".md")) {
      put("public/" + file, read(file));
      continue;
    }
    const data = parse(file);
    const title = data.sections[0]?.title ?? file;
    // VitePress expands file includes before Markdown parsing. Keep them inert.
    const content = data.content.replace(
      /<!--\s*@include:/g,
      "&lt;!-- @include:",
    );
    pages.set(file, { content, links: data.links, title, backlinks: [] });
    for (const task of data.tasks) {
      tasks.push({
        ...task,
        title,
        href: route(file) + (task.anchor ? "#" + task.anchor : ""),
      });
    }
  }
  const copied = new Set();
  for (const [file, { links, title }] of pages) {
    for (const target of new Set(links.map((href) => local(file, href)))) {
      if (pages.has(target) && target !== file) {
        pages.get(target).backlinks.push({ title, href: route(file) });
      }
      const url = snapshot(target);
      if (!url || copied.has(url)) continue;
      if (
        relative(process.cwd(), realpathSync(target)).replaceAll("\\", "/") !==
        target
      )
        throw Error("Unexpected source path " + target);
      const body = statSync(target).isDirectory()
        ? target +
          "/\n\n" +
          readdirSync(target)
            .filter((name) => !name.startsWith(".") && name !== "node_modules")
            .join("\n")
        : read(target);
      put("public" + url, body);
      copied.add(url);
    }
  }
  for (const [file, { content, backlinks }] of pages) {
    put(
      file,
      page(
        {
          backlinks,
          status:
            statuses[file] ??
            (file.startsWith("docs/spinning-cogs-blueprint/")
              ? "Proposal"
              : ""),
        },
        content,
      ),
    );
  }
  const open = tasks.filter((task) => !task.done).length;
  put(
    "index.md",
    page(
      {
        title: "Knowledge base",
        home: true,
        aside: false,
        prev: false,
        next: false,
        open,
      },
      "",
    ),
  );
  put(
    "tasks.md",
    page(
      { title: "TODO dashboard", tasks, aside: false },
      "# TODO dashboard\n",
    ),
  );
  put(
    "public/mermaid.min.js",
    read("node_modules/mermaid/dist/mermaid.min.js"),
  );
  for (const file of stale) unlinkSync(file);
}

export function watchSources(server) {
  let timer;
  server.watcher.add("README.md");
  server.watcher.add("docs");
  server.watcher.on("all", (_, file) => {
    const name = relative(process.cwd(), file).replaceAll("\\", "/");
    if (
      name !== "README.md" &&
      !/^docs\/(?!\.vitepress\/).*\.(md|html|svg|json)$/.test(name)
    )
      return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        generate();
      } catch (error) {
        server.config.logger.error(error.message);
      }
    }, 100);
  });
}

export function configureMarkdown(md) {
  md.set({ html: false });
  md.block.ruler.disable("snippet");
  const renderText = md.renderer.rules.text;
  md.renderer.rules.text = (...args) =>
    renderText(...args).replaceAll("{", "&#123;");
  const renderImage = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, i, options, env, self) => {
    const token = tokens[i],
      src = token.attrGet("src");
    if (src && !/^(?:[a-z][\w+.-]*:|\/)/i.test(src))
      token.attrSet("src", "/" + local(env.relativePath, src));
    return renderImage(tokens, i, options, env, self);
  };
  const renderLink = md.renderer.rules.link_open;
  md.renderer.rules.link_open = (tokens, i, options, env, self) => {
    const token = tokens[i],
      href = token.attrGet("href");
    if (href && !/^(?:[a-z][\w+.-]*:|[/#])/i.test(href)) {
      const file = local(env.relativePath, href);
      const url = snapshot(file);
      if (url || /\.(html|svg)$/.test(file)) {
        token.attrSet("href", url ?? "/" + file);
        token.attrSet("target", "_blank");
        token.attrSet("rel", "noopener");
      }
    }
    return renderLink(tokens, i, options, env, self);
  };
  const fence = md.renderer.rules.fence;
  md.renderer.rules.fence = (tokens, i, ...args) => {
    const token = tokens[i];
    if (token.info.trim() === "mermaid")
      return (
        '<WikiDiagram source="' + md.utils.escapeHtml(token.content) + '"/>'
      );
    token.info = token.info.replace(/-vue(?=:|\s|$)/g, "");
    return fence(tokens, i, ...args);
  };
}
