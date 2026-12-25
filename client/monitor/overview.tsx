import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useContext, useState } from "react";
import { Text, View } from "react-native";
import { setTeam, teamOpen, type Folds } from "../../shared/folds.ts";
import type { Segment } from "../../shared/piggery/segments.ts";
import type { Dir, Row, View as PigView } from "../../shared/piggery/view.ts";
import { Chip } from "../kit/badge.tsx";
import { Segment as Choice } from "../kit/field.tsx";
import { ICON_SIZE, SPACING, text } from "../kit/theme.ts";
import { RunsContext } from "../piggery/runs.tsx";
import { Activity } from "./activity.tsx";
import { AgentList } from "./agent-list.tsx";
import { Chart, ChartLegend, WINDOWS, type Mark } from "./chart.tsx";
import { groupsOfView, type Group } from "./groups.ts";

export const CHART_MIN = 680;
const LEGEND_MIN = 760;
const MANY_LANES = 3;

const WINDOW_OPTIONS = WINDOWS.map((w) => ({ id: w.label, label: w.label }));

export function Overview({ theme, view, segments, dirs, rows, folds, change, whole, width, now, empty, selected, onOpen }: { theme: PluginTheme; view: PigView; segments: Record<string, Segment[]>; dirs: Dir[]; rows: readonly Row[]; folds: Folds; change: (next: Folds) => void; whole: boolean; width: number; now: number; empty: string; selected: string | null; onOpen: (id: string) => void }) {
  const runs = useContext(RunsContext);
  const [pick, setPick] = useState("2h");
  const win = WINDOWS.find((w) => w.label === pick) ?? WINDOWS[1];
  const start = now - win.ms;
  const chart = width >= CHART_MIN;
  const padding = chart ? SPACING[4] + 4 : SPACING[4];
  const { groups, sleepers } = groupsOfView(view, dirs, start);
  const isOpen = (g: Group) => teamOpen(folds, g.key, true);
  const toggle = (g: Group) => change(setTeam(folds, g.key, !isOpen(g), true));
  const anyOpen = groups.some(isOpen);
  const foldAll = () => change(groups.reduce((f, g) => setTeam(f, g.key, !anyOpen, true), folds));
  const marksOf = (row: Row): Mark[] => view.events.flatMap((e) => (e.at !== undefined && e.at >= start && (e.who === row.name || e.target === row.name) ? [{ t: e.at, tone: e.tone }] : []));
  if (width === 0) return null;
  return (
    <View>
      {groups.length === 0 ? (
        <View style={{ alignItems: "center", gap: SPACING[2], paddingVertical: SPACING[8] * 2, paddingHorizontal: SPACING[4] }}>
          <Icon name="Moon" size={ICON_SIZE.md} color={theme.colors.foregroundMuted} />
          <Text style={text(theme, "section")}>No one is awake</Text>
          <Text style={[text(theme, "meta"), { textAlign: "center", maxWidth: 360 }]}>{empty}</Text>
        </View>
      ) : (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], paddingHorizontal: padding, paddingVertical: SPACING[2] + 2 }}>
            <Choice theme={theme} label="Time shown" options={WINDOW_OPTIONS} value={win.label} onPick={setPick} />
            {groups.length >= MANY_LANES ? <Chip theme={theme} label={anyOpen ? "Fold all" : "Unfold all"} on={false} onPress={foldAll} /> : null}
            <View style={{ flex: 1 }} />
            {width >= LEGEND_MIN ? <ChartLegend theme={theme} /> : null}
          </View>
          {chart ? (
            <Chart theme={theme} groups={groups} segments={segments} marksOf={marksOf} windowMs={win.ms} tick={win.tick} now={now} width={width} selected={selected} isOpen={isOpen} onToggle={toggle} onOpen={onOpen} />
          ) : (
            <AgentList theme={theme} groups={groups} segments={segments} start={start} now={now} isOpen={isOpen} onToggle={toggle} onOpen={onOpen} />
          )}
        </>
      )}
      {sleepers.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: SPACING[3], rowGap: SPACING[1], paddingHorizontal: padding, paddingVertical: SPACING[2] + 2, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
          <Text style={text(theme, "label")}>{`${sleepers.length} finished ${sleepers.length === 1 ? "team" : "teams"}`}</Text>
          {sleepers.slice(0, 6).map((s) => (
            <Text key={s.key} accessibilityRole="button" onPress={() => onOpen(s.info)} style={text(theme, "label", "foreground")} numberOfLines={1}>
              {s.name}
              <Text style={text(theme, "label")}>{` ${s.agents}`}</Text>
            </Text>
          ))}
          {sleepers.length > 6 ? <Text style={text(theme, "label")}>{`and ${sleepers.length - 6} more`}</Text> : null}
        </View>
      ) : null}
      {whole ? <Activity theme={theme} events={view.events} notices={view.notices ?? []} rows={rows} runs={runs} now={now} padding={padding} onOpen={onOpen} /> : null}
    </View>
  );
}
