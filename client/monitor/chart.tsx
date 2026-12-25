import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import { piecesIn, uncoveredIn, type Piece, type Segment } from "../../shared/piggery/segments.ts";
import { clockText, type Row, type Status, type Tone } from "../../shared/piggery/view.ts";
import { PressRow } from "../kit/press.tsx";
import { accentInk, ICON_SIZE, ink, mix, onColour, RADIUS, SPACING, text, tint } from "../kit/theme.ts";
import { usePalette, type Palette } from "../piggery/palette.tsx";
import { RunLine } from "../piggery/runs.tsx";
import { StatusMark } from "../piggery/status.tsx";
import { doingOf, stateLine, workingWords } from "../piggery/words.ts";
import { keptAxisSteps, localTicks } from "./axis.ts";
import type { Group, Member } from "./groups.ts";
import { currentBar, eventTicks, exitMark, pieceBoxes, xOf, type Scale } from "./track-geometry.ts";

export interface Mark {
  t: number;
  tone: Tone;
}

export const WINDOWS: { label: string; ms: number; tick: number }[] = [
  { label: "30m", ms: 30 * 60_000, tick: 5 * 60_000 },
  { label: "2h", ms: 2 * 3_600_000, tick: 15 * 60_000 },
  { label: "6h", ms: 6 * 3_600_000, tick: 60 * 60_000 },
  { label: "24h", ms: 24 * 3_600_000, tick: 4 * 3_600_000 },
];

const LABEL_W = 292;
const LABEL_W_SMALL = 232;
const NOW_PAD = 18;
const AXIS_H = 28;
const HEAD_H = 36;
const ROW_H = 48;
const BAR_H = 22;
const LINE_H = 2;
const INDENT = 18;
const EDGE = SPACING[4] + 4;
const WORDS_MIN = 56;

// Work that is over is the same colour as work now, sunk into the background.
export function pastFill(theme: PluginTheme, palette: Palette, status: Status): string {
  return mix(theme.colors.surface0, palette[status], 0.34);
}

export function idleLine(theme: PluginTheme): string {
  return tint(theme.colors.foregroundMuted, "55");
}

function Axis({ theme, scale, tick }: { theme: PluginTheme; scale: Scale; tick: number }) {
  const [widths, setWidths] = useState<Record<string, number>>({});
  const ticks = localTicks(scale.start, scale.now, tick).map(({ t, step }) => ({ t, step, x: xOf(scale, t), label: clockText(t, scale.now) }));
  const measured = ticks.flatMap((m) => (widths[m.label] === undefined ? [] : [{ step: m.step, x: m.x - widths[m.label] / 2, width: widths[m.label] }]));
  const kept = new Set(keptAxisSteps(measured, scale.width, SPACING[3]));
  const measure = (label: string, width: number) => setWidths((all) => (all[label] === width ? all : { ...all, [label]: width }));
  return (
    <>
      {ticks.map((m) => (
        <View key={m.t} style={{ position: "absolute", left: m.x - 80, width: 160, top: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
          <Text onLayout={(e) => measure(m.label, e.nativeEvent.layout.width)} numberOfLines={1} aria-hidden={!kept.has(m.step)} style={[text(theme, "mono"), { opacity: kept.has(m.step) ? 1 : 0 }]}>
            {m.label}
          </Text>
        </View>
      ))}
    </>
  );
}

// What an agent did on its line: a quiet line while it is idle, bars for work, the live bar solid and named after its task.
function Track({ theme, member, segments, scale, marks }: { theme: PluginTheme; member: Member; segments: Segment[]; scale: Scale; marks: Mark[] }) {
  const palette = usePalette(theme);
  const { row } = member;
  const x = (t: number) => xOf(scale, t);
  const born = row.created_at ?? scale.start;
  const since = row.state_since ?? born;
  const gone = row.status === "gone";
  const live = row.status === "working" || row.status === "waiting";
  const bar = currentBar(scale, since);
  const exit = exitMark(scale, since);
  const pieces = piecesIn(segments, scale.start, Math.min(since, scale.now), scale.now).filter((p) => p.state !== "idle");
  const boxes = pieceBoxes(pieces, x, gone ? exit.x : bar.left);
  const lines = uncoveredIn(Math.max(born, scale.start), gone ? since : scale.now, live ? [...pieces, { start: since, end: scale.now }] : pieces);
  const top = (ROW_H - BAR_H) / 2;
  const colour = palette[row.status];
  const words = row.status === "waiting" ? stateLine(row) : doingOf(member.detail?.task) || stateLine(row);
  return (
    <View pointerEvents="none" style={{ flex: 1, opacity: row.dim && !gone ? 0.6 : 1 }}>
      {lines.map((line) => (
        <View key={line.start} style={{ position: "absolute", left: x(line.start), width: Math.max(1, x(line.end) - x(line.start)), top: (ROW_H - LINE_H) / 2, height: LINE_H, backgroundColor: idleLine(theme) }} />
      ))}
      {pieces.map((piece: Piece, i) => (
        <View key={piece.start} style={{ position: "absolute", left: boxes[i].left, width: boxes[i].width, top, height: BAR_H, borderRadius: 3, backgroundColor: pastFill(theme, palette, piece.state) }} />
      ))}
      {live ? (
        <View style={{ position: "absolute", left: bar.left, width: bar.width, top, height: BAR_H, borderRadius: 3, backgroundColor: colour, justifyContent: "center", overflow: "hidden", paddingHorizontal: bar.width >= WORDS_MIN ? SPACING[2] : 0 }}>
          {bar.width >= WORDS_MIN ? (
            <Text style={[text(theme, "label"), { color: onColour(colour), fontWeight: "500" }]} numberOfLines={1}>
              {words}
            </Text>
          ) : null}
        </View>
      ) : null}
      {gone && since >= scale.start ? (
        <>
          <View style={{ position: "absolute", left: exit.x, top: top + 2, width: 2, height: BAR_H - 4, backgroundColor: colour }} />
          <Text style={[text(theme, "label"), { position: "absolute", top: (ROW_H - 16) / 2, color: ink(theme, colour) }, exit.labelSide === "right" ? { left: exit.x + SPACING[2] + 2 } : { right: scale.width - exit.x + SPACING[2] }]} numberOfLines={1}>
            {`exited ${clockText(since, scale.now)}`}
          </Text>
        </>
      ) : null}
      {eventTicks(marks, x).map((mark) => (
        <View key={mark.x} style={{ position: "absolute", left: mark.x - 1, top: 4, width: 2, height: 6, backgroundColor: mark.tone === "danger" ? palette.gone : mark.tone === "warning" ? palette.waiting : theme.colors.foregroundMuted }} />
      ))}
    </View>
  );
}

function Who({ theme, row }: { theme: PluginTheme; row: Row }) {
  const gone = row.status === "gone";
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>
        <Text style={[text(theme, "rowTitle", gone ? "foregroundMuted" : "foreground"), { fontSize: 13, lineHeight: 18, fontWeight: "600", flexShrink: 1 }]} numberOfLines={1}>
          {row.name}
        </Text>
        <Text style={[text(theme, "meta"), { fontSize: 13, lineHeight: 18, flexShrink: 4 }]} numberOfLines={1}>
          {row.role ?? "solo"}
        </Text>
        <View style={{ flex: 1 }} />
        {row.unacked > 0 ? <Unread theme={theme} count={row.unacked} /> : null}
      </View>
      <RunLine theme={theme} row={row} dim={gone} />
    </View>
  );
}

export function Unread({ theme, count }: { theme: PluginTheme; count: number }) {
  const colour = usePalette(theme).mail;
  return (
    <View accessibilityLabel={`${count} unread`} style={{ flexDirection: "row", alignItems: "center", gap: 3, flexShrink: 0 }}>
      <Icon name="Mail" size={12} color={colour} />
      <Text style={[text(theme, "mono"), { color: colour, fontVariant: ["tabular-nums"] }]}>{count}</Text>
    </View>
  );
}

export function Tag({ theme, label }: { theme: PluginTheme; label: string }) {
  return (
    <View style={{ borderRadius: 4, borderWidth: 1, borderColor: tint(theme.colors.foregroundMuted, "55"), paddingHorizontal: 5, flexShrink: 0 }}>
      <Text style={[text(theme, "label"), { fontSize: 11, lineHeight: 15 }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function LaneHead({ theme, group, open, onToggle, onInfo, padding = EDGE }: { theme: PluginTheme; group: Group; open: boolean; onToggle: () => void; onInfo?: () => void; padding?: number }) {
  const words = workingWords(group.members.map((m) => m.row));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", height: HEAD_H, borderTopWidth: 1, borderTopColor: theme.colors.border, backgroundColor: tint(theme.colors.foregroundMuted, "12") }}>
      <PressRow theme={theme} onPress={onInfo ?? onToggle} label={onInfo ? `About ${group.title}` : `${open ? "Fold" : "Unfold"} ${group.title}`} style={{ flex: 1, minWidth: 0, height: "100%", flexDirection: "row", alignItems: "center", gap: SPACING[2], paddingLeft: padding }}>
        <Text style={[text(theme, "section"), { flexShrink: 1 }]} numberOfLines={1}>
          {group.title}
        </Text>
        {group.template ? <Tag theme={theme} label={group.template} /> : null}
        <Text style={[text(theme, "label"), { flexShrink: 6, minWidth: 0 }]} numberOfLines={1}>
          {group.solo ? "solo sessions" : group.where === group.title ? "" : group.where}
        </Text>
      </PressRow>
      <PressRow theme={theme} onPress={onToggle} expanded={open} label={`${open ? "Fold" : "Unfold"} ${group.title}, ${words}`} style={{ height: "100%", flexDirection: "row", alignItems: "center", gap: SPACING[1.5], paddingLeft: SPACING[2], paddingRight: padding + SPACING[1.5] }}>
        <Text style={[text(theme, "label"), { fontVariant: ["tabular-nums"] }]} numberOfLines={1}>
          {group.hidden > 0 ? `${words}, ${group.hidden} gone earlier` : words}
        </Text>
        <Icon name={open ? "ChevronDown" : "ChevronRight"} size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />
      </PressRow>
    </View>
  );
}

export function Chart({ theme, groups, segments, marksOf, windowMs, tick, now, width, selected, isOpen, onToggle, onOpen }: { theme: PluginTheme; groups: Group[]; segments: Record<string, Segment[]>; marksOf: (row: Row) => Mark[]; windowMs: number; tick: number; now: number; width: number; selected: string | null; isOpen: (g: Group) => boolean; onToggle: (g: Group) => void; onOpen: (id: string) => void }) {
  const labelW = width >= 900 ? LABEL_W : LABEL_W_SMALL;
  const scale: Scale = { start: now - windowMs, now, width: Math.max(1, width - labelW - NOW_PAD) };
  const accent = accentInk(theme);
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
      <View pointerEvents="none" style={{ position: "absolute", left: labelW, width: scale.width, top: 0, bottom: 0 }}>
        {localTicks(scale.start, scale.now, tick).map(({ t }) => (
          <View key={t} style={{ position: "absolute", left: xOf(scale, t), top: AXIS_H, bottom: 0, width: 1, backgroundColor: theme.colors.border, opacity: 0.6 }} />
        ))}
      </View>
      <View style={{ height: AXIS_H, marginLeft: labelW, width: scale.width, overflow: "hidden" }}>
        <Axis theme={theme} scale={scale} tick={tick} />
      </View>
      {groups.map((g) => (
        <View key={g.key}>
          <LaneHead theme={theme} group={g} open={isOpen(g)} onToggle={() => onToggle(g)} onInfo={g.info ? () => onOpen(g.info as string) : undefined} />
          {isOpen(g)
            ? g.members.map((m) => {
                const on = selected === m.row.id;
                return (
                  <View key={m.row.id} style={{ borderTopWidth: 1, borderTopColor: theme.colors.border, backgroundColor: on ? tint(theme.colors.accent, "1f") : "transparent" }}>
                    <PressRow theme={theme} onPress={() => onOpen(m.row.id)} label={`${m.row.name}, ${m.row.role ?? "solo"}, ${stateLine(m.row)}`} style={{ height: ROW_H, flexDirection: "row" }}>
                      <View style={{ width: labelW, height: ROW_H, flexDirection: "row", gap: SPACING[2], paddingTop: 6, paddingLeft: EDGE + m.row.depth * INDENT, paddingRight: SPACING[3], borderRightWidth: 1, borderRightColor: theme.colors.border }}>
                        <View style={{ height: 18, justifyContent: "center" }}>
                          <StatusMark theme={theme} status={m.row.status} />
                        </View>
                        <Who theme={theme} row={m.row} />
                      </View>
                      <View style={{ width: scale.width, height: ROW_H }}>
                        <Track theme={theme} member={m} segments={segments[m.row.id] ?? []} scale={scale} marks={marksOf(m.row)} />
                      </View>
                    </PressRow>
                    {on ? <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 2, backgroundColor: accent }} /> : null}
                  </View>
                );
              })
            : null}
        </View>
      ))}
      <View pointerEvents="none" style={{ position: "absolute", left: labelW + scale.width - 1, top: 0, bottom: 0, width: 1, backgroundColor: accent }} />
    </View>
  );
}

export function ChartLegend({ theme }: { theme: PluginTheme }) {
  const palette = usePalette(theme);
  const marks: { label: string; colour: string; line?: boolean }[] = [
    { label: "working now", colour: palette.working },
    { label: "worked", colour: pastFill(theme, palette, "working") },
    { label: "needs you", colour: palette.waiting },
    { label: "idle", colour: idleLine(theme), line: true },
  ];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[4] }}>
      {marks.map((m) => (
        <View key={m.label} style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>
          <View style={{ width: 16, height: m.line ? LINE_H : 8, borderRadius: m.line ? 0 : 2, backgroundColor: m.colour }} />
          <Text style={text(theme, "label")}>{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

const MINI_H = 5;

// The same line in one thin strip, for a row on a phone.
export function MiniTrack({ theme, row, segments, start, now }: { theme: PluginTheme; row: Row; segments: Segment[]; start: number; now: number }) {
  const palette = usePalette(theme);
  const [width, setWidth] = useState(0);
  const scale: Scale = { start, now, width };
  const x = (t: number) => xOf(scale, t);
  const born = row.created_at ?? start;
  const since = row.state_since ?? born;
  const gone = row.status === "gone";
  const live = row.status === "working" || row.status === "waiting";
  const bar = currentBar(scale, since);
  const pieces = piecesIn(segments, start, Math.min(since, now), now).filter((p) => p.state !== "idle");
  const boxes = pieceBoxes(pieces, x, gone ? x(since) : bar.left);
  const from = x(Math.max(born, start));
  return (
    <View style={{ height: MINI_H }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <>
          <View style={{ position: "absolute", left: from, width: Math.max(0, (gone ? x(since) : width) - from), top: (MINI_H - LINE_H) / 2, height: LINE_H, backgroundColor: idleLine(theme) }} />
          {pieces.map((piece, i) => (
            <View key={piece.start} style={{ position: "absolute", left: boxes[i].left, width: boxes[i].width, top: 0, height: MINI_H, borderRadius: RADIUS.sm / 2.5, backgroundColor: pastFill(theme, palette, piece.state) }} />
          ))}
          {live ? <View style={{ position: "absolute", left: bar.left, width: bar.width, top: 0, height: MINI_H, borderRadius: RADIUS.sm / 2.5, backgroundColor: palette[row.status] }} /> : null}
          {gone ? <View style={{ position: "absolute", left: x(since), width: 2, top: 0, height: MINI_H, backgroundColor: palette.gone }} /> : null}
        </>
      ) : null}
    </View>
  );
}
