import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkPage, checkSite, linkProblem } from "./check-site.mjs";

const SCRIPT = fileURLToPath(new URL("./check-site.mjs", import.meta.url));
const page = (body, title = "Bakery") =>
  `<!doctype html><html lang="en"><head><title>${title}</title><meta name="description" content="Fresh bread"><meta name="viewport" content="width=device-width"></head><body><h1>Hi</h1>${body}</body></html>`;
const messages = (html, files = []) => checkPage(html, "index.html", new Set(files)).problems.map((p) => p.message);

function withSite(files, run) {
  const dir = mkdtempSync(join(tmpdir(), "launch-"));
  try {
    for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a good page has no problems", () => {
  const html = page('<a href="about.html?x=1#team">About</a><img src="a.jpg" alt=""><a href="tel:5550100">Call</a><a href="https://example.com">Out</a>');
  assert.deepEqual(messages(html, ["about.html", "a.jpg"]), []);
});

test("finds missing basics", () => assert.equal(messages("<html><body></body></html>").length, 5));

test("finds images without alt text, dead links and placeholders", () => {
  const found = messages(page('<img src="a.jpg"><a href="#">Menu</a><p>Lorem ipsum</p>'), ["a.jpg"]).join("\n");
  assert.match(found, /no alt text: a\.jpg/);
  assert.match(found, /1 link goes nowhere/);
  assert.match(found, /placeholder text: "Lorem ipsum"/);
});

test("ignores comments and script contents", () => {
  assert.deepEqual(messages(page('<!-- TODO <img src="x.png"> --><script>const s = "<img>TODO";</script>')), []);
});

test("handles > inside an attribute", () => {
  assert.deepEqual(messages(page('<img alt="a > b" src="a.jpg">'), ["a.jpg"]), []);
});

test("checks local links", () => {
  const files = new Set(["index.html", "about.html", "shop/index.html", "img/Logo.png", "my file.pdf"]);
  for (const ok of ["about", "/about.html", "shop/", "shop", "my%20file.pdf", "/", "#top", "mailto:a@example.com", "//cdn.example.com/x.js"]) {
    assert.equal(linkProblem(ok, "index.html", files), null, ok);
  }
  assert.equal(linkProblem("../about.html", "shop/index.html", files), null);
  assert.match(linkProblem("missing.html", "index.html", files), /does not exist/);
  assert.match(linkProblem("img/logo.png", "index.html", files), /capital letters/);
  assert.match(linkProblem("../secret.html", "index.html", files), /outside/);
  assert.match(linkProblem("%zz", "index.html", files), /badly formed/);
});

test("finds repeated titles", () => {
  withSite({ "a.html": page(""), "b.html": page("") }, (dir) => {
    assert.deepEqual(checkSite(dir).problems, [{ page: "a.html, b.html", message: 'Same page title: "Bakery"' }]);
  });
});

test("exit codes", () => {
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args]).status;
  withSite({ "index.html": page("") }, (dir) => assert.equal(run(dir), 0));
  withSite({ "index.html": "<p>Hi" }, (dir) => assert.equal(run(dir), 1));
  withSite({ "notes.txt": "x" }, (dir) => assert.equal(run(dir), 2));
  assert.equal(run("--wrong"), 2);
});
