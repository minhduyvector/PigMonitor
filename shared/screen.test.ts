import assert from "node:assert/strict";
import test from "node:test";
import { askOfParams, nextOf } from "./screen.ts";

test("only what the screen knows is read from its params", () => {
  assert.deepEqual(askOfParams(undefined), {});
  assert.deepEqual(askOfParams({ tab: "board", at: "1" }), {});
  assert.deepEqual(askOfParams({ tab: "graph", agent: "a", next: "1" }), { tab: "graph", agent: "a", next: true });
});

test("the next waiting agent goes round, and starts over when the open one no longer waits", () => {
  assert.equal(nextOf([], null), null);
  assert.equal(nextOf(["a", "b"], null), "a");
  assert.equal(nextOf(["a", "b"], "a"), "b");
  assert.equal(nextOf(["a", "b"], "b"), "a");
  assert.equal(nextOf(["a", "b"], "gone"), "a");
});
