import type { SurfaceTab } from "./folds.ts";

export const SCREEN_ID = "pigmonitor";

// How a notification, a shortcut or the Command Center opens the screen: on a tab, on an agent or on whoever waits. `at` makes the same request twice two requests.
export interface ScreenAsk {
  tab?: SurfaceTab;
  agent?: string;
  next?: true;
}

const TABS: readonly SurfaceTab[] = ["overview", "graph", "sessions", "templates"];

export function askOfParams(params: Record<string, string> | undefined): ScreenAsk {
  const tab = TABS.find((t) => t === params?.tab);
  return { ...(tab ? { tab } : {}), ...(params?.agent ? { agent: params.agent } : {}), ...(params?.next ? { next: true as const } : {}) };
}

// After the one that is open now, so that asking again goes round.
export function nextOf(ids: readonly string[], current: string | null): string | null {
  if (ids.length === 0) return null;
  return ids[(current === null ? 0 : ids.indexOf(current) + 1) % ids.length];
}
