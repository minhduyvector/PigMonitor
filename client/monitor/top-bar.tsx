import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import type { SurfaceTab } from "../../shared/folds.ts";
import type { Daemon, Status, Summary } from "../../shared/piggery/view.ts";
import { hovered } from "../kit/press.tsx";
import { GRACE_MS, pollEvery } from "../kit/poll.ts";
import { ink, SPACING, text } from "../kit/theme.ts";
import { usePalette } from "../piggery/palette.tsx";
import { StatusMark } from "../piggery/status.tsx";

const TABS: readonly { id: SurfaceTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "graph", label: "Graph" },
  { id: "sessions", label: "Sessions" },
  { id: "templates", label: "Templates" },
];

const BAR_H = 46;
const STRIP_H = 36;
const ONE_LINE_MIN = 840;

function Tabs({ theme, active, onPick }: { theme: PluginTheme; active: SurfaceTab; onPick: (tab: SurfaceTab) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: SPACING[4] + 4 }}>
      {TABS.map((tab) => {
        const on = tab.id === active;
        return (
          <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={tab.label} onPress={() => onPick(tab.id)} style={{ height: BAR_H, justifyContent: "center" }}>
            {(state) => (
              <>
                <Text style={[text(theme, "rowTitle", on || hovered(state) ? "foreground" : "foregroundMuted"), { fontWeight: on ? "600" : "400" }]}>{tab.label}</Text>
                <View style={{ position: "absolute", left: 0, right: 0, bottom: -1, height: 2, backgroundColor: on ? theme.colors.foreground : "transparent" }} />
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

function Count({ theme, n, label, status, icon, colour }: { theme: PluginTheme; n: number; label: string; status?: Status; icon?: string; colour?: string }) {
  return (
    <View accessibilityLabel={`${n} ${label}`} style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>
      {status ? <StatusMark theme={theme} status={status} /> : <Icon name={icon ?? "Mail"} size={13} color={theme.colors.foregroundMuted} />}
      <Text style={[text(theme, "meta"), { fontSize: 13, lineHeight: 18 }, colour ? { color: colour } : null]} numberOfLines={1}>
        <Text style={{ color: colour ?? theme.colors.foreground, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{n}</Text>
        {` ${label}`}
      </Text>
    </View>
  );
}

function Strip({ theme, summary, at, now }: { theme: PluginTheme; summary: Summary; at: number | null; now: number }) {
  const palette = usePalette(theme);
  const waiting = summary.waiting ?? 0;
  const age = at === null ? null : Math.max(0, Math.round((now - at) / 1000));
  const late = at !== null && now - at > pollEvery(summary.working + waiting > 0) + GRACE_MS;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[4] }}>
      {waiting > 0 ? <Count theme={theme} n={waiting} label={waiting === 1 ? "needs you" : "need you"} status="waiting" colour={ink(theme, palette.waiting)} /> : null}
      <Count theme={theme} n={summary.working} label="working" status={summary.working > 0 ? "working" : "idle"} />
      <Count theme={theme} n={summary.idle} label="idle" status="idle" />
      {summary.unacked > 0 ? <Count theme={theme} n={summary.unacked} label="unread" icon="Mail" /> : null}
      {summary.held > 0 ? <Count theme={theme} n={summary.held} label="held" icon="Lock" /> : null}
      {age !== null ? (
        <Text accessibilityLabel={late ? `last read ${age} seconds ago` : "live"} style={[text(theme, "mono"), late ? { color: theme.colors.statusWarning } : null, { fontVariant: ["tabular-nums"] }]}>
          {late ? `last read ${age}s ago` : `live ${age}s`}
        </Text>
      ) : null}
    </View>
  );
}

// piggery's own word on itself: another build than the command line's, one that is out of date, or a new release.
function daemonNote(daemon: Daemon | undefined): string | null {
  if (daemon?.outdated) return daemon.outdated;
  if (daemon?.version_mismatch && daemon.version_notes?.[0]) return daemon.version_notes[0];
  return daemon?.update ?? null;
}

function Line({ theme, icon, words, warning }: { theme: PluginTheme; icon: string; words: string; warning?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], paddingHorizontal: SPACING[4], paddingVertical: SPACING[1.5], borderTopWidth: 1, borderTopColor: theme.colors.border }}>
      <Icon name={icon} size={12} color={warning ? theme.colors.statusWarning : theme.colors.foregroundMuted} />
      <Text selectable style={[text(theme, "label", warning ? "statusWarning" : undefined), { flex: 1, minWidth: 0 }]}>
        {words}
      </Text>
    </View>
  );
}

export function TopBar({ theme, active, onPick, summary, daemon, at, now, width, error }: { theme: PluginTheme; active: SurfaceTab; onPick: (tab: SurfaceTab) => void; summary: Summary; daemon: Daemon | undefined; at: number | null; now: number; width: number; error: string | null }) {
  const oneLine = width >= ONE_LINE_MIN;
  const note = daemonNote(daemon);
  const strip = <Strip theme={theme} summary={summary} at={at} now={now} />;
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
      {oneLine ? (
        <View style={{ flexDirection: "row", alignItems: "center", height: BAR_H, paddingHorizontal: SPACING[4] + 4 }}>
          <Tabs theme={theme} active={active} onPick={onPick} />
          <View style={{ flex: 1 }} />
          {strip}
        </View>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: SPACING[4] }}>
            <Tabs theme={theme} active={active} onPick={onPick} />
          </ScrollView>
          {active === "overview" || active === "graph" ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, borderTopWidth: 1, borderTopColor: theme.colors.border }} contentContainerStyle={{ paddingHorizontal: SPACING[4], height: STRIP_H, alignItems: "center" }}>
              {strip}
            </ScrollView>
          ) : null}
        </>
      )}
      {error ? <Line theme={theme} icon="TriangleAlert" words={`Showing the last read: ${error}`} warning /> : null}
      {note && !error ? <Line theme={theme} icon="Info" words={note} warning={Boolean(daemon?.outdated)} /> : null}
    </View>
  );
}
