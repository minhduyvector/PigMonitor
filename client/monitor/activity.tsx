import type { PluginTheme } from "@getpaseo/plugin";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Runs } from "../../shared/piggery/runs.ts";
import type { EventRow, Notice, Row } from "../../shared/piggery/view.ts";
import { ResumeDialog, StepInNotice, useStepIn } from "../chat/step-in.tsx";
import { Button } from "../kit/button.tsx";
import { ink, SPACING, text } from "../kit/theme.ts";
import { sentenceOf } from "../piggery/events.ts";
import { usePalette } from "../piggery/palette.tsx";
import { feedOf, type FeedItem } from "./feed.ts";

const SHOWN = 6;
const TIME_W = 44;

// Only an exit that nothing followed can be taken back: the worker is still gone and piggery runs it.
function resumableRow(event: EventRow, rows: readonly Row[], runs: Runs): Row | undefined {
  if (event.type !== "exited") return undefined;
  const named = rows.filter((r) => r.kind === "member" && r.name === event.who);
  const row = named.length === 1 ? named[0] : undefined;
  return row && row.status === "gone" && !row.closed && runs[row.id]?.headless ? row : undefined;
}

function Resume({ theme, row }: { theme: PluginTheme; row: Row }) {
  const [asking, setAsking] = useState(false);
  const step = useStepIn(row.name, () => undefined);
  return (
    <>
      <Button theme={theme} label="Resume" small busy={step.busy} onPress={() => setAsking(true)} />
      <ResumeDialog theme={theme} name={row.name} open={asking} step={{ ...step, id: row.id }} onClose={() => setAsking(false)} />
      {step.note ? <StepInNotice theme={theme} note={step.note} onDismiss={step.dismiss} inline /> : null}
    </>
  );
}

function Line({ theme, item, rows, runs, onOpen }: { theme: PluginTheme; item: FeedItem; rows: readonly Row[]; runs: Runs; onOpen: (id: string) => void }) {
  const palette = usePalette(theme);
  const body = [text(theme, "meta"), { flexShrink: 1, minWidth: 0, fontSize: 13, lineHeight: 18 }];
  const strong = { color: theme.colors.foreground, fontWeight: "600" as const };
  const time = item.kind === "event" ? item.event.time.slice(0, 5) : item.notice.age;
  const left = <Text style={[text(theme, "mono"), { width: TIME_W, lineHeight: 18, fontVariant: ["tabular-nums"] }]}>{time}</Text>;
  if (item.kind === "notice") {
    const { kind, where, body: words } = item.notice;
    return (
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: SPACING[3], paddingVertical: 3 }}>
        {left}
        <Text style={[body, kind === "failed" || kind === "gate_lost" ? { color: ink(theme, palette.gone) } : null]} numberOfLines={3} selectable>
          <Text style={strong}>{`${where}  `}</Text>
          {words}
        </Text>
      </View>
    );
  }
  const s = sentenceOf(item.event);
  const colour = item.event.tone === "danger" ? palette.gone : item.event.tone === "warning" ? palette.waiting : null;
  const actor = rows.filter((r) => r.name === s.actor);
  const resumable = resumableRow(item.event, rows, runs);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: SPACING[3], rowGap: 0, minHeight: 24, paddingVertical: 1 }}>
      {left}
      <Text style={body} numberOfLines={1}>
        {s.actor ? (
          <Text style={strong} onPress={actor.length === 1 ? () => onOpen(actor[0].id) : undefined}>
            {s.actor}
          </Text>
        ) : null}
        <Text style={colour ? { color: ink(theme, colour) } : null}>{`${s.actor ? "  " : ""}${s.verb}`}</Text>
        {s.object ? <Text style={strong}>{` ${s.object}`}</Text> : null}
      </Text>
      {resumable ? <Resume theme={theme} row={resumable} /> : null}
    </View>
  );
}

export function Activity({ theme, events, notices, rows, runs, now, padding, onOpen }: { theme: PluginTheme; events: EventRow[]; notices: Notice[]; rows: readonly Row[]; runs: Runs; now: number; padding: number; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const feed = feedOf(events, notices, now);
  if (feed.length === 0) return null;
  const shown = all ? feed : feed.slice(0, SHOWN);
  return (
    <View style={{ paddingHorizontal: padding, paddingVertical: SPACING[3], gap: SPACING[0.5] }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingBottom: SPACING[1] }}>
        <Text accessibilityRole="header" style={text(theme, "section")}>
          Activity
        </Text>
        <View style={{ flex: 1 }} />
        {feed.length > SHOWN ? (
          <Pressable onPress={() => setAll(!all)} accessibilityRole="button" accessibilityState={{ expanded: all }} hitSlop={SPACING[2]}>
            <Text style={text(theme, "label")}>{all ? "Show fewer" : `All ${feed.length} events`}</Text>
          </Pressable>
        ) : null}
      </View>
      {shown.map((item, i) => (
        <Line key={`${i}:${item.kind === "event" ? `${item.event.time}${item.event.who}${item.event.type}` : item.notice.body}`} theme={theme} item={item} rows={rows} runs={runs} onOpen={onOpen} />
      ))}
    </View>
  );
}
