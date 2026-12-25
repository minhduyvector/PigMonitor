import assert from "node:assert/strict";
import test from "node:test";
import { runsOf } from "./runs.ts";

test("members of open and closed teams and solos each keep what they run on", () => {
  const doc = {
    teams: [{ members: [{ id: "a", model: "cliproxyapi/claude-opus-5-6", thinking: "high", headless: true }] }],
    closed: [{ members: [{ id: "b", model: "", thinking: "", headless: false }] }],
    solos: [{ id: "c", harness: "claude" }],
  };
  assert.deepEqual(runsOf(doc), { a: { model: "cliproxyapi/claude-opus-5-6", thinking: "high", headless: true }, b: { headless: false }, c: {} });
});

test("an entry it cannot read is left out, the rest stay", () => {
  assert.deepEqual(runsOf({ teams: [{ members: [{ name: "no id" }, { id: "a", thinking: "low" }] }, { members: null }], solos: null }), { a: { thinking: "low" } });
  assert.deepEqual(runsOf("not a document"), {});
  assert.deepEqual(runsOf(null), {});
});
