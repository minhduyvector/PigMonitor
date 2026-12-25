import { alertsOf, gathered, watchOf, type Alert, type AlertChoice, type Watch } from "../shared/piggery/alerts.ts";
import type { View } from "../shared/piggery/view.ts";
import { messageOf } from "../shared/errors.ts";

export interface AlertSources {
  choice: () => Promise<AlertChoice>;
  // piggery's own notify hooks already tell what its notices say.
  piggeryTells: () => boolean;
  // Paseo tells of an agent that is open in it and asks for permission.
  paseoTells: (cwd: string) => Promise<boolean>;
  send: (alert: Alert) => Promise<unknown>;
  log: (line: string) => void;
}

// Turns what changed between two looks at piggery into Paseo notifications. The first look only sets the scene.
export class Alerts {
  private before: Watch | null = null;
  private readonly sources: AlertSources;

  constructor(sources: AlertSources) {
    this.sources = sources;
  }

  async see(view: View): Promise<void> {
    const before = this.before;
    this.before = watchOf(view);
    if (before === null) return;
    const found = alertsOf(before, view);
    if (found.length === 0) return;
    try {
      const wanted = await this.wanted(found);
      for (const alert of gathered(wanted)) await this.sources.send(alert);
    } catch (error) {
      this.sources.log(`pigmonitor: could not send a notification: ${messageOf(error)}`);
    }
  }

  private async wanted(found: Alert[]): Promise<Alert[]> {
    const choice = await this.sources.choice();
    const out: Alert[] = [];
    for (const alert of found) {
      if (!choice[alert.kind]) continue;
      if (alert.kind === "waiting" ? alert.cwd !== undefined && (await this.sources.paseoTells(alert.cwd)) : this.sources.piggeryTells()) continue;
      out.push(alert);
    }
    return out;
  }
}
