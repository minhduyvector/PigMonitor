import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/react-native";
import { Pressable, Text, View } from "react-native";
import { ink, RADIUS, SPACING, text, tint } from "./theme.ts";

export const BADGE_HEIGHT = 20;

// TavrixUI's Badge: a soft tone carries the colour, no border; a leading mark sits closer to the edge.
export function Pill({ theme, label, colour, icon, filled, mono, onPress }: { theme: PluginTheme; label: string; colour?: string; icon?: string; filled?: boolean; mono?: boolean; onPress?: () => void }) {
  const c = colour ?? theme.colors.foregroundMuted;
  const body = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1], paddingLeft: icon ? 5 : 7, paddingRight: 7, height: BADGE_HEIGHT, borderRadius: RADIUS.sm, backgroundColor: filled ? tint(c, "24") : tint(theme.colors.foregroundMuted, "1f") }}>
      {icon ? <Icon name={icon} size={12} color={ink(theme, c)} /> : null}
      <Text style={[mono ? text(theme, "code") : text(theme, "label"), { color: ink(theme, c), lineHeight: 16, fontWeight: "500" }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={SPACING[1]}>
      {body}
    </Pressable>
  );
}
