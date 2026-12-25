import { stallAlert, stallMail, stepOf, type Seen, type StallAlert, type Standing } from "../shared/piggery/stall.ts";
import { messageOf } from "../shared/errors.ts";

const LOOK_EVERY_MS = 60_000;

export interface StallSources {
  on: () => Promise<boolean>;
  standings: () => Promise<Standing[]>;
  mail: (to: string, body: string) => Promise<{ ok: boolean; error?: string }>;
  tell: (alert: StallAlert) => Promise<unknown>;
  log: (line: string) => void;
}

// piggery tells nobody when a member ends its turn without a mail, or its process ends by itself, and no one else works.
export class Stalls {
  private seen = new Map<string, Seen>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private looking = false;
  private readonly sources: StallSources;

  constructor(sources: StallSources) {
    this.sources = sources;
  }

  start(): void {
    this.timer = setInterval(() => void this.look(), LOOK_EVERY_MS);
  }

  stop(): void {
    clearInterval(this.timer);
  }

  async look(now = Date.now()): Promise<void> {
    if (this.looking) return;
    this.looking = true;
    try {
      if (!(await this.sources.on())) return;
      const teams = await this.sources.standings();
      const open = new Set(teams.map((t) => t.team));
      for (const id of [...this.seen.keys()]) if (!open.has(id)) this.seen.delete(id);
      for (const team of teams) await this.one(team, now);
    } catch (error) {
      this.sources.log(`pigmonitor: could not look for teams that stand still: ${messageOf(error)}`);
    } finally {
      this.looking = false;
    }
  }

  private async one(team: Standing, now: number): Promise<void> {
    const step = stepOf(team, this.seen.get(team.team) ?? null, now);
    if (step.seen === null) this.seen.delete(team.team);
    else this.seen.set(team.team, step.seen);
    if (step.do === "nothing" || step.seen === null) return;
    let mailed = step.seen.mails > 0;
    if (step.do === "mail" && team.gate) {
      const r = await this.sources.mail(team.gate.id, stallMail(team, now));
      if (r.ok) return;
      this.sources.log(`pigmonitor: could not mail the gate of ${team.name}: ${r.error ?? "refused"}`);
      mailed = false;
      this.seen.set(team.team, { ...step.seen, told: true });
    }
    await this.sources.tell(stallAlert(team, mailed, now));
  }
}
