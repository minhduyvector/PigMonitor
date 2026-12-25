import assert from "node:assert/strict";
import { test } from "node:test";
import { treeSpotsOf } from "./tree-spots.ts";

test("a rail runs on beside deeper rows only while its level has someone further down", () => {
  const spots = treeSpotsOf([0, 1, 2, 2, 1, 2]);
  assert.deepEqual(spots.map((s) => s.through), [[], [], [true], [true], [], [false]]);
  assert.deepEqual(spots.map((s) => s.lastSibling), [true, false, false, true, true, true]);
  assert.deepEqual(spots.map((s) => s.firstChild), [false, true, true, false, false, true]);
});

test("a depth that skips a level is drawn one below the row above it", () => {
  assert.deepEqual(treeSpotsOf([1, 3, 3]).map((s) => s.depth), [0, 1, 2]);
});
