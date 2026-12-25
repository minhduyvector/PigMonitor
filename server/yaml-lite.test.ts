import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import test from "node:test";
import { parse } from "yaml";
import { commentAt, entryOf, parseYaml, plainOf } from "./yaml-lite.ts";

function read(text: string): unknown {
  const r = parseYaml(text);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return plainOf(r.root);
}

const SAMPLES = [
  "harness: pi\ngate: open\ngc:\n  closed_after: 14d\n  archive_keep: 30d\n",
  "# a comment\nspawn:\n  allowed_roots: [\"/\", '/it''s']  # after\nroles:\n  slp/reviewer: {harness: pi, model: a/b.c-1, thinking: medium}\n",
  "prompts:\n  - file: rules/a.md\n    roles: [\"lead-peer/*\", \"slp/*\"]\n  - file: b.md\n    roles:\n      - x\n      - y\nroles: {}\n",
  "a:\n- 1\n- b: 2\n  c: {d: [1, 2, {e: f}]}\nz: ~\n",
  "routing:\n  - {from: lead, to: peer, allow: true, cc: []}\n  - {from: peer, to: lead, allow: false, cc: [mayor]}\nlimits:\n  depth: 2   # how deep\n  max: none\n",
  "summary: \"Read-only: a chair asks \\\"two\\\" lenses, takes # overlap\"\nother: it's fine\n\"slp/lead\": {model: 'x: y'}\n",
  "roles:\nempty:\n  deep:\nlast: 1.5\n",
];

test("it reads what the yaml library reads", () => {
  for (const text of SAMPLES) assert.deepEqual(read(text), parse(text), text);
});

test("it reads this machine's piggery files as the yaml library does", { skip: !existsSync(path.join(homedir(), ".piggery", "templates")) }, () => {
  const home = path.join(homedir(), ".piggery");
  const files = [path.join(home, "config.yaml"), ...readdirSync(path.join(home, "templates")).map((name) => path.join(home, "templates", name, "manifest.yaml"))].filter((file) => existsSync(file));
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    assert.deepEqual(read(text), parse(text), file);
  }
});

test("what it does not know is refused, with its line", () => {
  for (const text of ["a: &x 1\nb: *x\n", "a: |\n  text\n", "a: >\n  text\n", "a: !!str 1\n", "---\na: 1\n", "a: 1\na: 2\n", "a: {b: 1,\n  c: 2}\n", "a: one\n  two\n", "a:\n\tb: 1\n", "a: \"one\n  two\"\n", "a: 1\n   b: 2\n", "just text\nmore: 1\n", "a: b: c\n"]) {
    const r = parseYaml(text);
    assert.equal(r.ok, false, text);
    assert.match(r.ok ? "" : r.error, /^line \d+: /);
  }
});

test("an entry's lines end before the blank lines and comments after it", () => {
  const r = parseYaml("roles:\n  a: {model: x}\n  b:\n    model: y\n    thinking: low\n\n# next\ngate: open\n");
  assert.ok(r.ok);
  const roles = entryOf(r.root, "roles");
  assert.deepEqual([roles?.line, roles?.end], [0, 5]);
  assert.deepEqual([entryOf(roles?.value, "b")?.line, entryOf(roles?.value, "b")?.end], [2, 5]);
});

test("a # starts a comment only after a space and outside quotes", () => {
  assert.equal(commentAt("a: b # c"), 5);
  assert.equal(commentAt("a: b#c"), -1);
  assert.equal(commentAt('a: "b # c"'), -1);
  assert.equal(commentAt("a: it's # c"), 8);
});
