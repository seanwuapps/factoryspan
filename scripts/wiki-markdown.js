import { readFileSync, readdirSync } from "node:fs";
import { posix as path } from "node:path";
import MarkdownIt from "markdown-it";
import GithubSlugger from "github-slugger";

export const read = (file) =>
  readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
const md = new MarkdownIt();

export function* documents(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* documents(file);
    else if (entry.isFile() && /\.(md|svg|html)$/i.test(file)) yield file;
  }
}

// Use Markdown tokens so examples inside code fences never become citations.
export function parse(file) {
  const content = read(file);
  const slugger = new GithubSlugger();
  const headings = new Set(),
    links = [],
    tasks = [],
    sections = [];
  let section, anchor;
  const tokens = md.parse(content, {});
  for (const [i, token] of tokens.entries()) {
    if (token.type !== "inline") continue;
    const text = token.children.map((t) => t.content).join("");
    if (tokens[i - 1]?.type === "heading_open") {
      anchor = slugger.slug(text);
      headings.add(anchor);
      section = { id: file + ":" + (token.map[0] + 1), title: text, text: "" };
      sections.push(section);
    } else if (section) section.text += text + " ";
    if (
      tokens[i - 2]?.type === "list_item_open" &&
      /^\[[ xX]\] /.test(token.content)
    ) {
      tasks.push({
        done: token.content[1] !== " ",
        text: text.slice(4),
        anchor,
      });
    }
    for (const child of token.children) {
      const href = child.attrGet("href") ?? child.attrGet("src");
      if (href && !/^(?:[a-z][\w+.-]*:|\/\/)/i.test(href)) links.push(href);
    }
  }
  return { headings, links, sections, tasks, content };
}
