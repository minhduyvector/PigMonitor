import assert from "node:assert/strict";
import test from "node:test";
import type { View } from "../../shared/piggery/view.ts";
import { draftWith, matching, pinFor, reloadable, runnersOf, sizeWord, withDraft } from "./draft.ts";

const SAVED = { "slp/reviewer": { harness: "pi", model: "a/gpt", thinking: "medium" } };

test("a draft keeps only what differs from the file", () => {
  const one = draftWith(SAVED, {}, { "slp/reviewer": { harness: "pi", model: "a/gpt", thinking: "high" }, "slp/lead": { harness: "pi", model: "a/opus" } });
  assert.deepEqual(Object.keys(one), ["slp/reviewer", "slp/lead"]);
  const back = draftWith(SAVED, one, { ...SAVED, "slp/lead": {} });
  assert.deepEqual(back, {});
  assert.deepEqual(withDraft(SAVED, { "slp/reviewer": {}, "slp/peer": { thinking: "low" } }), { "slp/peer": { thinking: "low" } });
});

test("a pin has its harness with the model, and a level the model takes", () => {
  assert.deepEqual(pinFor("pi", { id: "a/b", levels: ["low", "high"] }, "xhigh"), { harness: "pi", model: "a/b", thinking: "high" });
  assert.deepEqual(pinFor("claude", { id: "old", levels: [] }, "high"), { harness: "claude", model: "old" });
});

test("only live workers of the drafted roles are reloaded, and not across harnesses", () => {
  const row = (id: string, role: string, more = {}) => ({ kind: "member", id, name: id, role, depth: 1, state: "idle", state_text: "idle", status: "idle", unacked: 0, harness: "pi", actions: { kill: true }, ...more });
  const rows = [row("boss", "supervisor", { actions: {} }), row("a", "lead"), row("b", "lead", { status: "gone" }), row("c", "peer"), row("d", "lead", { harness: "claude" })];
  const block = (template: string) => ({ head: { id: template, detail: "", name: template, template, line: true, open: true }, rows });
  const view = { all: { dirs: [{ path: "/w", label: "w", blocks: [block("slp"), block("other")] }] } } as unknown as View;
  const found = runnersOf(view, ["slp/lead", "slp/supervisor"]);
  assert.deepEqual(found.map((r) => r.id), ["a", "d"]);
  assert.deepEqual(found.map((r) => reloadable(r, { "slp/lead": { harness: "pi", model: "x" } })), [true, false]);
  assert.deepEqual(found.map((r) => reloadable(r, {})), [true, true]);
});

test("models are found by any of their words", () => {
  const models = [{ id: "cliproxyapi/claude-opus-5-6", levels: [] }, { id: "fireworks/glm-5p3", name: "GLM 5.3", levels: [] }];
  assert.deepEqual(matching(models, "opus cli").length, 1);
  assert.deepEqual(matching(models, "glm 5.3").map((m) => m.id), ["fireworks/glm-5p3"]);
  assert.equal(matching(models, "").length, 2);
  assert.deepEqual([1_048_573, 400_000, 200_000].map(sizeWord), ["1M", "400k", "200k"]);
});
