import type { PluginTheme } from "@getpaseo/plugin";
import { Text, View } from "react-native";
import type { Segment } from "../../shared/piggery/segments.ts";
import { PressRow } from "../kit/press.tsx";
import { ink, SPACING, text } from "../kit/theme.ts";
import { usePalette } from "../piggery/palette.tsx";
import { RunLine } from "../piggery/runs.tsx";
import { StatusMark } from "../piggery/status.tsx";
import { doingOf, stateLine } from "../piggery/words.ts";
import { LaneHead, MiniTrack, Unread } from "./chart.tsx";
import type { Group, Member } from "./groups.ts";

const INDENT = 12;
const MAX_INDENT = 3;

function AgentRow({ theme, member, segments, start, now, onPress }: { theme: PluginTheme; member: Member; segments: Segment[]; start: number; now: number; onPress: () => void }) {
  const palette = usePalette(theme);
  const { row } = member;
  const gone = row.status === "gone";
  const quiet = row.status === "idle" || gone;
  const doing = doingOf(member.detail?.task);
  const colour = row.status === "idle" ? theme.colors.foregroundMuted : ink(theme, palette[row.status]);
  return (
    <PressRow theme={theme} onPress={onPress} label={`${row.name}, ${row.role ?? "solo"}, ${stateLine(row)}`} style={{ flexDirection: "row", gap: SPACING[2] + 2, paddingVertical: SPACING[2] + 2, paddingLeft: SPACING[4] + Math.min(row.depth, MAX_INDENT) * INDENT, paddingRight: SPACING[4], borderTopWidth: 1, borderTopColor: theme.colors.border }}>
      <View style={{ height: 20, justifyContent: "center" }}>
        <StatusMark theme={theme} status={row.status} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>
          <Text style={[text(theme, "rowTitle", gone ? "foregroundMuted" : "foreground"), { fontWeight: "600", flexShrink: 1 }]} numberOfLines={1}>
            {row.name}
          </Text>
          <Text style={[text(theme, "meta"), { flexShrink: 3 }]} numberOfLines={1}>
            {row.role ?? "solo"}
          </Text>
          <View style={{ flex: 1 }} />
          {row.unacked > 0 ? <Unread theme={theme} count={row.unacked} /> : null}
          <Text style={[text(theme, "label"), { color: colour, fontVariant: ["tabular-nums"], flexShrink: 0 }]}>{stateLine(row)}</Text>
        </View>
        {doing ? (
          <Text style={[text(theme, "rowTitle", quiet ? "foregroundMuted" : "foreground"), { fontSize: 13, lineHeight: 18 }]} numberOfLines={2}>
            {doing}
          </Text>
        ) : null}
        <RunLine theme={theme} row={row} dim={quiet} />
        <View style={{ paddingTop: SPACING[1.5] }}>
          <MiniTrack theme={theme} row={row} segments={segments} start={start} now={now} />
        </View>
      </View>
    </PressRow>
  );
}

// The Overview where there is no room for a chart: one row per agent with its own thin line.
export function AgentList({ theme, groups, segments, start, now, isOpen, onToggle, onOpen }: { theme: PluginTheme; groups: Group[]; segments: Record<string, Segment[]>; start: number; now: number; isOpen: (g: Group) => boolean; onToggle: (g: Group) => void; onOpen: (id: string) => void }) {
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
      {groups.map((g) => (
        <View key={g.key}>
          <LaneHead theme={theme} group={g} open={isOpen(g)} onToggle={() => onToggle(g)} onInfo={g.info ? () => onOpen(g.info as string) : undefined} padding={SPACING[4]} />
          {isOpen(g) ? g.members.map((m) => <AgentRow key={m.row.id} theme={theme} member={m} segments={segments[m.row.id] ?? []} start={start} now={now} onPress={() => onOpen(m.row.id)} />) : null}
        </View>
      ))}
    </View>
  );
}
