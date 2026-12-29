import { defineConfig } from "vitepress";
import { slug } from "github-slugger";
import { generate, configureMarkdown, watchSources } from "./content.js";

generate();

function group(text, prefix, items, collapsed) {
  return {
    text,
    collapsed,
    items: items.map(([text, page]) => ({ text, link: prefix + page })),
  };
}

export default defineConfig({
  title: "Spinning Cogs",
  description: "A field guide to the Spinning Cogs software factory.",
  srcDir: ".vitepress/site",
  vite: {
    server: {
      strictPort: true,
      fs: { allow: ["docs/.vitepress", "node_modules"] },
    },
    plugins: [{ name: "cogs-wiki", configureServer: watchSources }],
  },
  markdown: {
    attrs: { disable: true },
    anchor: { slugify: slug },
    headers: { slugify: slug },
    config: configureMarkdown,
  },
  themeConfig: {
    search: {
      provider: "local",
      options: {
        translations: {
          button: { buttonText: "Search wiki", buttonAriaLabel: "Search wiki" },
        },
      },
    },
    outline: { label: "On this page", level: [2, 3] },
    nav: [
      { text: "Overview", link: "/" },
      { text: "TODOs", link: "/tasks" },
      { text: "Source map", link: "/docs/wiki/sources" },
    ],
    sidebar: [
      group("Knowledge base", "/", [
        ["Overview", ""],
        ["Questions & answers", "docs/wiki/"],
        ["TODO dashboard", "tasks"],
      ]),
      group(
        "Factory guides",
        "/docs/wiki/",
        [
          ["Factories & revisions", "factories"],
          ["Operations & recovery", "operations"],
          ["Connectors & bindings", "connectors"],
          ["Intake & diagnostics", "intake"],
          ["Triage & inference", "triage"],
          ["Permission management", "permissions"],
        ],
        false,
      ),
      group(
        "Planning & assurance",
        "/docs/wiki/",
        [
          ["Execution roadmap", "roadmap"],
          ["Verification & open questions", "evidence"],
          ["Assurance & evaluation", "assurance"],
        ],
        false,
      ),
      group(
        "Original documents",
        "/",
        [
          ["Operator guide", "README"],
          ["Integration guide", "docs/providers"],
          ["Connector decision", "docs/connector-strategy"],
          ["Linear intake", "docs/intake-plan"],
          ["AI inference", "docs/ai-inference-plan"],
          ["Infrastructure", "docs/infrastructure-plan"],
          ["Planning & delivery", "docs/delivery-plan"],
        ],
        true,
      ),
      group(
        "Enterprise blueprint",
        "/docs/spinning-cogs-blueprint/",
        [
          ["Enterprise factory", "README"],
          ["Builder", "builder"],
          ["Assurance", "assurance"],
          ["Learning plan", "pilot"],
          ["Mind map", "mind-map"],
        ],
        true,
      ),
      group("Wiki tools", "/docs/wiki/", [
        ["Source map", "sources"],
        ["Maintenance", "maintenance"],
        ["Change log", "log"],
      ]),
    ],
  },
});
