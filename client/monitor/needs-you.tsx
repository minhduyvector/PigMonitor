import type { PluginTheme } from "@getpaseo/plugin";
import { Text, View } from "react-native";
import { askOf } from "../../shared/chat/asks.ts";
import type { Row, View as PigView } from "../../shared/piggery/view.ts";
import { useLiveAgent } from "../chat/agent-live.ts";
import { useChatRouting, type Navigation } from "../chat/chat-route.tsx";
import { Button } from "../kit/button.tsx";
import { PressRow } from "../kit/press.tsx";
import { mix, SPACING, text } from "../kit/theme.ts";
import { usePalette } from "../piggery/palette.tsx";
import { StatusMark } from "../piggery/status.tsx";

function WaitingRow({ theme, row, team, agentId, narrow, onOpen, onSession }: { theme: PluginTheme; row: Row; team: string; agentId: string | null; narrow: boolean; onOpen: () => void; onSession: () => void }) {
  const { agent } = useLiveAgent(agentId);
  const ask = askOf(agent?.pendingPermissions?.[0]);
  const waiting = row.since ? `waiting ${row.since}` : "waiting";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[3], paddingHorizontal: narrow ? SPACING[4] : SPACING[4] + 4, paddingVertical: SPACING[2] }}>
      <PressRow theme={theme} onPress={onOpen} label={`${row.name} needs you`} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: SPACING[2] }}>
        <StatusMark theme={theme} status="waiting" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={text(theme, "rowTitle")} numberOfLines={narrow ? 2 : 1}>
            <Text style={{ fontWeight: "600" }}>{row.name}</Text>
            {narrow ? null : <Text style={{ color: theme.colors.foregroundMuted }}>{`  ${row.role ?? "solo"}${team ? ` in ${team}` : ""}`}</Text>}
            {`  ${ask?.verb ?? "is waiting for you"} `}
            {ask?.what ? <Text style={text(theme, "code")}>{ask.what}</Text> : null}
            {narrow ? null : <Text style={{ color: theme.colors.foregroundMuted }}>{`  ${waiting}`}</Text>}
          </Text>
          {narrow ? <Text style={text(theme, "label")}>{`${row.role ?? "solo"}${team ? ` in ${team}` : ""}, ${waiting}`}</Text> : null}
        </View>
      </PressRow>
      <Button theme={theme} label="Open session" onPress={onSession} />
    </View>
  );
}

// Who waits for a person, above everything else. What they wait for is only known of an agent open in Paseo.
export function NeedsYou({ theme, view, rows, narrow, navigation, serverId, onOpen, onSession }: { theme: PluginTheme; view: PigView; rows: Row[]; narrow: boolean; navigation?: Navigation; serverId?: string; onOpen: (id: string) => void; onSession: (id: string) => void }) {
  const palette = usePalette(theme);
  const chat = useChatRouting(rows.map((r) => r.id), "", navigation, serverId);
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: mix(theme.colors.surface0, palette.waiting, 0.08), borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
      {rows.map((row) => {
        const route = chat.routeOf(row.id);
        return <WaitingRow key={row.id} theme={theme} row={row} team={view.tabs.find((t) => t.key !== "" && t.key === row.team)?.label ?? ""} agentId={route.kind === "open" ? route.agentId : null} narrow={narrow} onOpen={() => onOpen(row.id)} onSession={() => onSession(row.id)} />;
      })}
    </View>
  );
}
