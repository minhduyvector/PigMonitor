import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, useToast } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Conversation } from "../sessions/conversations.ts";
import { basenameOf } from "../piggery/events.ts";
import type { ChatRoute } from "../../shared/chat/chat-route.ts";
import { AVATAR } from "../kit/avatar.tsx";
import type { Row } from "../../shared/piggery/view.ts";
import { Tag } from "../monitor/chart.tsx";
import { usePalette } from "../piggery/palette.tsx";
import { RoleAvatar } from "../piggery/role.tsx";
import { RunLine } from "../piggery/runs.tsx";
import { StatusMark } from "../piggery/status.tsx";
import { stateLine } from "../piggery/words.ts";
import { AnchoredMenu, type MenuItem } from "../kit/menu.tsx";
import { useCompact } from "../kit/platform.ts";
import { AVATAR_LG, ICON_SIZE, ink, SPACING, text } from "../kit/theme.ts";
import { PaseoLink, type ChatRouting } from "./chat-route.tsx";

const HEAD_STACK_BELOW = 560;
const COMPACT_HEAD_HEIGHT = 44;

function SessionMenu({ theme, name, items }: { theme: PluginTheme; name: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <AnchoredMenu theme={theme} open={open} label={`${name} menu`} items={items} drop="down-left" onClose={() => setOpen(false)}>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Session menu" hitSlop={SPACING[2]} style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }}>
        <Icon name="Ellipsis" size={ICON_SIZE.md} color={theme.colors.foregroundMuted} />
      </Pressable>
    </AnchoredMenu>
  );
}

function sessionItems(theme: PluginTheme, item: Conversation, route: ChatRoute, chat: ChatRouting, writable: boolean, onInfo: () => void, toast: ReturnType<typeof useToast>): MenuItem[] {
  const resume = async () => {
    const failed = await chat.resume(item.row.id);
    if (failed) toast.error(failed);
  };
  const muted = theme.colors.foregroundMuted;
  const items: MenuItem[] = [{ id: "details", label: "Session details", icon: <Icon name="Info" size={ICON_SIZE.md} color={muted} />, onSelect: onInfo }];
  if (route.kind === "open" && chat.canOpen) items.push({ id: "open", label: "Open in Paseo", icon: <Icon name="ExternalLink" size={ICON_SIZE.md} color={muted} />, onSelect: () => chat.open(route.agentId) });
  if (route.kind === "resume" && writable) items.push({ id: "resume", label: "Resume in Paseo", icon: <Icon name="Import" size={ICON_SIZE.md} color={muted} />, onSelect: () => void resume() });
  return items;
}

function State({ theme, row }: { theme: PluginTheme; row: Row }) {
  const palette = usePalette(theme);
  const quiet = row.dim === true || row.status === "idle";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5], flexShrink: 0 }}>
      <StatusMark theme={theme} status={row.status} dim={row.dim} size={6} />
      <Text style={[text(theme, "label"), { color: quiet ? theme.colors.foregroundMuted : ink(theme, palette[row.status]), fontVariant: ["tabular-nums"] }]} numberOfLines={1}>
        {stateLine(row)}
      </Text>
    </View>
  );
}

function CompactChatHead({ theme, item, route, chat, writable, steps, onBack, onInfo }: { theme: PluginTheme; item: Conversation; route: ChatRoute; chat: ChatRouting; writable: boolean; steps: MenuItem[]; onBack?: () => void; onInfo: () => void }) {
  const toast = useToast();
  const { row } = item;
  const place = item.teamName ?? basenameOf(item.dir.path);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], minHeight: COMPACT_HEAD_HEIGHT, paddingLeft: onBack ? SPACING[1] : SPACING[3], paddingRight: SPACING[2], borderBottomWidth: 1, borderBottomColor: theme.colors.border, backgroundColor: theme.colors.surface0 }}>
      {onBack ? (
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to sessions" hitSlop={SPACING[2]} style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }}>
          <Icon name="ChevronLeft" size={ICON_SIZE.md} color={theme.colors.foreground} />
        </Pressable>
      ) : null}
      <RoleAvatar theme={theme} name={row.name} role={row.role} id={row.id} size={AVATAR} dim={row.dim} />
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: SPACING[1.5], overflow: "hidden" }} accessibilityLabel={`${row.name}, ${stateLine(row)}, in ${place}`}>
        <Text style={[text(theme, "rowTitle"), { fontWeight: "600", flexShrink: 0, maxWidth: "55%" }]} numberOfLines={1}>
          {row.name}
        </Text>
        <Text style={[text(theme, "label"), { flexShrink: 1, minWidth: 0 }]} numberOfLines={1}>
          {`${row.role ?? "solo"} in ${place}`}
        </Text>
        <View style={{ flex: 1 }} />
        <State theme={theme} row={row} />
      </View>
      <SessionMenu theme={theme} name={row.name} items={[...sessionItems(theme, item, route, chat, writable, onInfo, toast), ...steps]} />
    </View>
  );
}

export function ChatHead({ theme, item, route, chat, writable, steps, onBack, onInfo }: { theme: PluginTheme; item: Conversation; route: ChatRoute; chat: ChatRouting; writable: boolean; steps: MenuItem[]; onBack?: () => void; onInfo: () => void }) {
  const compactFormFactor = useCompact();
  const [width, setWidth] = useState(0);
  if (compactFormFactor) return <CompactChatHead theme={theme} item={item} route={route} chat={chat} writable={writable} steps={steps} onBack={onBack} onInfo={onInfo} />;
  const stacked = width > 0 && width < HEAD_STACK_BELOW;
  const link = <PaseoLink theme={theme} id={item.row.id} route={route} chat={chat} writable={writable} />;
  const { row } = item;
  const used = [row.ctx ? `${row.ctx} context` : undefined, row.turns ? `${row.turns} turns` : undefined].filter(Boolean).join(", ");
  const project = basenameOf(item.dir.path);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ zIndex: 1, borderBottomWidth: 1, borderBottomColor: theme.colors.border, backgroundColor: theme.colors.surface0 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5], paddingHorizontal: SPACING[3], paddingTop: SPACING[2], overflow: "hidden" }} accessibilityLabel={`In project ${project}${item.teamName ? `, team ${item.teamName}` : ""}`}>
      <Text style={[text(theme, "label"), { color: theme.colors.foreground, fontWeight: "600", flexShrink: 0 }]} numberOfLines={1}>
        {project}
      </Text>
      <Text style={[text(theme, "label"), { flexShrink: 1, minWidth: 0 }]} numberOfLines={1} ellipsizeMode="head">
        {item.dir.label}
      </Text>
      {item.teamName ? (
        <>
          <Icon name="ChevronRight" size={11} color={theme.colors.foregroundMuted} />
          <Text style={[text(theme, "label"), { color: theme.colors.foreground, fontWeight: "600", flexShrink: 0 }]} numberOfLines={1}>
            {item.teamName}
          </Text>
          {item.template ? <Tag theme={theme} label={item.template} /> : null}
        </>
      ) : (
        <>
          <Icon name="ChevronRight" size={11} color={theme.colors.foregroundMuted} />
          <Text style={text(theme, "label")}>solo session</Text>
        </>
      )}
    </View>
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[3], paddingHorizontal: SPACING[3], paddingVertical: SPACING[2], minHeight: 56 }}>
      {onBack ? (
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to sessions" hitSlop={SPACING[2]} style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }}>
          <Icon name="ChevronLeft" size={ICON_SIZE.md} color={theme.colors.foreground} />
        </Pressable>
      ) : null}
      <RoleAvatar theme={theme} name={row.name} role={row.role} id={row.id} size={AVATAR_LG} dim={row.dim} />
      <View style={{ flex: 1, minWidth: 0, gap: SPACING[0.5] }}>
        <View style={{ flexDirection: "row", flexWrap: stacked ? "wrap" : "nowrap", alignItems: "center", columnGap: SPACING[2], rowGap: SPACING[0.5] }}>
          <Text style={[text(theme, "rowTitle"), { fontWeight: "600", flexShrink: 1 }]} numberOfLines={1}>
            {row.name}
          </Text>
          <Text style={text(theme, "label")}>{row.role ?? "solo"}</Text>
          {row.gate ? <Icon name="DoorOpen" size={12} color={theme.colors.foregroundMuted} /> : null}
          <State theme={theme} row={row} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], minWidth: 0 }}>
          <RunLine theme={theme} row={row} />
          <Text style={[text(theme, "mono"), { flexShrink: 2, minWidth: 0 }]} numberOfLines={1}>
            {used || (row.harness || row.model ? "" : item.preview)}
          </Text>
        </View>
        {stacked ? <View style={{ flexDirection: "row", marginTop: SPACING[0.5] }}>{link}</View> : null}
      </View>
      {stacked ? null : link}
      {steps.length > 0 ? <SessionMenu theme={theme} name={row.name} items={steps} /> : null}
      <Pressable onPress={onInfo} accessibilityRole="button" accessibilityLabel="About this session" hitSlop={SPACING[2]} style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }}>
        <Icon name="Info" size={ICON_SIZE.md} color={theme.colors.foregroundMuted} />
      </Pressable>
    </View>
    </View>
  );
}
