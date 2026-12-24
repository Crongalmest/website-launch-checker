#!/usr/bin/env node
// Checks a folder of HTML files for common mistakes before a website goes live.
// Reads files only. No dependencies and no network access.
//
// Usage: node check-site.mjs [folder]
// Exit codes: 0 = no problems, 1 = problems found, 2 = could not run

import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_DIRS = new Set([".git", "node_modules"]);
const PLACEHOLDERS = [/lorem ipsum/i, /\byour (?:business|company) name\b/i, /\b(?:TODO|FIXME|TBD)\b/, /\[ADD[^\]]*\]/i, /\bcoming soon\b/i];

export function listFiles(root, dir = root) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : listFiles(root, path);
    return entry.isFile() ? [relative(root, path).split(sep).join("/")] : [];
  });
}

function tags(html, name) {
  const re = new RegExp(`<${name}\\b((?:"[^"]*"|'[^']*'|[^'">])*)>`, "gi");
  return [...html.matchAll(re)].map((m) => {
    const attrs = {};
    for (const a of m[1].matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      attrs[a[1].toLowerCase()] = (a[2] ?? a[3] ?? a[4] ?? "").replace(/&amp;/g, "&").trim();
    }
    return attrs;
  });
}

// Returns null when the link is fine or is not a local file.
export function linkProblem(link, page, files) {
  if (!link || link.startsWith("#") || link.startsWith("?") || link.startsWith("//") || /^[a-z][a-z0-9+.-]*:/i.test(link)) return null;
  let path = link.split(/[?#]/)[0];
  try {
    path = decodeURIComponent(path);
  } catch {
    return "has a badly formed address";
  }
  const target = posix.normalize(path.startsWith("/") ? `.${path}` : posix.join(posix.dirname(page), path)).replace(/\/$/, "");
  if (target === ".." || target.startsWith("../")) return "points outside the website folder";
  const options = target === "." ? ["index.html"] : [target, `${target}/index.html`, `${target}.html`];
  if (options.some((o) => files.has(o))) return null;
  const lower = new Set([...files].map((f) => f.toLowerCase()));
  return options.some((o) => lower.has(o.toLowerCase()))
    ? "uses different capital letters from the file name, which breaks on many web hosts"
    : "goes to a file that does not exist";
}

export function checkPage(source, page, files) {
  const problems = [];
  const add = (message) => problems.push({ page, message });
  const html = source.replace(/<!--[\s\S]*?-->/g, "");
  const markup = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  const title = markup.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1].trim() ?? "";
  const metas = tags(markup, "meta");
  const meta = (name) => metas.find((m) => m.name?.toLowerCase() === name)?.content;

  if (!title) add("No page title");
  if (!meta("description")) add("No description for search results");
  if (!meta("viewport")) add("No viewport tag, so the page may look tiny on phones");
  if (!tags(markup, "html")[0]?.lang) add("No language set on the html tag");
  const headings = tags(markup, "h1").length;
  if (headings !== 1) add(headings ? `${headings} main headings (h1); one is usually clearer` : "No main heading (h1)");

  for (const img of tags(markup, "img")) {
    if (!("alt" in img)) add(`Image has no alt text: ${img.src || "(no address)"}`);
  }
  const empty = tags(markup, "a").filter((a) => a.href === "#" || a.href === "").length;
  if (empty) add(`${empty} link${empty > 1 ? "s go" : " goes"} nowhere`);

  if (tags(markup, "base").length) {
    add("Uses a base tag, so its links were not checked");
  } else {
    const links = [
      ...["a", "link"].flatMap((t) => tags(html, t).map((x) => x.href)),
      ...["img", "script", "source", "video", "audio", "iframe"].flatMap((t) => tags(html, t).map((x) => x.src)),
    ];
    for (const link of new Set(links)) {
      const problem = linkProblem(link, page, files);
      if (problem) add(`"${link}" ${problem}`);
    }
  }

  const text = markup.replace(/<[^>]+>/g, " ");
  for (const re of PLACEHOLDERS) {
    const found = text.match(re);
    if (found) add(`Leftover placeholder text: "${found[0]}"`);
  }
  return { title, problems };
}

export function checkSite(root) {
  const files = new Set(listFiles(root));
  const pages = [...files].filter((f) => /\.html?$/i.test(f)).sort();
  const problems = [];
  const titles = new Map();
  for (const page of pages) {
    const result = checkPage(readFileSync(join(root, page), "utf8"), page, files);
    problems.push(...result.problems);
    if (result.title) titles.set(result.title, [...(titles.get(result.title) ?? []), page]);
  }
  for (const [title, used] of titles) {
    if (used.length > 1) problems.push({ page: used.join(", "), message: `Same page title: "${title}"` });
  }
  return { pages, problems };
}

function main(args) {
  if (args.length > 1 || args[0]?.startsWith("-")) {
    console.error("Usage: node check-site.mjs [folder]");
    return 2;
  }
  try {
    const { pages, problems } = checkSite(resolve(args[0] ?? "."));
    if (!pages.length) {
      console.error("No HTML files found in that folder.");
      return 2;
    }
    console.log(`Checked ${pages.length} page${pages.length > 1 ? "s" : ""}. Found ${problems.length} thing${problems.length === 1 ? "" : "s"} to look at.`);
    let last;
    for (const p of problems) {
      if (p.page !== last) console.log(`\n${p.page}`);
      console.log(`  - ${p.message}`);
      last = p.page;
    }
    return problems.length ? 1 : 0;
  } catch (error) {
    console.error(`Could not check that folder: ${error.message}`);
    return 2;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = main(process.argv.slice(2));
}
