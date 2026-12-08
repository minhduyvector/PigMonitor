import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal } from "@getpaseo/plugin/client/react-native";
import { useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { tail } from "../../shared/rpc.ts";
import { turnOf } from "../../shared/chat/chat-route.ts";
import { type Detail, type Row, type View as PigView } from "../../shared/piggery/view.ts";
import { LogStream } from "../stream/transcript.tsx";
import { Card, CardLabel, IconTile, LinkCard } from "../kit/card.tsx";
import { AgentHead } from "../piggery/row.tsx";
import { StatusPill } from "../piggery/status.tsx";
import { PressRow } from "../kit/press.tsx";
import { cardSurfaces, ICON_SIZE, KEY_WIDTH, RADIUS, READABLE, SPACING, text, tint } from "../kit/theme.ts";
import { tailSteps, tailWords, type TailStep } from "./tail-steps.ts";
import { BUSY_MS, usePoll } from "../kit/poll.ts";

export type Index = Map<string, Row>;

export type DialogPage = { kind: "detail"; id: string } | { kind: "tail"; id: string } | { kind: "transcript"; id: string };

const STEP_ICON: Record<DialogPage["kind"], string> = { detail: "Info", tail: "Terminal", transcript: "MessagesSquare" };

export function DetailDialog({ theme, view, index, root, onClose }: { theme: PluginTheme; view: PigView; index: Index; root: string | null; onClose: () => void }) {
  const [trail, setTrail] = useState<DialogPage[]>([]);
  const [rootFor, setRootFor] = useState<string | null>(root);
  if (rootFor !== root) {
    setRootFor(root);
    setTrail([]);
  }
  const steps: DialogPage[] = root === null ? [] : [{ kind: "detail", id: root }, ...trail];
  const top = steps[steps.length - 1];
  const previous = steps[steps.length - 2];
  const nameOf = (id: string) => view.details[id]?.title ?? index.get(id)?.name ?? "";
  const row = top ? index.get(top.id) : undefined;
  const detail = top ? view.details[top.id] : undefined;
  const title = !top ? "" : top.kind === "tail" ? `Tail · ${nameOf(top.id)}` : top.kind === "transcript" ? `Session · ${nameOf(top.id)}` : (detail?.title ?? row?.name ?? "");
  return (
    <Modal title={title} icon={<Icon name={top ? STEP_ICON[top.kind] : "Info"} size={ICON_SIZE.md} color={theme.colors.foregroundMuted} />} open={root !== null} onOpenChange={(next) => !next && onClose()}>
      {/* Keyed by page so each page opens scrolled to its top: on a phone Tail sits at the foot of the detail, and its newest lines lead. */}
      <Modal.Content key={`${steps.length}:${top?.kind}:${top?.id}`}>
        <View style={{ maxWidth: READABLE, width: "100%", alignSelf: "center", gap: SPACING[3] }}>
          {previous ? (
            <PressRow theme={theme} onPress={() => setTrail((t) => t.slice(0, -1))} label={`Back to ${nameOf(previous.id)}`} style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1], paddingVertical: SPACING[1], paddingLeft: SPACING[1], paddingRight: SPACING[3], alignSelf: "flex-start", borderRadius: RADIUS.md }}>
              <Icon name="ChevronLeft" size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />
              <Text style={text(theme, "meta")}>{`Back to ${nameOf(previous.id)}`}</Text>
            </PressRow>
          ) : null}
          {top?.kind === "tail" ? (
            <Tail theme={theme} id={top.id} />
          ) : top?.kind === "transcript" ? (
            <SessionStream theme={theme} id={top.id} row={row} />
          ) : detail ? (
            <Overview theme={theme} detail={detail} row={row} onTail={() => top && setTrail((t) => [...t, { kind: "tail", id: top.id }])} onTranscript={() => top && setTrail((t) => [...t, { kind: "transcript", id: top.id }])} />
          ) : root !== null ? (
            <Text style={text(theme, "meta")}>This row is no longer in piggery's list.</Text>
          ) : null}
        </View>
      </Modal.Content>
    </Modal>
  );
}

function SessionStream({ theme, id, row }: { theme: PluginTheme; id: string; row: Row | undefined }) {
  const { height } = useWindowDimensions();
  return (
    <View style={{ height: Math.max(320, Math.round(height * 0.7)), marginHorizontal: -SPACING[4] }}>
      <LogStream theme={theme} id={id} working={row ? turnOf(row).active : false} workingSince={row?.state_since} />
    </View>
  );
}

function Overview({ theme, detail, row, onTail, onTranscript }: { theme: PluginTheme; detail: Detail; row: Row | undefined; onTail: () => void; onTranscript: () => void }) {
  const surfaces = cardSurfaces(theme);
  const task = detail.task;
  const facts = detail.facts;
  const agent = row && (row.kind === "member" || row.kind === "solo") ? row : undefined;
  return (
    <View style={{ gap: SPACING[4] }}>
      <Card theme={theme} faceStyle={{ padding: SPACING[3], gap: SPACING[2] }}>
        {agent ? (
          <AgentHead theme={theme} row={agent} large />
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[3] }}>
            <IconTile theme={theme} icon={detail.kind === "team" ? "Users" : "Info"} colour={theme.colors.accent} size={36} />
            <Text style={[text(theme, "detailTitle"), { flex: 1, fontWeight: "600" }]} numberOfLines={1}>
              {detail.title}
            </Text>
            {row ? <StatusPill theme={theme} status={row.status} word={row.state_text} dim={row.dim} /> : null}
          </View>
        )}
        {detail.sub ? <Text style={text(theme, "meta")}>{detail.sub}</Text> : null}
      </Card>
      {task ? (
        <View>
          <CardLabel theme={theme} icon="ListChecks" title="Task" />
          <Card
            theme={theme}
            faceStyle={{ padding: SPACING[3] }}
            foot={
              task.from || task.chain ? (
                <>
                  <Icon name="ArrowRight" size={11} color={theme.colors.foregroundMuted} />
                  <Text style={[text(theme, "label"), { flex: 1 }]} numberOfLines={1}>
                    {[task.from, task.chain].filter(Boolean).join(" · ")}
                  </Text>
                </>
              ) : undefined
            }
          >
            <Text style={[text(theme, "rowTitle"), { fontWeight: "500" }]} selectable>
              {task.title}
            </Text>
            {task.mail ? <Text style={text(theme, "meta")}>{`${task.mail.head} ${task.mail.title}${task.mail.tail}`}</Text> : null}
          </Card>
        </View>
      ) : null}
      {facts.length > 0 ? (
        <View>
          <CardLabel theme={theme} icon="Info" title="Details" />
          <Card theme={theme} faceStyle={{ padding: 0, gap: 0 }}>
            {facts.map((f, i) => (
              <View key={`${f.label}:${i}`} style={{ flexDirection: "row", gap: SPACING[3], alignItems: "flex-start", paddingHorizontal: SPACING[3], paddingVertical: SPACING[2], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: surfaces.edge }}>
                <Text style={[text(theme, "label"), { width: KEY_WIDTH, paddingTop: 2 }]} numberOfLines={1}>
                  {f.label}
                </Text>
                <Text style={[text(theme, "rowTitle", f.muted ? "foregroundMuted" : "foreground"), { flex: 1, minWidth: 0, fontVariant: ["tabular-nums"] }]} selectable>
                  {f.value}
                  {f.note ? <Text style={text(theme, "meta")}>{` ${f.note}`}</Text> : null}
                </Text>
              </View>
            ))}
          </Card>
        </View>
      ) : null}
      {detail.hint ? <Text style={[text(theme, "label"), { paddingHorizontal: SPACING[1] }]}>{detail.hint}</Text> : null}
      {agent || row?.actions?.tail ? (
        <View style={{ gap: SPACING[2] }}>
          {agent ? <LinkCard theme={theme} icon="MessagesSquare" title="Read the whole session" sub="Its transcript and mail" onPress={onTranscript} /> : null}
          {row?.actions?.tail ? <LinkCard theme={theme} icon="Terminal" title="Tail the session" sub="The last lines of its log, live" onPress={onTail} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const TOOL_ICON: Record<string, string> = { bash: "Terminal", read: "FileText", edit: "Pencil", write: "FilePlus", grep: "Search", find: "Search", glob: "Search", ls: "FolderOpen", fetch: "Globe", web: "Globe" };
const MARK = 20;
const TAIL_LINES = 40;

function toolIcon(name: string): string {
  const word = name.toLowerCase().split(/[^a-z]+/).find(Boolean) ?? "";
  return TOOL_ICON[word] ?? "Wrench";
}

// TavrixUI's Agent Trail: the tail as one quiet trail of steps, each tool call with its command and the results under it.
function Tail({ theme, id }: { theme: PluginTheme; id: string }) {
  const call = useRpc(tail);
  const { value, error } = usePoll(
    async () => {
      const r = await call({ id, lines: TAIL_LINES });
      return r.ok ? { ok: true as const, value: r.lines } : r;
    },
    id,
    () => BUSY_MS,
  );
  // Newest first: on a phone the live end of a long tail is the first thing in view, with no scrolling to the bottom.
  const steps = tailSteps(value ?? []).reverse();
  return (
    <View accessibilityLabel="Tail of the session">
      <CardLabel theme={theme} icon="Terminal" title="Log" right={<Text style={[text(theme, "label"), { fontSize: 11, lineHeight: 14 }]}>{`newest first · last ${TAIL_LINES} lines`}</Text>} />
      <Card theme={theme} faceStyle={{ padding: SPACING[3], gap: 0 }}>
        {error ? <Text style={text(theme, "meta", "statusDanger")}>{error.message}</Text> : null}
        {value === null && !error ? <Text style={text(theme, "meta")}>Loading…</Text> : null}
        {value !== null && steps.length === 0 ? <Text style={text(theme, "meta")}>No output yet.</Text> : null}
        {steps.map((step, i) => (
          <TailRow key={i} theme={theme} step={step} last={i === steps.length - 1} />
        ))}
      </Card>
    </View>
  );
}

function TailMark({ theme, step }: { theme: PluginTheme; step: TailStep }) {
  const { accent, foregroundMuted, statusWarning, statusDanger, statusSuccess } = theme.colors;
  if (step.kind === "tool") return <IconTile theme={theme} icon={toolIcon(tailWords(step.line.text))} colour={accent} size={MARK} />;
  if (step.kind === "error" || step.kind === "warning") return <IconTile theme={theme} icon={step.kind === "error" ? "OctagonX" : "TriangleAlert"} colour={step.kind === "error" ? statusDanger : statusWarning} size={MARK} />;
  if (step.kind === "result") return <IconTile theme={theme} icon="Check" colour={statusSuccess} size={MARK} />;
  const dot = step.kind === "user" ? accent : foregroundMuted;
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot, marginVertical: (MARK - 8) / 2 }} />;
}

function TailRow({ theme, step, last }: { theme: PluginTheme; step: TailStep; last: boolean }) {
  const surfaces = cardSurfaces(theme);
  if (step.kind === "rule") return <View style={{ height: 1, backgroundColor: surfaces.edge, marginVertical: SPACING[2] }} />;
  const words = tailWords(step.line.text);
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ width: MARK, alignItems: "center" }}>
        <TailMark theme={theme} step={step} />
        {last ? null : <View style={{ flex: 1, width: 1, marginVertical: 2, backgroundColor: surfaces.edge }} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: SPACING[1], paddingBottom: last ? 0 : SPACING[3], paddingTop: 1 }}>
        {step.kind === "tool" ? (
          <>
            <Text style={[text(theme, "rowTitle"), { fontSize: 13, lineHeight: 18, fontWeight: "500" }]} numberOfLines={1}>
              {words}
            </Text>
            {step.line.rest?.trim() ? (
              <View style={{ borderRadius: RADIUS.md, backgroundColor: surfaces.fill, paddingHorizontal: SPACING[2], paddingVertical: SPACING[1.5] }}>
                <Text style={text(theme, "code")} numberOfLines={3} selectable>
                  {step.line.rest.trim()}
                </Text>
              </View>
            ) : null}
            {step.results.map((r, j) => (
              <View key={j} style={{ flexDirection: "row", gap: SPACING[1.5], alignItems: "flex-start" }}>
                <Icon name={r.kind === "error" ? "X" : "Check"} size={12} color={r.kind === "error" ? theme.colors.statusDanger : theme.colors.statusSuccess} />
                <Text style={[text(theme, "code", r.kind === "error" ? "statusDanger" : "foregroundMuted"), { flex: 1, fontSize: 11, lineHeight: 16 }]} numberOfLines={2} selectable>
                  {tailWords(r.text)}
                  {r.rest ? ` ${r.rest}` : ""}
                </Text>
              </View>
            ))}
          </>
        ) : step.kind === "user" ? (
          <View style={{ alignSelf: "flex-start", maxWidth: "100%", borderRadius: RADIUS.lg, backgroundColor: tint(theme.colors.accent, "1a"), paddingHorizontal: 10, paddingVertical: SPACING[1.5] }}>
            <Text style={[text(theme, "rowTitle"), { fontSize: 13, lineHeight: 18 }]} numberOfLines={6} selectable>
              {words}
            </Text>
          </View>
        ) : (
          <Text style={[step.kind === "result" ? text(theme, "code", "foregroundMuted") : text(theme, "rowTitle", step.kind === "error" ? "statusDanger" : step.kind === "warning" ? "statusWarning" : "foreground"), step.kind === "result" ? { fontSize: 11, lineHeight: 16 } : { fontSize: 13, lineHeight: 18 }]} numberOfLines={step.kind === "text" ? 6 : 3} selectable>
            {words}
            {step.line.rest ? <Text style={{ color: theme.colors.foregroundMuted }}>{` ${step.line.rest}`}</Text> : null}
          </Text>
        )}
      </View>
    </View>
  );
}
