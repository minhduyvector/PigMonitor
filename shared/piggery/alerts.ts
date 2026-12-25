import { ageMs } from "../format.ts";
import { taskWords, type Row, type View } from "./view.ts";

export const ALERT_KINDS = ["waiting", "stalled", "failed", "settled", "reply"] as const;

export type AlertKind = (typeof ALERT_KINDS)[number];

export type AlertChoice = Record<AlertKind, boolean>;

// Who waits for a person, what broke or stands still, and a team that finished are worth an interruption; an answer is not, until asked for.
export const DEFAULT_ALERTS: AlertChoice = { waiting: true, stalled: true, failed: true, settled: true, reply: false };

export interface Alert {
  kind: AlertKind;
  // Names this one occasion, so that it is told once.
  key: string;
  title: string;
  body: string;
  // The agent to open; without one the notification opens the Overview.
  agent?: string;
  cwd?: string;
}

// What was already there at the last look.
export interface Watch {
  waiting: ReadonlySet<string>;
  // For each notice, the age of its youngest copy: piggery gives notices no id, but an age only grows.
  notices: ReadonlyMap<string, number>;
}

// After a gap (piggery was down, the Mac slept) what is older than this is history, not news.
const NEWS_MS = 10 * 60_000;

const KIND_OF: Record<string, AlertKind> = { failed: "failed", gate_lost: "failed", settled: "settled", reply: "reply" };

const noticeKey = (n: { kind: string; where: string; body: string }) => `${n.kind}\n${n.where}\n${n.body}`;

function waitingRows(view: View): Row[] {
  return view.all.dirs.flatMap((d) => d.blocks.flatMap((b) => b.rows)).filter((r) => r.status === "waiting" && (r.kind === "member" || r.kind === "solo"));
}

export function watchOf(view: View): Watch {
  const notices = new Map<string, number>();
  for (const n of view.notices ?? []) {
    const key = noticeKey(n);
    notices.set(key, Math.min(notices.get(key) ?? Infinity, ageMs(n.age) ?? 0));
  }
  return { waiting: new Set(waitingRows(view).map((r) => r.id)), notices };
}

export function alertsOf(before: Watch, view: View): Alert[] {
  const out: Alert[] = [];
  const team = (id: string | undefined) => (id ? view.tabs.find((t) => t.key === id)?.label : undefined);
  for (const row of waitingRows(view)) {
    if (before.waiting.has(row.id)) continue;
    const task = view.details[row.id]?.task?.title;
    const place = team(row.team);
    out.push({
      kind: "waiting",
      key: `waiting:${row.id}:${row.state_since ?? ""}`,
      title: `${row.name} needs you`,
      body: `${place ? `${row.role ?? "An agent"} in ${place}` : "A session on its own"} is waiting for your answer.${task ? ` It works on: ${taskWords(task)}` : ""}`,
      agent: row.id,
      cwd: row.cwd,
    });
  }
  for (const n of view.notices ?? []) {
    const kind = KIND_OF[n.kind];
    const age = ageMs(n.age) ?? 0;
    const known = before.notices.get(noticeKey(n));
    if (!kind || age > NEWS_MS || (known !== undefined && known <= age)) continue;
    const title = n.kind === "failed" ? `${n.where}: a turn failed` : n.kind === "gate_lost" ? `${n.where} lost its gate` : n.kind === "settled" ? `${n.where} is done` : `${n.where} answered`;
    if (!out.some((a) => a.title === title && a.body === n.body)) out.push({ kind, key: `${n.kind}:${n.where}:${n.body}`, title, body: n.body });
  }
  return out;
}

const TOGETHER_FROM = 3;

// Many agents that stop at once are one interruption, not one each.
export function gathered(alerts: readonly Alert[]): Alert[] {
  const waiting = alerts.filter((a) => a.kind === "waiting");
  if (waiting.length < TOGETHER_FROM) return [...alerts];
  const names = waiting.map((a) => a.title.replace(/ needs you$/, ""));
  return [{ kind: "waiting", key: waiting.map((a) => a.key).join("|"), title: `${waiting.length} agents need you`, body: `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} are waiting for your answer.` }, ...alerts.filter((a) => a.kind !== "waiting")];
}
