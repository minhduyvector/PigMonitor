import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/react-native";
import { Text, View } from "react-native";
import { taskWords, type Row, type Task } from "../../shared/piggery/view.ts";
import { Card } from "../kit/card.tsx";
import { Floor, isFresh, ShineText } from "../kit/motion.tsx";
import { ink, SPACING, text } from "../kit/theme.ts";
import { paint, statusColour, usePalette } from "./palette.tsx";
import { RoleAvatar } from "./role.tsx";
import { StatusPill } from "./status.tsx";

export function modelWord(model: string | undefined): string {
  return model ? (model.split("/").pop() ?? model) : "";
}

// An agent's head line, as on Agent Crew's cards: avatar, name, role and model under it, status badge at the end.
export function AgentHead({ theme, row, large }: { theme: PluginTheme; row: Row; large?: boolean }) {
  const palette = usePalette(theme);
  const dim = row.dim === true;
  const colour = dim ? theme.colors.foregroundMuted : paint(palette, row.role, row.id);
  const model = modelWord(row.model);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: large ? SPACING[3] : SPACING[2] }}>
      <RoleAvatar theme={theme} name={row.name} role={row.role} id={row.id} size={large ? 36 : 24} dim={dim} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1] }}>
          <Text style={[text(theme, large ? "detailTitle" : "rowTitle", dim ? "foregroundMuted" : "foreground"), large ? { fontWeight: "600" } : { fontSize: 13, lineHeight: 16, fontWeight: "500" }, { flexShrink: 1, minWidth: 0 }]} numberOfLines={1}>
            {row.name}
          </Text>
          {row.gate ? <Icon name="DoorOpen" size={large ? 13 : 11} color={theme.colors.foregroundMuted} /> : null}
        </View>
        <Text style={[text(theme, "label"), large ? null : { fontSize: 11, lineHeight: 14 }]} numberOfLines={1}>
          <Text style={{ color: ink(theme, colour) }}>{row.role ?? "solo"}</Text>
          {model ? ` · ${model}` : ""}
        </Text>
      </View>
      <StatusPill theme={theme} status={row.status} word={row.state_text} dim={dim} />
    </View>
  );
}

// TavrixUI's Agent Crew card: the head, what it does now, its context, and on the tray below who handed it the task and its unread mail.
// `arrived` is when it was last handed something (a new task or mail): the card lights up in its colour.
export function AgentCard({ theme, row, task, arrived, onPress }: { theme: PluginTheme; row: Row; task?: Task; arrived?: number; onPress: () => void }) {
  const palette = usePalette(theme);
  const dim = row.dim === true;
  const colour = dim ? theme.colors.foregroundMuted : paint(palette, row.role, row.id);
  const doing = task ? taskWords(task.title) : "";
  const fallback = row.kind === "solo" ? `${row.harness ?? "agent"} session` : "No task yet";
  const status = statusColour(palette, row.status, dim);
  const busy = row.status === "working" || row.status === "waiting";
  const from = task?.from && !dim ? task.from : "";
  const mail = row.unacked > 0 && !dim ? row.unacked : 0;
  const meta = [row.ctx && row.ctx !== "-" ? `${row.ctx} ctx` : "", row.since ? `for ${row.since}` : ""].filter(Boolean).join(" · ");
  const foot =
    from !== "" || mail > 0 ? (
      <>
        {mail > 0 ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }} accessibilityLabel={`${mail} unread mail`}>
            <Icon name="Mail" size={11} color={palette.mail} />
            <Text style={[text(theme, "label"), { color: palette.mail, fontSize: 11, lineHeight: 14, fontVariant: ["tabular-nums"] }]}>{mail}</Text>
          </View>
        ) : null}
        {from ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1], flexShrink: 1, minWidth: 0 }}>
            <Icon name="ArrowRight" size={11} color={theme.colors.foregroundMuted} />
            <Text style={[text(theme, "label"), { fontSize: 11, lineHeight: 14, flexShrink: 1 }]} numberOfLines={1}>
              {from}
            </Text>
          </View>
        ) : null}
      </>
    ) : undefined;
  return (
    <Card theme={theme} onPress={onPress} label={`${row.name}, ${row.role ?? "solo"}, ${row.state_text}${doing ? `, ${doing}` : ""}`} accent={colour} ring={busy ? status : undefined} dim={dim} foot={foot}>
      {isFresh(arrived) && !dim ? <Floor key={arrived} colour={colour} /> : null}
      <AgentHead theme={theme} row={row} />
      <ShineText on={row.status === "working" && !dim} colour={ink(theme, status)} style={[text(theme, "label", dim || !doing ? "foregroundMuted" : "foreground"), { lineHeight: 16, fontStyle: doing ? "normal" : "italic" }]} numberOfLines={2}>
        {doing || fallback}
      </ShineText>
      {meta ? (
        <Text style={[text(theme, "label"), { fontSize: 11, lineHeight: 14, fontVariant: ["tabular-nums"] }]} numberOfLines={1}>
          {meta}
        </Text>
      ) : null}
    </Card>
  );
}
