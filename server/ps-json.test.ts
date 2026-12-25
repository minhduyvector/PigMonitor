import assert from "node:assert/strict";
import test from "node:test";
import { PsJson } from "./ps-json.ts";

const doc = (thinking: string) => JSON.stringify({ teams: [{ members: [{ id: "a", thinking }] }], events: [{ ts: 1, type: "spawned" }] });

test("a snapshot that reads both the events and the runs starts piggery once", async () => {
  let reads = 0;
  const ps = new PsJson(async () => (reads++, doc("high")), () => 0);
  assert.deepEqual(await ps.events(), [{ ts: 1, type: "spawned" }]);
  assert.deepEqual(await ps.runs(), { a: { thinking: "high" } });
  assert.equal(reads, 1);
});

test("runs are read again once they are old, and the last ones stand when a read fails", async () => {
  let now = 0;
  let out: string | null = doc("high");
  const ps = new PsJson(async () => out, () => now);
  assert.deepEqual(await ps.runs(), { a: { thinking: "high" } });
  out = doc("low");
  assert.deepEqual(await ps.runs(), { a: { thinking: "high" } });
  now = 10_000;
  assert.deepEqual(await ps.runs(), { a: { thinking: "low" } });
  now = 30_000;
  out = null;
  assert.deepEqual(await ps.runs(), { a: { thinking: "low" } });
  out = "not JSON";
  assert.deepEqual(await ps.runs(), { a: { thinking: "low" } });
});
