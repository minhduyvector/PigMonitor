import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { PiggeryDb } from "./db.ts";
import { Stalls, type StallSources } from "./stalls.ts";
import { QUIET_MS, type StallAlert } from "../shared/piggery/stall.ts";

function teamDb(sql: string): { reader: PiggeryDb; file: string; run: (sql: string) => void; done: () => void } {
  const dir = mkdtempSync(path.join(tmpdir(), "piggery-stall-"));
  const file = path.join(dir, "piggery.db");
  const run = (text: string) => {
    const db = new DatabaseSync(file);
    db.exec(text);
    db.close();
  };
  run(`
    CREATE TABLE teams (id TEXT PRIMARY KEY, name TEXT NOT NULL, root_cwd TEXT NOT NULL, closed_at INTEGER, gate_id TEXT, parent_id TEXT);
    CREATE TABLE participants (id TEXT PRIMARY KEY, run_id TEXT NOT NULL, name TEXT NOT NULL, role TEXT, team_id TEXT, reports_to TEXT, state TEXT NOT NULL, state_since INTEGER NOT NULL, left_at INTEGER);
    CREATE TABLE messages (id INTEGER PRIMARY KEY, seq INTEGER NOT NULL UNIQUE, from_id TEXT NOT NULL, to_id TEXT NOT NULL, kind TEXT, op TEXT, body TEXT NOT NULL, created_at INTEGER NOT NULL, held_reason TEXT);
    CREATE TABLE events (seq INTEGER PRIMARY KEY, type TEXT NOT NULL, participant TEXT, run_id TEXT);
    INSERT INTO teams VALUES ('t', 'crew', '/p', NULL, 's', NULL);
    INSERT INTO participants VALUES ('s', 'r1', 'moss', 'supervisor', 't', NULL, 'idle', 10, NULL), ('l', 'r2', 'web-lead', 'lead', 't', 's', 'idle', 20, NULL), ('p', 'r3', 'login', 'peer', 't', 'l', 'idle', 30, NULL);
    INSERT INTO messages VALUES (1, 1, 's', 'l', NULL, 'assign', 'Login page' || char(10) || 'More', 5, NULL), (2, 2, 'l', 'p', NULL, 'assign', 'Fix the form', 15, NULL);
    ${sql}`);
  const reader = new PiggeryDb();
  return { reader, file, run, done: () => (reader.close(), rmSync(dir, { recursive: true, force: true })) };
}

const owingAfter = (sql: string) => {
  const t = teamDb(sql);
  try {
    return t.reader.standings(t.file)[0];
  } finally {
    t.done();
  }
};
const names = (sql: string) => owingAfter(sql).owing.map((o) => o.name);

test("a member owes until it hands back or asks; a note, or mail that was held, hands nothing back", () => {
  const start = owingAfter("");
  assert.deepEqual([start.busy, start.quietSince, start.gate, start.owing.map((o) => [o.name, o.task])], [false, 30, { id: "s", name: "moss" }, [["web-lead", "Login page"], ["login", "Fix the form"]]]);
  assert.deepEqual(names("INSERT INTO messages VALUES (3, 3, 'p', 'l', 'handback', NULL, 'Done', 25, NULL);"), ["web-lead"]);
  assert.deepEqual(names("INSERT INTO messages VALUES (3, 3, 'p', 'l', 'note', NULL, 'Going well', 25, NULL), (4, 4, 'l', 's', 'handback', NULL, 'x', 26, 'limit');"), ["web-lead", "login"]);
  assert.deepEqual(names("INSERT INTO messages VALUES (3, 3, 'p', 'l', 'handback', NULL, 'Done', 25, NULL), (4, 4, 'l', 'p', 'rework', NULL, 'Again', 26, NULL), (5, 5, 'l', 's', 'ask', NULL, 'Which?', 27, NULL);"), ["login"]);
});

test("one stopped on purpose owes nothing, one whose process ended by itself does", () => {
  const gone = "UPDATE participants SET state = 'gone' WHERE id = 'p';";
  assert.deepEqual(names(`${gone} INSERT INTO events VALUES (1, 'exited', 'p', 'r3'), (2, 'stopped', 'p', 'r3');`), ["web-lead"]);
  assert.deepEqual(names(`${gone} INSERT INTO events VALUES (1, 'stopped', 'p', 'r0'), (2, 'exited', 'p', 'r3');`), ["web-lead", "login"]);
});

test("a team whose taskforce works is busy, and a taskforce itself is left to piggery", () => {
  const t = teamDb("INSERT INTO teams VALUES ('tf', 'lens', '/p', NULL, 'c', 's'); INSERT INTO participants VALUES ('c', 'r9', 'chair', 'lead', 'tf', 's', 'working', 40, NULL);");
  try {
    assert.deepEqual(t.reader.standings(t.file).map((s) => [s.team, s.busy]), [["t", true]]);
  } finally {
    t.done();
  }
});

test("the watcher mails the gate, then tells the person; a refused mail tells the person at once; switched off it does neither", async () => {
  const run = async (more: Partial<StallSources>) => {
    const t = teamDb("");
    const mails: string[] = [];
    const told: StallAlert[] = [];
    const stalls = new Stalls({ on: async () => true, standings: async () => t.reader.standings(t.file), mail: async (to) => (mails.push(to), { ok: true }), tell: async (a) => void told.push(a), log: () => undefined, ...more });
    try {
      for (let minute = 0; minute <= 40; minute++) await stalls.look(30 + minute * 60_000);
    } finally {
      t.done();
    }
    return { mails, told };
  };
  const normal = await run({});
  assert.deepEqual([normal.mails, normal.told.map((a) => [a.kind, a.title, a.agent])], [["s"], [["stalled", "crew stands still", "l"]]]);
  assert.match(normal.told[0].body, new RegExp(`${(2 * QUIET_MS) / 60_000} minutes.*and 1 more.*moss was told and nothing moved`));
  const refused = await run({ mail: async () => ({ ok: false, error: "gate closed" }) });
  assert.match(refused.told[0].body, /could not be told/);
  assert.equal(refused.told.length, 1);
  const off = await run({ on: async () => false });
  assert.deepEqual([off.mails, off.told], [[], []]);
});
