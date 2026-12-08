import type { PluginTheme } from "@getpaseo/plugin";
import { Pressable, Text, View, type PressableStateCallbackType } from "react-native";
import { hovered } from "./press.tsx";
import { cardSurfaces, RADIUS, SEGMENT, SPACING, text } from "./theme.ts";

// TavrixUI's Segmented Control: a soft track, the chosen option a small raised card on it.
export function TabBar<T extends string>({ theme, tabs, active, onPick }: { theme: PluginTheme; tabs: { id: T; label: string; count?: number }[]; active: T; onPick: (id: T) => void }) {
  const surfaces = cardSurfaces(theme);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: SPACING[0.5], minHeight: SEGMENT.height, padding: SEGMENT.inset, borderRadius: RADIUS.lg, backgroundColor: surfaces.fill }}>
      {tabs.map((tab) => {
        const on = tab.id === active;
        const style = (state: PressableStateCallbackType) => {
          return {
            minHeight: SEGMENT.height - SEGMENT.inset * 2,
            justifyContent: "center" as const,
            paddingHorizontal: SEGMENT.paddingX + 2,
            borderRadius: RADIUS.md,
            borderWidth: 1,
            borderColor: on ? surfaces.edge : "transparent",
            backgroundColor: on ? surfaces.face : state.pressed || hovered(state) ? surfaces.fill : "transparent",
          };
        };
        return (
          <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onPick(tab.id)} style={style}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>
              <Text style={[text(theme, "meta", on ? "foreground" : "foregroundMuted"), { fontWeight: "500" }]}>{tab.label}</Text>
              {tab.count === undefined ? null : <Text style={[text(theme, "label"), { fontVariant: ["tabular-nums"] }]}>{tab.count}</Text>}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
