import type { PluginTheme } from "@getpaseo/plugin";
import { View } from "react-native";
import { ALL_LEVELS } from "../../shared/piggery/templates.ts";
import { tint } from "./theme.ts";

const BARS = ALL_LEVELS.length - 1;

// How hard an agent thinks, as rising bars: none lit is off, all lit is max. An unknown level lights nothing.
export function ThinkingMeter({ theme, level, height = 12, colour }: { theme: PluginTheme; level: string | undefined; height?: number; colour?: string }) {
  const lit = (ALL_LEVELS as readonly string[]).indexOf(level ?? "");
  return (
    <View accessibilityLabel={level ? `thinking ${level}` : "thinking not set"} style={{ flexDirection: "row", alignItems: "flex-end", gap: 1.5, height }}>
      {Array.from({ length: BARS }, (_, i) => (
        <View key={i} style={{ width: 2.5, height: Math.round(height * (0.35 + (0.65 * (i + 1)) / BARS)), borderRadius: 1, backgroundColor: i < lit ? (colour ?? theme.colors.foreground) : tint(theme.colors.foregroundMuted, "44") }} />
      ))}
    </View>
  );
}
