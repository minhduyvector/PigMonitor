import assert from "node:assert/strict";
import test from "node:test";
import { askOf } from "./asks.ts";

test("a command is told by its first line, from the detail or the tool's input", () => {
  assert.deepEqual(askOf({ name: "Bash", kind: "tool", detail: { type: "shell", command: "git push origin release\ngit tag" } }), { verb: "wants to run", what: "git push origin release" });
  assert.deepEqual(askOf({ name: "Bash", kind: "tool", input: { command: " npm test " } }), { verb: "wants to run", what: "npm test" });
});

test("a file, a page, a question, a plan and an unknown tool each have their words", () => {
  assert.deepEqual(askOf({ name: "Edit", kind: "tool", detail: { type: "edit", filePath: "a.ts" } }), { verb: "wants to change", what: "a.ts" });
  assert.deepEqual(askOf({ name: "WebFetch", kind: "tool", input: { url: "https://a.b" } }), { verb: "wants to open", what: "https://a.b" });
  assert.deepEqual(askOf({ name: "AskUserQuestion", kind: "question" }), { verb: "asks you a question" });
  assert.deepEqual(askOf({ name: "ExitPlanMode", kind: "plan" }), { verb: "has a plan for you to read" });
  assert.deepEqual(askOf({ name: "deploy", kind: "tool", title: "Deploy to staging", input: null }), { verb: "wants to use", what: "Deploy to staging" });
  assert.equal(askOf(undefined), null);
});
