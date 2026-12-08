import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/react-native";
import type { ReactNode } from "react";
import { Pressable, Text, View, type PressableStateCallbackType, type StyleProp, type ViewStyle } from "react-native";
import { hovered } from "./press.tsx";
import { CARD_RADIUS, cardSurfaces, ICON_SIZE, RADIUS, SPACING, text, tint } from "./theme.ts";

const TRAY_PAD = 3;

// The one card of the plugin, after TavrixUI's Card and Agent Crew: a raised face on a recessed tray. What goes under the face (`foot`) sits on the tray.
// `ring` colours the edge (an agent at work, one that waits), `accent` is the edge on hover and press.
export function Card({ theme, children, foot, ring, accent, dim, onPress, label, faceStyle, style }: { theme: PluginTheme; children: ReactNode; foot?: ReactNode; ring?: string; accent?: string; dim?: boolean; onPress?: () => void; label?: string; faceStyle?: StyleProp<ViewStyle>; style?: StyleProp<ViewStyle> }) {
  const surfaces = cardSurfaces(theme);
  const tray = (state: PressableStateCallbackType | null): ViewStyle => ({
    borderRadius: CARD_RADIUS,
    padding: TRAY_PAD,
    paddingBottom: foot ? TRAY_PAD + 2 : TRAY_PAD,
    borderWidth: 1,
    borderColor: state && (hovered(state) || state.pressed) ? tint(accent ?? theme.colors.foregroundMuted, "88") : ring ? tint(ring, "55") : surfaces.edge,
    backgroundColor: surfaces.tray,
    opacity: dim ? 0.7 : state?.pressed ? 0.9 : 1,
  });
  const body = (
    <>
      <View style={[{ borderRadius: CARD_RADIUS - TRAY_PAD, borderWidth: 1, borderColor: surfaces.edge, backgroundColor: surfaces.face, padding: SPACING[2], gap: SPACING[1.5], overflow: "hidden" }, faceStyle]}>{children}</View>
      {foot ? <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], minHeight: 18, marginHorizontal: SPACING[1.5], paddingTop: 2 }}>{foot}</View> : null}
    </>
  );
  if (!onPress) return <View style={[tray(null), style]}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={(state) => [tray(state), style]}>
      {body}
    </Pressable>
  );
}

// A small rounded tile for an icon, like the marks on TavrixUI's cards.
export function IconTile({ theme, icon, colour, size = 28 }: { theme: PluginTheme; icon: string; colour?: string; size?: number }) {
  const c = colour ?? theme.colors.foregroundMuted;
  return (
    <View style={{ width: size, height: size, borderRadius: RADIUS.md + 1, alignItems: "center", justifyContent: "center", backgroundColor: colour ? tint(colour, "1f") : cardSurfaces(theme).fill }}>
      <Icon name={icon} size={ICON_SIZE.sm} color={c} />
    </View>
  );
}

// A card that leads somewhere: icon tile, title and a quiet line, chevron.
export function LinkCard({ theme, icon, title, sub, onPress }: { theme: PluginTheme; icon: string; title: string; sub?: string; onPress: () => void }) {
  return (
    <Card theme={theme} onPress={onPress} label={title} faceStyle={{ flexDirection: "row", alignItems: "center", gap: SPACING[3], paddingVertical: 10 }}>
      <IconTile theme={theme} icon={icon} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[text(theme, "rowTitle"), { fontWeight: "500" }]} numberOfLines={1}>
          {title}
        </Text>
        {sub ? (
          <Text style={text(theme, "label")} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      <Icon name="ChevronRight" size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />
    </Card>
  );
}

// Quiet label over its card, like TavrixUI's section headers.
export function CardLabel({ theme, icon, title, right }: { theme: PluginTheme; icon?: string; title: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5], paddingHorizontal: SPACING[1], marginBottom: SPACING[1.5] }}>
      {icon ? <Icon name={icon} size={12} color={theme.colors.foregroundMuted} /> : null}
      <Text accessibilityRole="header" style={[text(theme, "label"), { fontSize: 11, lineHeight: 14, fontWeight: "500", letterSpacing: 0.6, textTransform: "uppercase", flex: 1 }]} numberOfLines={1}>
        {title}
      </Text>
      {right}
    </View>
  );
}
