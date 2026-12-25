import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc, useSettings, type PluginScreenProps } from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { foldsOf, isHidden, NO_FOLDS, prune, setHidden, setTab, showAll, type Folds, type SurfaceTab } from "../../shared/folds.ts";
import type { Runs } from "../../shared/piggery/runs.ts";
import { snapshot, viewSettings } from "../../shared/rpc.ts";
import { askOfParams, nextOf } from "../../shared/screen.ts";
import { readView, related, type Dir, type Row, type View as PigView } from "../../shared/piggery/view.ts";
import { conversationsOf, HiddenProjects, SessionsPane } from "../sessions/sessions.tsx";
import type { Navigation } from "../chat/chat-route.tsx";
import { StoredPalette } from "../piggery/palette.tsx";
import { StoredAvatars } from "../piggery/avatars.tsx";
import { Notice } from "../piggery/notice.tsx";
import { RunsContext } from "../piggery/runs.tsx";
import { CHAT_SPLIT_MIN, SPACING } from "../kit/theme.ts";
import { pollEvery, useNow, usePoll } from "../kit/poll.ts";
import { Overview } from "./overview.tsx";
import { treeOf } from "./graph-layout.ts";
import { Graph } from "./graph.tsx";
import { INSPECTOR_W, InspectorPane, InspectorSheet, type InspectorProps } from "./inspector.tsx";
import { NeedsYou } from "./needs-you.tsx";
import { TopBar } from "./top-bar.tsx";
import { NO_TEMPLATES_STATE, TemplatesPane } from "../templates/templates-pane.tsx";

function useView(dir: string | undefined) {
  const call = useRpc(snapshot);
  return usePoll(
    async () => {
      const r = await call({ dir });
      if (!r.ok) return r;
      const v = readView(r.view);
      return v.ok ? { ok: true as const, value: { view: v.view, dir: r.dir ?? dir, segments: r.segments ?? {}, runs: r.runs ?? {} } } : v;
    },
    `view:${dir ?? ""}`,
    (v) => pollEvery((v?.view.summary.working ?? 0) + (v?.view.summary.waiting ?? 0) > 0),
  );
}

function indexOf(view: PigView): Map<string, Row> {
  const out = new Map<string, Row>();
  for (const list of [view.all, view.closed]) for (const d of list.dirs) for (const b of d.blocks) for (const r of b.rows) out.set(r.id, r);
  return out;
}

function dirsOf(view: PigView, dir: string | undefined): Dir[] {
  if (dir === undefined) return view.all.dirs;
  const mine = view.all.dirs.filter((d) => related(d.path, dir));
  const own = (d: Dir) => d.path.replace(/\/+$/, "") === dir.replace(/\/+$/, "");
  return [...mine.filter(own), ...mine.filter((d) => !own(d))];
}

function useFolds(set: (f: Folds) => void, view: PigView | null) {
  const stored = useSettings(viewSettings);
  const latest = useRef({ stored, view });
  latest.current = { stored, view };
  const [restored, setRestored] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (restored || stored.status === "loading") return;
    if (stored.status === "ready") set(foldsOf(stored.values));
    setRestored(true);
  }, [stored.status]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (next: Folds) => {
    set(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const { stored: s, view: v } = latest.current;
      if (s.status !== "ready") return;
      if (!(await s.save({ ...s.values, ...prune(next, (v?.tabs ?? []).map((t) => t.key)) }, s.revision))) await s.reload();
    }, 300);
  };
  return { change, restored };
}

const NO_RUNS: Runs = {};

// The inspector stands beside the chart or the graph from this width on; below it, it opens over them.
const PANE_MIN = 1060;

export function Shell({ theme, dir, empty, params, navigation, serverId }: { theme: PluginTheme; dir?: string; empty: string; params?: Record<string, string>; navigation?: Navigation; serverId?: string }) {
  const { value: snap, error, at } = useView(dir);
  const view = snap?.view ?? null;
  const now = useNow(1000);
  const [width, setWidth] = useState(0);
  const [folds, setFolds] = useState<Folds>(NO_FOLDS);
  const { change, restored } = useFolds(setFolds, view);
  const [opened, setOpened] = useState<string | null>(null);
  const [session, setSession] = useState("");
  const [chatOpened, setChatOpened] = useState(false);
  const [templates, setTemplates] = useState(NO_TEMPLATES_STATE);
  const index = useMemo(() => (view ? indexOf(view) : new Map<string, Row>()), [view]);
  const rows = useMemo(() => [...index.values()], [index]);
  const tree = useMemo(() => (view ? treeOf(view) : null), [view]);
  const allDirs = view ? dirsOf(view, dir === undefined ? undefined : snap?.dir) : [];
  const dirs = allDirs.filter((d) => !isHidden(folds, d.path));
  const hidden = allDirs.length - dirs.length;
  const unhide = () => change(showAll(folds));
  const whole = dir === undefined;
  const { tab } = folds;
  const board = tab === "overview" || tab === "graph";
  const sessions = view ? conversationsOf(view, dirs) : [];
  const sessionId = sessions.some((c) => c.row.id === session) ? session : "";
  const chatFillsPane = tab === "sessions" && chatOpened && sessionId !== "" && width < CHAT_SPLIT_MIN;
  const goTo = (next: SurfaceTab) => {
    if (next === "sessions" || next === "templates") setOpened(null);
    change(setTab(folds, next));
  };
  const openSession = (id: string) => {
    setSession(id);
    setChatOpened(true);
    goTo("sessions");
  };
  const openTemplate = (picked: string) => {
    setTemplates((state) => ({ ...state, picked }));
    goTo("templates");
  };
  const shownDirs = new Set(dirs.map((d) => d.path));
  const waiting = view ? view.all.dirs.filter((d) => shownDirs.has(d.path)).flatMap((d) => d.blocks.flatMap((b) => b.rows)).filter((r) => r.status === "waiting" && (r.kind === "member" || r.kind === "solo")) : [];
  const asked = useRef("");
  const ask = params ? JSON.stringify(params) : "";
  const ready = view !== null && restored;
  useEffect(() => {
    if (!ready || ask === "" || asked.current === ask) return;
    asked.current = ask;
    const { tab: wanted, agent, next } = askOfParams(params);
    const target = agent ?? (next ? nextOf(waiting.map((r) => r.id), opened) : null);
    const place = wanted ?? (target !== null && !board ? "overview" : null);
    if (place !== null && place !== tab) goTo(place);
    if (target !== null && index.has(target)) setOpened(target);
  }, [ask, ready]);
  const pane = board && opened !== null && width >= PANE_MIN;
  const open = (id: string) => setOpened(pane && id === opened ? null : id);
  const mainWidth = pane ? width - INSPECTOR_W : width;
  const inspector = view && opened !== null ? ({ theme, view, index, id: opened, templateOf: (team) => (team ? tree?.templates.get(team) : undefined), navigation, serverId, onOpen: setOpened, onSession: tab === "sessions" ? undefined : openSession, onTemplate: openTemplate } satisfies InspectorProps) : null;
  return (
    <RunsContext.Provider value={snap?.runs ?? NO_RUNS}>
      <StoredAvatars view={view}>
        <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {view && width > 0 && !(chatFillsPane && !error) ? <TopBar theme={theme} active={tab} onPick={goTo} summary={view.summary} daemon={view.daemon} at={at} now={now} width={width} error={error?.message ?? null} /> : null}
          {error && !view ? <Notice theme={theme} kind={error.code} detail={error.message} /> : null}
          {!view && !error ? <Notice theme={theme} kind="loading" /> : null}
          {view && tab === "sessions" ? <SessionsPane theme={theme} view={view} dirs={dirs} width={width} selected={sessionId} opened={chatOpened} now={now} navigation={navigation} serverId={serverId} hidden={hidden} onSelect={setSession} onOpened={setChatOpened} onInfo={setOpened} onHide={(path) => change(setHidden(folds, path, true))} onShowHidden={unhide} /> : null}
          {view && tab === "templates" ? <TemplatesPane theme={theme} view={view} width={width} state={templates} setState={setTemplates} /> : null}
          {view && board ? (
            <View style={{ flex: 1, flexDirection: "row", minHeight: 0 }}>
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: SPACING[6] }}>
                {waiting.length > 0 ? <NeedsYou theme={theme} view={view} rows={waiting} narrow={mainWidth < 640} navigation={navigation} serverId={serverId} onOpen={setOpened} onSession={openSession} /> : null}
                {dirs.length === 0 ? <Notice theme={theme} kind="empty" detail={empty} /> : null}
                {tab === "graph" ? <Graph theme={theme} view={view} dirs={whole ? undefined : dirs} selected={pane ? opened : null} open={open} /> : dirs.length > 0 ? <Overview theme={theme} view={view} segments={snap?.segments ?? {}} dirs={dirs} rows={rows} folds={folds} change={change} whole={whole} width={mainWidth} now={now} empty={empty} selected={pane ? opened : null} onOpen={open} /> : null}
                {hidden > 0 ? (
                  <View style={{ paddingHorizontal: SPACING[4] }}>
                    <HiddenProjects theme={theme} count={hidden} onShow={unhide} />
                  </View>
                ) : null}
              </ScrollView>
              {pane && inspector ? <InspectorPane {...inspector} onClose={() => setOpened(null)} /> : null}
            </View>
          ) : null}
          {inspector && !pane ? <InspectorSheet {...inspector} open onClose={() => setOpened(null)} /> : null}
        </View>
      </StoredAvatars>
    </RunsContext.Provider>
  );
}

export function PigMonitorSurface({ theme, navigation, host, params }: PluginScreenProps) {
  return (
    <StoredPalette>
      <Shell theme={theme} params={params} navigation={navigation} serverId={host.id} empty="Open an agent session, or ask one to make a team." />
    </StoredPalette>
  );
}
