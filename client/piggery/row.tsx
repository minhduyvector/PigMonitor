import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import type { Row, Task } from "../../shared/piggery/view.ts";
import { Floor, isFresh, ShineText } from "../kit/motion.tsx";
import { hovered } from "../kit/press.tsx";
import { accentInk, ink, mix, RADIUS, SPACING, text } from "../kit/theme.ts";
import { usePalette } from "./palette.tsx";
import { RoleAvatar } from "./role.tsx";
import { RunLine } from "./runs.tsx";
import { StatusMark } from "./status.tsx";
import { doingOf, stateLine, stateWord } from "./words.ts";

// An agent on the graph: who it is and what state it is in, what it does now, and what it runs on. Only the state has a colour.
// `arrived` is when it was last handed something (a new task or mail): the card lights up.
export function AgentCard({ theme, row, task, arrived, selected, onPress }: { theme: PluginTheme; row: Row; task?: Task; arrived?: number; selected?: boolean; onPress: () => void }) {
  const palette = usePalette(theme);
  const gone = row.status === "gone";
  const dim = row.dim === true || gone;
  const busy = !dim && (row.status === "working" || row.status === "waiting");
  const status = palette[row.status];
  const doing = doingOf(task);
  const { surface1, border, foregroundMuted } = theme.colors;
  const edge = busy ? mix(surface1, status, 0.55) : border;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${row.name}, ${row.role ?? "solo"}, ${stateLine(row)}${doing ? `, ${doing}` : ""}`}
      style={(state) => ({ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: selected ? theme.colors.foreground : state.pressed || hovered(state) ? mix(edge, foregroundMuted, 0.5) : edge, backgroundColor: surface1, overflow: "hidden", opacity: dim ? 0.6 : 1 })}
    >
      {isFresh(arrived) && !dim ? <Floor key={arrived} colour={accentInk(theme)} /> : null}
      <View style={{ paddingHorizontal: SPACING[3], paddingTop: SPACING[2] + 2, paddingBottom: SPACING[2], gap: SPACING[1.5] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2] }}>
          <RoleAvatar theme={theme} name={row.name} role={row.role} id={row.id} size={28} dim={dim} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>
              <Text style={[text(theme, "section"), { flex: 1, minWidth: 0, lineHeight: 17 }]} numberOfLines={1}>
                {row.name}
              </Text>
              <StatusMark theme={theme} status={row.status} size={6} />
              <Text style={[text(theme, "label"), { color: row.status === "idle" ? foregroundMuted : ink(theme, status), flexShrink: 0 }]}>{stateWord(row)}</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1] }}>
              <Text style={[text(theme, "label"), { lineHeight: 15, flexShrink: 1 }]} numberOfLines={1}>
                {row.role ?? "solo"}
              </Text>
              {row.gate ? <Icon name="DoorOpen" size={11} color={foregroundMuted} /> : null}
              <View style={{ flex: 1 }} />
              {row.since && !gone ? <Text style={[text(theme, "label"), { lineHeight: 15, fontVariant: ["tabular-nums"] }]}>{row.since}</Text> : null}
            </View>
          </View>
        </View>
        <View style={{ minHeight: 34 }}>
          <ShineText on={row.status === "working" && !dim} colour={ink(theme, status)} style={[text(theme, "label", doing && !dim ? "foreground" : "foregroundMuted"), { lineHeight: 17 }]} numberOfLines={2}>
            {doing || (row.kind === "solo" ? "A session on its own" : "No task yet")}
          </ShineText>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], height: 28, paddingHorizontal: SPACING[3], borderTopWidth: 1, borderTopColor: border }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <RunLine theme={theme} row={row} dim={dim} />
        </View>
        {row.unacked > 0 && !gone ? (
          <View accessibilityLabel={`${row.unacked} unread mail`} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <Icon name="Mail" size={12} color={palette.mail} />
            <Text style={[text(theme, "mono"), { color: palette.mail, fontVariant: ["tabular-nums"] }]}>{row.unacked}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
