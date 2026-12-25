import assert from "node:assert/strict";
import test from "node:test";
import { alertsOf, gathered, watchOf } from "./alerts.ts";
import type { Notice, Row, Status, View } from "./view.ts";

const row = (id: string, status: Status, more: Partial<Row> = {}): Row => ({ kind: "member", id, team: "t1", depth: 0, name: id, role: "peer", state: status, state_text: status, status, unacked: 0, ...more });

function viewOf(rows: Row[], notices: Notice[] = [], details: View["details"] = {}): View {
  return { version: 1, tabs: [{ key: "t1", label: "crew", count: rows.length }], all: { dirs: [{ path: "/p", label: "p", blocks: [{ rows }] }] }, closed: { dirs: [] }, details, notices } as unknown as View;
}

const failed = (age: string): Notice => ({ age, where: "crew", kind: "failed", body: "maple failed a turn on mail" });

test("an agent that starts to wait is told once, with where it works and on what", () => {
  const before = watchOf(viewOf([row("a", "working"), row("b", "waiting")]));
  const now = viewOf([row("a", "waiting", { state_since: 5, cwd: "/p" }), row("b", "waiting")], [], { a: { kind: "participant", title: "a", facts: [], task: { title: "Fix the build", from: "b" } } });
  const alerts = alertsOf(before, now);
  assert.equal(alerts.length, 1);
  assert.deepEqual([alerts[0].kind, alerts[0].title, alerts[0].agent, alerts[0].cwd, alerts[0].key], ["waiting", "a needs you", "a", "/p", "waiting:a:5"]);
  assert.match(alerts[0].body, /^peer in crew is waiting for your answer\. It works on: Fix the build/);
  assert.deepEqual(alertsOf(watchOf(now), now), []);
});

test("waiting again after an answer is a new occasion", () => {
  const answered = watchOf(viewOf([row("a", "working")]));
  assert.equal(alertsOf(answered, viewOf([row("a", "waiting", { state_since: 9 })]))[0].key, "waiting:a:9");
});

test("a notice is told when it is new, not again while it ages, and again when the same words come back", () => {
  const none = watchOf(viewOf([]));
  assert.deepEqual(alertsOf(none, viewOf([], [failed("5s")])).map((a) => [a.kind, a.title]), [["failed", "crew: a turn failed"]]);
  const seen = watchOf(viewOf([], [failed("4m")]));
  assert.deepEqual(alertsOf(seen, viewOf([], [failed("4m")])), []);
  assert.deepEqual(alertsOf(seen, viewOf([], [failed("5m")])), []);
  assert.equal(alertsOf(seen, viewOf([], [failed("3s"), failed("5m")])).length, 1);
});

test("an old notice that shows up after a gap is history, and an unknown kind is left alone", () => {
  const none = watchOf(viewOf([]));
  assert.deepEqual(alertsOf(none, viewOf([], [failed("2h"), { ...failed("1s"), kind: "weather" }])), []);
  assert.deepEqual(alertsOf(none, viewOf([], [{ ...failed("1s"), kind: "gate_lost" }, { ...failed("1s"), kind: "settled" }, { ...failed("1s"), kind: "reply" }])).map((a) => a.kind), ["failed", "settled", "reply"]);
});

test("three agents that stop together are one notification, two are two", () => {
  const before = watchOf(viewOf([]));
  const three = gathered(alertsOf(before, viewOf([row("a", "waiting"), row("b", "waiting"), row("c", "waiting")], [failed("1s")])));
  assert.deepEqual(three.map((a) => a.title), ["3 agents need you", "crew: a turn failed"]);
  assert.equal(three[0].body, "a, b and c are waiting for your answer.");
  assert.equal(three[0].agent, undefined);
  assert.equal(gathered(alertsOf(before, viewOf([row("a", "waiting"), row("b", "waiting")]))).length, 2);
});
