import assert from "node:assert/strict";
import test from "node:test";
import { parse } from "yaml";
import type { PinChanges } from "../shared/piggery/templates.ts";
import { lineDiff, readPins, writePins } from "./role-pins.ts";

const CONFIG = `# piggery daemon settings
harness: pi
prompts:
  - file: rules/general-policy.md
    roles: ["lead-peer/*", "slp/*"]
# harness, model and thinking level of a role's workers
roles:
  slp/reviewer: {harness: pi, model: cliproxyapi/gpt-6.3-astra, thinking: medium}  # another family
`;

function write(text: string, changes: PinChanges): string {
  const r = writePins(text, changes);
  assert.ok(r.ok, r.ok ? "" : r.error);
  return r.text;
}

test("a new role goes under its template's entries and every other line stays", () => {
  const after = write(CONFIG, { "slp/lead": { harness: "pi", model: "cliproxyapi/claude-opus-5-6", thinking: "high" } });
  assert.equal(after, `${CONFIG}  slp/lead: {harness: pi, model: cliproxyapi/claude-opus-5-6, thinking: high}\n`);
  assert.deepEqual(parse(after).roles["slp/lead"], { harness: "pi", model: "cliproxyapi/claude-opus-5-6", thinking: "high" });
});

test("a changed role keeps its comment, and one with nothing set is removed", () => {
  assert.match(write(CONFIG, { "slp/reviewer": { harness: "claude", model: "opus" } }), /\n {2}slp\/reviewer: \{harness: claude, model: opus\} {2}# another family\n$/);
  const none = write(CONFIG, { "slp/reviewer": {} });
  assert.match(none, /\nroles: \{\}\n$/);
  assert.equal(write(none, { "slp/reviewer": { harness: "pi", model: "a/b" } }), CONFIG.replace(/ {2}slp\/reviewer.*/, "  slp/reviewer: {harness: pi, model: a/b}"));
});

test("a file without roles gets the key at its end", () => {
  assert.equal(write("harness: pi\n\n\n", { "slp/peer": { thinking: "low" } }), "harness: pi\nroles:\n  slp/peer: {thinking: low}\n");
  assert.equal(write("", { "slp/peer": { thinking: "low" } }), "roles:\n  slp/peer: {thinking: low}\n");
  assert.equal(write("roles:\ngate: open\n", { "slp/peer": { thinking: "low" } }), "roles:\n  slp/peer: {thinking: low}\ngate: open\n");
});

test("an entry written over several lines keeps that form and its comments", () => {
  const text = "roles:\n    \"slp/lead\":\n        # the plan\n        model: a/b\n        harness: pi\n    x: {model: c}\ngate: open\n";
  assert.equal(write(text, { "slp/lead": { harness: "pi", model: "d/e:cloud", thinking: "off" } }), "roles:\n    \"slp/lead\":\n        # the plan\n        harness: pi\n        model: \"d/e:cloud\"\n        thinking: \"off\"\n    x: {model: c}\ngate: open\n");
});

test("values YAML would read as something else are quoted", () => {
  const after = write("harness: pi\n", { "slp/lead": { harness: "pi", model: "5", thinking: "off" } });
  assert.deepEqual(parse(after, { version: "1.1" }).roles["slp/lead"], { harness: "pi", model: "5", thinking: "off" });
});

test("line ends stay as they are", () => {
  const after = write(CONFIG.replaceAll("\n", "\r\n"), { "slp/lead": { thinking: "low" } });
  assert.equal(after.replaceAll("\r\n", "").includes("\n"), false);
  assert.deepEqual(parse(after).roles["slp/lead"], { thinking: "low" });
});

test("a file it cannot place an entry in is refused", () => {
  for (const text of ["roles: {a: {model: b}}\n", "roles: [a]\n", "roles: &x\n  a: {model: b}\n", "a: |\n  b\n"]) assert.equal(writePins(text, { "slp/lead": { thinking: "low" } }).ok, false, text);
});

test("inherit and empty read as not set", () => {
  assert.deepEqual(readPins("roles:\n  a: {model: inherit, thinking: '', harness: pi}\n"), { ok: true, pins: { a: { harness: "pi" } } });
});

test("a diff shows the change with a little around it", () => {
  const after = write(CONFIG, { "slp/lead": { thinking: "low" } });
  assert.deepEqual(lineDiff(CONFIG, after, 1).map((l) => `${l.kind} ${l.text.trim().slice(0, 13)}`), ["same slp/reviewer:", "add slp/lead: {th"]);
  assert.deepEqual(lineDiff("a\nb\nc\nd\ne\nf\ng", "a\nB\nc\nd\ne\nf\nG", 1).map((l) => `${l.kind} ${l.text}`), ["same a", "remove b", "add B", "same c", "skip ", "same f", "remove g", "add G"]);
  assert.deepEqual(lineDiff("a\nb", "a\nb"), []);
});
