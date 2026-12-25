import type { PluginClientContext } from "@getpaseo/plugin/client";
import { FarmPanel } from "./client/monitor/farm-panel.tsx";
import { PigMonitorSurface } from "./client/monitor/surface.tsx";
import { PigMonitorSettings } from "./client/settings/settings.tsx";
import { PigMonitorSidebarItem } from "./client/monitor/sidebar-item.tsx";
import type { SurfaceTab } from "./shared/folds.ts";
import { SCREEN_ID } from "./shared/screen.ts";

const TABS: { tab: SurfaceTab; title: string; icon: string }[] = [
  { tab: "overview", title: "PigMonitor: Overview", icon: "ChartGantt" },
  { tab: "graph", title: "PigMonitor: Graph", icon: "Network" },
  { tab: "sessions", title: "PigMonitor: Sessions", icon: "MessagesSquare" },
  { tab: "templates", title: "PigMonitor: Templates", icon: "SlidersHorizontal" },
];

const WORDS = ["piggery", "pig", "agents", "team"];

export default function contribute(client: PluginClientContext) {
  const show = (params: Record<string, string>) => client.openScreen({ screenId: SCREEN_ID, params: { ...params, at: String(Date.now()) } });
  const cleanups = [
    client.addScreen({ id: SCREEN_ID, title: "PigMonitor", Component: PigMonitorSurface }),
    client.addSidebarHeaderItem({ id: "pigmonitor", title: "PigMonitor", Component: PigMonitorSidebarItem }),
    client.addWorkspacePanel({ id: "farm", title: "PigMonitor", icon: "Activity", context: "workspace", locations: ["explorer", "workspace"], Component: FarmPanel }),
    client.addSettingsScreen({ id: "pigmonitor", title: "Settings", icon: "Settings2", Component: PigMonitorSettings }),
    client.addAction({ id: "open", title: "Open PigMonitor", icon: "Activity", context: "global", run: () => show({}) }),
    client.addAction({ id: "next-waiting", title: "PigMonitor: next agent that needs you", icon: "BellRing", context: "global", run: () => show({ next: "1" }) }),
    client.addKeybinding({ action: "open", combo: "Mod+Shift+M" }),
    client.addKeybinding({ action: "next-waiting", combo: "Mod+Shift+J" }),
    client.addCommandCenterItem({ id: "open", action: "open", keywords: WORDS }),
    client.addCommandCenterItem({ id: "next-waiting", action: "next-waiting", keywords: [...WORDS, "permission", "waiting"] }),
    ...TABS.map(({ tab, title, icon }) => client.addCommandCenterItem({ id: `tab-${tab}`, title, icon, context: "global", keywords: WORDS, onSelect: () => show({ tab }) })),
  ];
  return () => cleanups.forEach((cleanup) => cleanup());
}
