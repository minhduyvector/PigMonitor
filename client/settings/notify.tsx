import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import type { AlertKind } from "../../shared/piggery/alerts.ts";
import { alertSettings, notifyStatus } from "../../shared/rpc.ts";
import { Segment } from "../kit/field.tsx";
import { QUIET_MS, usePoll } from "../kit/poll.ts";
import { SectionTitle } from "../kit/section.tsx";
import { SPACING, text } from "../kit/theme.ts";

const KINDS: { kind: AlertKind; label: string; hint: string }[] = [
  { kind: "waiting", label: "An agent needs you", hint: "It asks for permission or for an answer. Paseo tells you itself about agents open in Paseo, so those are left to it." },
  { kind: "stalled", label: "A team stands still", hint: "Nobody has worked for ten minutes and someone has not handed back its task. PigMonitor mails the team's gate first, and tells you when that moved nothing." },
  { kind: "failed", label: "Something broke", hint: "A gate's turn on team mail failed, or a team lost its gate." },
  { kind: "settled", label: "A team is done", hint: "Nobody works and no mail waits." },
  { kind: "reply", label: "A gate answered", hint: "Its answer to team mail is in its session." },
];

const ON_OFF: { id: "on" | "off"; label: string }[] = [
  { id: "on", label: "On" },
  { id: "off", label: "Off" },
];

function useHooksSet(): boolean {
  const call = useRpc(notifyStatus);
  const { value } = usePoll(
    async () => {
      const r = await call({});
      return r.ok ? { ok: true as const, value: r.set } : r;
    },
    "notify",
    () => QUIET_MS,
  );
  return value === true;
}

export function AlertSettings({ theme }: { theme: PluginTheme }) {
  const state = useSettings(alertSettings);
  const toast = useToast();
  const hooksSet = useHooksSet();
  return (
    <View style={{ gap: SPACING[3] }}>
      <View style={{ marginHorizontal: -SPACING[4] }}>
        <SectionTitle theme={theme} icon="Bell" title="Notifications" />
      </View>
      {hooksSet ? <Text style={text(theme, "meta")}>piggery has notify hooks of its own (piggery setup notify), and they already tell you the last three. PigMonitor leaves those to them.</Text> : null}
      {state.status !== "ready" ? (
        <Text style={text(theme, "meta", state.status === "loading" ? "foregroundMuted" : "statusDanger")}>{state.status === "loading" ? "Loading…" : state.error}</Text>
      ) : (
        KINDS.map(({ kind, label, hint }) => {
          const left = hooksSet && kind !== "waiting" && kind !== "stalled";
          return (
            <View key={kind} style={{ flexDirection: "row", alignItems: "center", gap: SPACING[3], opacity: left ? 0.6 : 1 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={text(theme, "rowTitle")}>{label}</Text>
                <Text style={text(theme, "meta")}>{hint}</Text>
              </View>
              <Segment
                theme={theme}
                label={label}
                options={ON_OFF.map((o) => ({ ...o, disabled: left }))}
                value={state.values[kind] ? "on" : "off"}
                onPick={(id) => (id === "on") !== state.values[kind] && void state.save({ ...state.values, [kind]: id === "on" }, state.revision).then((saved) => !saved && toast.error("Could not save the notifications. Try again."))}
              />
            </View>
          );
        })
      )}
    </View>
  );
}
