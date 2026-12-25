import assert from "node:assert/strict";
import test from "node:test";
import { QUIET_MS, stallMail, stepOf, type Seen, type Standing } from "./stall.ts";

const T0 = 1_000_000_000;
const lead = { id: "l", name: "web-lead", role: "lead", task: "Fix the login page", mail: 4 };
const still = (more: Partial<Standing> = {}): Standing => ({ team: "t", name: "crew", busy: false, quietSince: T0, word: 3, owing: [lead], gate: { id: "s", name: "moss" }, ...more });

test("the gate is mailed once the quiet has lasted, and a person is told when that moved nothing, once", () => {
  assert.equal(stepOf(still(), null, T0 + QUIET_MS - 1).do, "nothing");
  const mailed = stepOf(still(), null, T0 + QUIET_MS);
  assert.equal(mailed.do, "mail");
  assert.equal(stepOf(still(), mailed.seen, T0 + QUIET_MS + 60_000).do, "nothing");
  const told = stepOf(still(), mailed.seen, T0 + 2 * QUIET_MS);
  assert.equal(told.do, "tell");
  assert.equal(stepOf(still(), told.seen, T0 + 20 * QUIET_MS).do, "nothing");
});

test("a gate that nudges a lead that stays silent is mailed twice at most, then a person is told", () => {
  let seen: Seen | null = null;
  const did: string[] = [];
  for (let round = 1; round <= 5; round++) {
    const step = stepOf(still({ owing: [{ ...lead, mail: 4 + round }], quietSince: T0 + round * 2 * QUIET_MS }), seen, T0 + round * 2 * QUIET_MS + QUIET_MS);
    did.push(step.do);
    seen = step.seen;
  }
  assert.deepEqual(did, ["mail", "mail", "tell", "nothing", "nothing"]);
});

test("a member that gave its word starts the count anew, and a busy team keeps it", () => {
  const spent: Seen = { word: 3, mails: 2, key: "x", at: T0, told: true };
  assert.deepEqual(stepOf(still({ busy: true }), spent, T0 + QUIET_MS), { do: "nothing", seen: spent });
  assert.equal(stepOf(still({ word: 5 }), spent, T0 + QUIET_MS).do, "mail");
});

test("nobody is disturbed when nothing is owed or the team was left days ago; without a gate a person is told at once", () => {
  assert.deepEqual(stepOf(still({ owing: [] }), null, T0 + QUIET_MS), { do: "nothing", seen: null });
  assert.equal(stepOf(still(), null, T0 + 48 * 3_600_000).do, "nothing");
  assert.equal(stepOf(still({ gate: undefined }), null, T0 + QUIET_MS).do, "tell");
});

test("the mail says that no person wrote it, since it goes out under the person's name", () => {
  assert.match(stallMail(still(), T0 + QUIET_MS), /not from the Human.*crew.*10 minutes[\s\S]*web-lead \(lead\): Fix the login page/);
});
