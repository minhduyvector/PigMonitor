import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { hovered } from "./press.tsx";
import { ICON_SIZE, RADIUS, SPACING, text, tint } from "./theme.ts";

export type ButtonTone = "primary" | "danger";

export function Button({ theme, label, icon, tone, busy, disabled, small, quiet, grow, onPress }: { theme: PluginTheme; label: string; icon?: string; tone?: ButtonTone; busy?: boolean; disabled?: boolean; small?: boolean; quiet?: boolean; grow?: boolean; onPress: () => void }) {
  const colour = tone === "danger" ? theme.colors.statusDanger : tone === "primary" ? theme.colors.accentForeground : theme.colors.foreground;
  const edge = tint(theme.colors.foregroundMuted, "4d");
  const fill = (lit: boolean) => (tone === "primary" ? theme.colors.accent : lit ? tint(tone === "danger" ? theme.colors.statusDanger : theme.colors.foregroundMuted, "24") : "transparent");
  const off = disabled || busy;
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label} style={(state) => ({ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACING[1.5], minHeight: small ? 24 : 32, paddingHorizontal: small ? SPACING[2] + 2 : SPACING[3], borderRadius: RADIUS.md, borderWidth: 1, borderColor: quiet ? "transparent" : tone === "primary" ? theme.colors.accent : edge, backgroundColor: fill(state.pressed || hovered(state)), opacity: off ? 0.5 : state.pressed ? 0.85 : 1, flexGrow: grow ? 1 : 0 })}>
      {busy ? <ActivityIndicator size="small" color={colour} /> : icon ? <Icon name={icon} size={ICON_SIZE.sm} color={colour} /> : null}
      <Text style={[text(theme, "label"), { color: colour, fontSize: small ? 12 : 13, fontWeight: "500" }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Actions({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: SPACING[2], marginTop: SPACING[2] }}>{children}</View>;
}
