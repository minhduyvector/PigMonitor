import { runsOf, type Runs } from "../shared/piggery/runs.ts";
import { loggedEventsOf, type LoggedEvent } from "./event-times.ts";

const RUNS_KEPT_MS = 10_000;

// One reader of `piggery ps --json` for the event log and for what each agent runs on, so a snapshot that needs both reads it once.
export class PsJson {
  private runsRead: { at: number; runs: Runs } | null = null;
  private readonly read: () => Promise<string | null>;
  private readonly now: () => number;

  constructor(read: () => Promise<string | null>, now: () => number = Date.now) {
    this.read = read;
    this.now = now;
  }

  async events(): Promise<LoggedEvent[] | null> {
    const out = await this.load();
    return out === null ? null : loggedEventsOf(out);
  }

  // When a read fails, what the agents ran on last still stands.
  async runs(): Promise<Runs> {
    if (this.runsRead === null || this.now() - this.runsRead.at >= RUNS_KEPT_MS) await this.load();
    return this.runsRead?.runs ?? {};
  }

  private async load(): Promise<string | null> {
    const out = await this.read();
    if (out === null) return null;
    try {
      this.runsRead = { at: this.now(), runs: runsOf(JSON.parse(out)) };
    } catch {}
    return out;
  }
}
