import { ageMs } from "../../shared/format.ts";
import type { EventRow, Notice } from "../../shared/piggery/view.ts";

export type FeedItem = { kind: "event"; event: EventRow; at: number | null } | { kind: "notice"; notice: Notice; at: number | null };

const ROUNDED_MS = 60_000;

// The event log and the notices in one list, newest first. An event keeps piggery's order; a notice goes in by its age, which piggery rounds, so it stands before what is as old.
export function feedOf(events: readonly EventRow[], notices: readonly Notice[], now: number): FeedItem[] {
  const out: FeedItem[] = events.map((event) => ({ kind: "event", event, at: event.at ?? null }));
  for (const notice of notices) {
    const age = ageMs(notice.age);
    const at = age === null ? null : now - age;
    const place = at === null ? 0 : out.findIndex((item) => item.at !== null && item.at <= at + ROUNDED_MS);
    out.splice(place < 0 ? out.length : place, 0, { kind: "notice", notice, at });
  }
  return out;
}
