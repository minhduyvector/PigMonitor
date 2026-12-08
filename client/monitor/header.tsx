import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/react-native";
import { useState } from "react";
import { Text, View } from "react-native";
import { headlineOf, readAgo } from "../piggery/events.ts";
import type { ColourKey } from "../../shared/piggery/palette.ts";
import { tileWidth } from "./tiles.ts";
import type { Daemon, Summary } from "../../shared/piggery/view.ts";
import { cardSurfaces, DOT, RADIUS, SPACING, text, tint } from "../kit/theme.ts";
import { usePalette } from "../piggery/palette.tsx";
import { GRACE_MS, pollEvery } from "../kit/poll.ts";

type Colour = keyof PluginTheme["colors"];

type StatKey = "waiting" | "working" | "idle" | "unacked" | "held" | "teams";

const STATS: { key: StatKey; label: string; colour: ColourKey; icon?: string; always?: boolean }[] = [
  { key: "waiting", label: "need you", colour: "waiting" },
  { key: "working", label: "working", colour: "working" },
  { key: "idle", label: "idle", colour: "idle" },
  { key: "unacked", label: "unread mail", colour: "mail", icon: "Mail" },
  { key: "held", label: "held mail", colour: "mailHeld", icon: "Inbox" },
  { key: "teams", label: "teams", colour: "team", icon: "Users", always: true },
];

const HEADLINE_COLOUR: Record<"warning" | "success" | "muted", Colour> = { warning: "statusWarning", success: "foreground", muted: "foregroundMuted" };

const TILE_MIN = 88;
const TILE_MAX = 220;

// TavrixUI's Stat Card: a quiet card, the label on top and the number under it; only the mark and the number carry the colour.
function StatTile({ theme, n, label, colour: c, icon, width }: { theme: PluginTheme; n: number; label: string; colour: string; icon?: string; width: number | undefined }) {
  const lit = n > 0;
  const surfaces = cardSurfaces(theme);
  return (
    <View accessibilityLabel={`${n} ${label}`} style={{ width, minWidth: width === undefined ? TILE_MIN : undefined, paddingHorizontal: SPACING[3], paddingTop: 10, paddingBottom: SPACING[3], borderRadius: RADIUS.lg + 2, borderWidth: 1, borderColor: surfaces.edge, backgroundColor: surfaces.face, gap: SPACING[1] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>
        {icon ? <Icon name={icon} size={13} color={lit ? c : theme.colors.foregroundMuted} /> : <View style={{ width: DOT - 2, height: DOT - 2, borderRadius: DOT, backgroundColor: lit ? c : tint(theme.colors.foregroundMuted, "88") }} />}
        <Text style={[text(theme, "label"), { flexShrink: 1 }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text style={[text(theme, "stat"), { color: lit ? c : theme.colors.foreground, fontSize: 24, lineHeight: 30, fontWeight: "500", letterSpacing: -0.24, fontVariant: ["tabular-nums"] }]}>{n}</Text>
    </View>
  );
}

export function Header({ theme, summary, daemon, at, now }: { theme: PluginTheme; summary: Summary; daemon: Daemon | undefined; at: number | null; now: number }) {
  const [rowW, setRowW] = useState(0);
  const palette = usePalette(theme);
  const count = (key: StatKey) => summary[key] ?? 0;
  const stats = STATS.filter((s) => s.always || count(s.key) > 0);
  const tileW = rowW > 0 ? tileWidth(rowW, stats.length, TILE_MIN, TILE_MAX, SPACING[2]) : undefined;
  const fresh = at !== null && now - at <= pollEvery(count("working") + count("waiting") > 0) + GRACE_MS;
  const note = daemon?.version_mismatch ? daemon.version_notes?.[0] : undefined;
  const headline = headlineOf(summary);
  const line = [at !== null && `updated ${readAgo(Math.max(0, Math.round((now - at) / 1000)))}`, daemon && `daemon up ${daemon.age}`].filter(Boolean).join(" · ");
  return (
    <View style={{ gap: SPACING[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: SPACING[3] }}>
        <Text accessibilityRole="header" style={[text(theme, "detailTitle", HEADLINE_COLOUR[headline.tone]), { fontSize: 20, lineHeight: 26, fontWeight: "600", flexShrink: 1 }]}>
          {headline.text}
        </Text>
        <View style={{ flex: 1 }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>
          {at !== null ? <View accessibilityLabel={fresh ? "up to date" : "overdue"} style={{ width: DOT, height: DOT, borderRadius: DOT, backgroundColor: fresh ? theme.colors.statusSuccess : theme.colors.statusWarning }} /> : null}
          <Text style={text(theme, "label")} numberOfLines={1}>
            {line}
            {note ? <Text style={text(theme, "label", "statusWarning")}>{` · ${note}`}</Text> : null}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING[2] }} onLayout={(e) => setRowW(e.nativeEvent.layout.width)}>
        {stats.map((s) => (
          <StatTile key={s.key} theme={theme} n={count(s.key)} label={s.label} colour={palette[s.colour]} icon={s.icon} width={tileW} />
        ))}
      </View>
      {daemon?.outdated ? <Text style={text(theme, "label", "statusWarning")}>{daemon.outdated}</Text> : null}
    </View>
  );
}
