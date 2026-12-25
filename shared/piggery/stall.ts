// A member whose lead spoke last: it has a task and has not handed it back, asked, or refused.
export interface Owing {
  id: string;
  name: string;
  role: string;
  task: string;
  // The lead's last mail to it. A newer one means that somebody has seen to it.
  mail: number;
}

export interface Standing {
  team: string;
  name: string;
  // Someone in the team, or in a taskforce one of its members called, is working, starting or waits for a permission.
  busy: boolean;
  quietSince: number;
  // The newest mail a member sent its lead. Notes do not count: they hand nothing back.
  word: number;
  owing: Owing[];
  // Who can be woken by mail; without one only a person can help.
  gate?: { id: string; name: string };
}

// What was already done about a team since a member last gave its word.
export interface Seen {
  word: number;
  mails: number;
  key: string;
  at: number;
  told: boolean;
}

// What the person is told, in the shape of any other PigMonitor notification.
export interface StallAlert {
  kind: "stalled";
  key: string;
  title: string;
  body: string;
  agent?: string;
}

export type Step = { do: "nothing" | "mail" | "tell"; seen: Seen | null };

// A guess, not a measurement: an agent takes up its mail in seconds, so ten quiet minutes with a task still open are not a pause.
export const QUIET_MS = 10 * 60_000;
// Longer than a night. A team left open for days is nobody's news.
const OLD_MS = 24 * 3_600_000;
// Gate and lead could otherwise wake each other all night with nothing coming of it.
const MAILS = 2;

const keyOf = (s: Standing) => s.owing.map((o) => `${o.id}:${o.mail}`).join(" ");

// The gate is mailed first. A person is told when that moved nothing, when it was tried twice, or when there is no gate to mail.
export function stepOf(s: Standing, before: Seen | null, now: number): Step {
  if (s.busy) return { do: "nothing", seen: before };
  if (s.owing.length === 0) return { do: "nothing", seen: null };
  const seen = before && before.word === s.word ? before : { word: s.word, mails: 0, key: "", at: 0, told: false };
  const quiet = now - Math.max(s.quietSince, seen.at);
  if (seen.told || quiet < QUIET_MS || now - s.quietSince > OLD_MS) return { do: "nothing", seen };
  const key = keyOf(s);
  if (s.gate && seen.mails < MAILS && key !== seen.key) return { do: "mail", seen: { ...seen, mails: seen.mails + 1, key, at: now } };
  return { do: "tell", seen: { ...seen, key, at: now, told: true } };
}

const minutes = (s: Standing, now: number) => Math.round((now - s.quietSince) / 60_000);
const who = (o: Owing) => `${o.name} (${o.role})${o.task ? `: ${o.task}` : ""}`;

// It goes out under the person's name in piggery, so it has to say that no person wrote it.
export function stallMail(s: Standing, now: number): string {
  return [
    `Automatic notice from PigMonitor, not from the Human: nobody in ${s.name} has worked for ${minutes(s, now)} minutes, and these still have a task they have not handed back:`,
    ...s.owing.map((o) => `- ${who(o)}`),
    "Look at those that report to you: read the log, then mail them to go on, or resume them if the process is gone. Only its own lead can do that for the others, so mail that lead who has stopped. Leave whoever rightly waits for the Human or for something it started. This grants nothing new, and it needs no answer.",
  ].join("\n");
}

export function stallAlert(s: Standing, mailed: boolean, now: number): StallAlert {
  const [first, ...more] = s.owing;
  return {
    kind: "stalled",
    key: `stalled:${s.team}:${keyOf(s)}`,
    title: `${s.name} stands still`,
    body: `Nobody has worked there for ${minutes(s, now)} minutes, and ${who(first)}${more.length > 0 ? ` and ${more.length} more` : ""} did not hand back. ${mailed ? `${s.gate?.name ?? "Its gate"} was told and nothing moved.` : "Its gate could not be told."}`,
    agent: first.id,
  };
}
