import type { PluginTheme } from "@getpaseo/plugin";
import { createContext, useContext } from "react";
import { Text, View } from "react-native";
import type { Run, Runs } from "../../shared/piggery/runs.ts";
import type { Row } from "../../shared/piggery/view.ts";
import { ThinkingMeter } from "../kit/thinking.tsx";
import { SPACING, text } from "../kit/theme.ts";
import { modelWord } from "./words.ts";

export const RunsContext = createContext<Runs>({});

export function useRun(id: string): Run {
  return useContext(RunsContext)[id] ?? {};
}

// What an agent runs on, on one line: harness, model, and how hard it thinks as bars.
export function RunLine({ theme, row, dim }: { theme: PluginTheme; row: Row; dim?: boolean }) {
  const run = useRun(row.id);
  const model = modelWord(row.model) || modelWord(run.model);
  const harness = row.harness ?? "";
  if (!harness && !model) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5], minWidth: 0, flexShrink: 1 }}>
      <Text style={[text(theme, "mono"), { flexShrink: 1, minWidth: 0 }]} numberOfLines={1}>
        {harness}
        {model ? <Text style={{ color: dim ? theme.colors.foregroundMuted : theme.colors.foreground }}>{`${harness ? " " : ""}${model}`}</Text> : null}
      </Text>
      {run.thinking ? <ThinkingMeter theme={theme} level={run.thinking} height={10} colour={dim ? theme.colors.foregroundMuted : undefined} /> : null}
    </View>
  );
}
