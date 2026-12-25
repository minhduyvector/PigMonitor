import { basenameOf } from "../piggery/events.ts";
import type { Detail, Dir, Row, Status, View as PigView } from "../../shared/piggery/view.ts";

export interface Member {
  row: Row;
  detail?: Detail;
}

export interface Group {
  key: string;
  title: string;
  template?: string;
  where: string;
  solo: boolean;
  members: Member[];
  hidden: number;
  info?: string;
}

export interface Sleeper {
  key: string;
  name: string;
  where: string;
  closed: boolean;
  agents: number;
  info: string;
}

const RANK: Record<Status, number> = { waiting: 0, working: 1, idle: 2, gone: 3 };

export function groupsOfView(view: PigView, dirs: Dir[], start: number): { groups: Group[]; sleepers: Sleeper[] } {
  const groups: Group[] = [];
  const sleepers: Sleeper[] = [];
  const member = (r: Row): Member => ({ row: r, detail: view.details[r.id] });
  const shown = (r: Row) => r.status !== "gone" || (r.state_since ?? 0) >= start;
  for (const dir of dirs) {
    const where = basenameOf(dir.path);
    const solos: Member[] = [];
    for (const b of dir.blocks) {
      const agents = b.rows.filter((r) => r.kind === "member");
      const live = agents.filter((r) => r.status !== "gone");
      const visible = agents.filter(shown);
      if (b.head) {
        if (live.length > 0) groups.push({ key: b.head.id, title: b.head.name, template: b.head.template, where, solo: false, members: visible.map(member), hidden: agents.length - visible.length, info: b.head.detail });
        else sleepers.push({ key: b.head.id, name: b.head.name, where, closed: false, agents: agents.length, info: b.head.detail });
        continue;
      }
      const first = b.rows[0];
      if (first?.kind === "team") {
        if (live.length > 0) groups.push({ key: first.id, title: first.name, where, solo: false, members: visible.map(member), hidden: agents.length - visible.length, info: first.id });
        else sleepers.push({ key: first.id, name: first.name, where, closed: Boolean(first.closed), agents: agents.length, info: first.id });
        continue;
      }
      for (const r of b.rows) if (r.kind === "solo" && shown(r)) solos.push(member(r));
    }
    if (solos.length > 0) groups.push({ key: `solo:${dir.path}`, title: where, where: dir.label.replace(/^…\//, ""), solo: true, members: solos, hidden: 0 });
  }
  for (const g of groups) if (g.solo) g.members.sort((x, y) => RANK[x.row.status] - RANK[y.row.status]);
  groups.sort((x, y) => Math.min(9, ...x.members.map((m) => RANK[m.row.status])) - Math.min(9, ...y.members.map((m) => RANK[m.row.status])));
  return { groups, sleepers };
}
