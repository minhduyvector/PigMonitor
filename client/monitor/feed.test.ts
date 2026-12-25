import assert from "node:assert/strict";
import test from "node:test";
import { ageMs } from "../../shared/format.ts";
import { feedOf } from "./feed.ts";

const M = 60_000;
const event = (who: string, at: number | undefined) => ({ time: "", who, type: "spawned", tone: "muted" as const, at });
const notice = (age: string) => ({ age, where: "team", kind: "failed", body: age });

test("piggery's ages read back into time", () => {
  assert.deepEqual(["5s", "26m", "3h", "2d", "-", ""].map(ageMs), [5000, 26 * M, 180 * M, 2880 * M, null, null]);
});

test("a notice stands among the events by its age, and one with no age comes first", () => {
  const now = 1000 * M;
  const names = feedOf([event("a", now - 4 * M), event("b", now - 26 * M), event("c", undefined), event("d", now - 70 * M)], [notice("26m"), notice("2d"), notice("-")], now).map((i) => (i.kind === "event" ? i.event.who : i.notice.age));
  assert.deepEqual(names, ["-", "a", "26m", "b", "c", "d", "2d"]);
});
