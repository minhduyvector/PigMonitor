import assert from "node:assert/strict";
import test from "node:test";
import { contextOf, doingOf, modelWord, stateLine, stateWord, tokensOf, workingWords } from "./words.ts";

test("a state is said in words, without piggery's mark", () => {
  assert.equal(stateWord({ status: "working", state_text: "● working" }), "working");
  assert.equal(stateWord({ status: "waiting", state_text: "◐ waiting" }), "needs you");
  assert.equal(stateWord({ status: "gone", state_text: "✗ gone" }), "exited");
  assert.equal(stateWord({ status: "idle", state_text: "⏸ parked" }), "parked");
  assert.equal(stateWord({ status: "idle", state_text: "" }), "idle");
  assert.equal(stateLine({ status: "waiting", state_text: "◐ waiting", since: "4m" }), "needs you 4m");
  assert.equal(stateLine({ status: "idle", state_text: "○ idle" }), "idle");
});

test("a team's line counts who is live, and says when someone needs you", () => {
  const rows = (...statuses: ("working" | "idle" | "waiting" | "gone")[]) => statuses.map((status) => ({ status }));
  assert.equal(workingWords(rows("working", "idle", "gone")), "1 of 2 working");
  assert.equal(workingWords(rows("waiting", "working")), "1 of 2 working, 1 needs you");
  assert.equal(workingWords(rows("idle", "idle")), "all idle");
  assert.equal(workingWords(rows("idle", "gone")), "idle");
  assert.equal(workingWords(rows("gone")), "all exited");
});

test("a model's short name, and a task without its number", () => {
  assert.equal(modelWord("cliproxyapi/claude-opus-5-6"), "claude-opus-5-6");
  assert.equal(modelWord("-"), "");
  assert.equal(modelWord(undefined), "");
  assert.equal(doingOf({ title: "#41 Build it", from: "" }), "Build it");
  assert.equal(doingOf(undefined), "");
});

test("a context is read back into tokens", () => {
  assert.equal(tokensOf("84.2k"), 84_200);
  assert.equal(tokensOf("1.2M"), 1_200_000);
  assert.equal(tokensOf("900"), 900);
  assert.equal(tokensOf("-"), null);
  assert.equal(tokensOf(undefined), null);
});

test("a model's window is told only when its providers agree", () => {
  const models = [{ id: "a/opus", context: 400_000 }, { id: "b/opus", context: 400_000 }, { id: "a/haiku", context: 200_000 }, { id: "b/haiku", context: 400_000 }, { id: "a/bare" }];
  assert.equal(contextOf(models, "opus"), 400_000);
  assert.equal(contextOf(models, "haiku"), null);
  assert.equal(contextOf(models, "b/haiku"), 400_000);
  assert.equal(contextOf(models, "bare"), null);
  assert.equal(contextOf(models, "unknown"), null);
  assert.equal(contextOf(null, "opus"), null);
});
