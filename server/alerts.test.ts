import assert from "node:assert/strict";
import test from "node:test";
import { Alerts, type AlertSources } from "./alerts.ts";
import { asksInPaseo } from "./paseo.ts";
import { DEFAULT_ALERTS, type Alert } from "../shared/piggery/alerts.ts";
import type { View } from "../shared/piggery/view.ts";

function viewOf(waiting: string[], failed = false): View {
  const rows = ["a", "b"].map((id) => ({ kind: "solo", id, depth: 0, name: id, state: "", state_text: "", status: waiting.includes(id) ? "waiting" : "working", unacked: 0, cwd: `/${id}` }));
  return { version: 1, tabs: [], all: { dirs: [{ path: "/p", label: "p", blocks: [{ rows }] }] }, closed: { dirs: [] }, details: {}, notices: failed ? [{ age: "1s", where: "crew", kind: "failed", body: "x" }] : [] } as unknown as View;
}

function watcher(more: Partial<AlertSources> = {}) {
  const sent: Alert[] = [];
  const logged: string[] = [];
  const alerts = new Alerts({ choice: async () => DEFAULT_ALERTS, piggeryTells: () => false, paseoTells: async () => false, send: async (a) => void sent.push(a), log: (line) => logged.push(line), ...more });
  return { alerts, sent, logged };
}

test("what is already so at the first look is not news", async () => {
  const { alerts, sent } = watcher();
  await alerts.see(viewOf(["a"], true));
  await alerts.see(viewOf(["a", "b"], true));
  assert.deepEqual(sent.map((a) => a.title), ["b needs you"]);
});

test("nothing is told twice: not what Paseo tells, not what piggery's hooks tell, and not what is switched off", async () => {
  const paseo = watcher({ paseoTells: async (cwd) => cwd === "/a" });
  await paseo.alerts.see(viewOf([]));
  await paseo.alerts.see(viewOf(["a", "b"], true));
  assert.deepEqual(paseo.sent.map((a) => a.title), ["b needs you", "crew: a turn failed"]);
  const hooks = watcher({ piggeryTells: () => true });
  await hooks.alerts.see(viewOf([]));
  await hooks.alerts.see(viewOf(["a"], true));
  assert.deepEqual(hooks.sent.map((a) => a.title), ["a needs you"]);
  const off = watcher({ choice: async () => ({ ...DEFAULT_ALERTS, waiting: false, failed: false }) });
  await off.alerts.see(viewOf([]));
  await off.alerts.see(viewOf(["a"], true));
  assert.deepEqual(off.sent, []);
});

test("a send that fails is logged and the next look goes on", async () => {
  const { alerts, logged } = watcher({ send: async () => Promise.reject(new Error("no")) });
  await alerts.see(viewOf([]));
  await alerts.see(viewOf(["a"]));
  await alerts.see(viewOf(["a", "b"]));
  assert.equal(logged.length, 2);
});

test("Paseo tells of an agent in that directory that has a permission open, and nothing else", async () => {
  const run = (agents: object[], open: Record<string, unknown>) => async (args: string[]) => (args[0] === "ls" ? { ok: true as const, out: JSON.stringify(agents) } : { ok: true as const, out: JSON.stringify(open[args[1]]) });
  const agents = [{ id: "1", cwd: "~/work" }, { id: "2", cwd: "/other" }];
  assert.equal(await asksInPaseo("/home/me/work", run(agents, { 1: { PendingPermissions: [{ id: "p", tool: "Bash" }] } }), "/home/me"), true);
  assert.equal(await asksInPaseo("/home/me/work", run(agents, { 1: [{ key: "PendingPermissions", value: "p (Bash)" }] }), "/home/me"), true);
  assert.equal(await asksInPaseo("/home/me/work", run(agents, { 1: { PendingPermissions: [] } }), "/home/me"), false);
  assert.equal(await asksInPaseo("/home/me/work", run(agents, { 1: [{ key: "PendingPermissions", value: "[]" }] }), "/home/me"), false);
  assert.equal(await asksInPaseo("/nowhere", run(agents, {}), "/home/me"), false);
  assert.equal(await asksInPaseo("/other", async () => ({ ok: false as const, error: "no paseo" }), "/home/me"), false);
});
