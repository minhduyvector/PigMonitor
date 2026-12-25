import type { PluginTheme } from "@getpaseo/plugin";
import { Text, View } from "react-native";
import type { DiffLine } from "../../shared/piggery/templates.ts";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { RADIUS, SPACING, text, tint } from "../kit/theme.ts";

const MARK = { same: " ", add: "+", remove: "-", skip: " " } as const;

export function Diff({ theme, lines }: { theme: PluginTheme; lines: readonly DiffLine[] }) {
  const { statusSuccess, statusDanger, foreground, foregroundMuted } = theme.colors;
  const ink = { same: foregroundMuted, add: foreground, remove: foreground, skip: foregroundMuted } as const;
  const wash = { same: "transparent", add: tint(statusSuccess, "24"), remove: tint(statusDanger, "24"), skip: "transparent" } as const;
  const mark = { same: foregroundMuted, add: statusSuccess, remove: statusDanger, skip: foregroundMuted } as const;
  return (
    <View style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: theme.colors.border, overflow: "hidden" }}>
      <ScrollView horizontal contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ flexGrow: 1, paddingVertical: SPACING[1.5] }}>
          {lines.map((line, i) => (
            <Text key={i} selectable accessibilityLabel={line.kind === "add" ? `added: ${line.text}` : line.kind === "remove" ? `removed: ${line.text}` : line.text} style={[text(theme, "code"), { color: ink[line.kind], backgroundColor: wash[line.kind], paddingHorizontal: SPACING[3], ...({ whiteSpace: "pre" } as object) }]}>
              <Text style={{ color: mark[line.kind] }}>{`${MARK[line.kind]} `}</Text>
              {line.kind === "skip" ? "⋯" : line.text}
            </Text>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
