import type { PluginTheme } from "@getpaseo/plugin";
import { Pressable, Text } from "react-native";
import { hovered } from "./press.tsx";
import { cardSurfaces, RADIUS, SPACING, text } from "./theme.ts";

export function Chip({ theme, label, count, on, onPress }: { theme: PluginTheme; label: string; count?: number; on: boolean; onPress: () => void }) {
  const surfaces = cardSurfaces(theme);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={(state) => ({ flexDirection: "row", alignItems: "center", gap: SPACING[1.5], paddingHorizontal: SPACING[2], paddingVertical: SPACING[1], borderRadius: RADIUS.md, borderWidth: 1, borderColor: on ? surfaces.edge : theme.colors.border, backgroundColor: on ? surfaces.face : state.pressed || hovered(state) ? surfaces.fill : "transparent" })}
    >
      <Text style={[text(theme, "label", on ? "foreground" : "foregroundMuted"), { fontWeight: on ? "500" : "400" }]} numberOfLines={1}>
        {label}
      </Text>
      {count === undefined ? null : <Text style={[text(theme, "label"), { fontVariant: ["tabular-nums"] }]}>{count}</Text>}
    </Pressable>
  );
}
