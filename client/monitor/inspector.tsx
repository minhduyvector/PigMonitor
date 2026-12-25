import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { stepInsOf, turnOf } from "../../shared/chat/chat-route.ts";
import type { Detail, Fact, Row, View as PigView } from "../../shared/piggery/view.ts";
import { useChatRouting, useStop, type Navigation } from "../chat/chat-route.tsx";
import { KillDialog, ModelDialog, ResumeDialog, StepInNotice, useStepIn, type StepInDialog } from "../chat/step-in.tsx";
import { Button } from "../kit/button.tsx";
import { hovered, PressRow } from "../kit/press.tsx";
import { ThinkingMeter } from "../kit/thinking.tsx";
import { accentInk, AVATAR_LG, ICON_SIZE, ink, RADIUS, SPACING, text, tint } from "../kit/theme.ts";
import { usePalette } from "../piggery/palette.tsx";
import { RoleAvatar } from "../piggery/role.tsx";
import { useRun } from "../piggery/runs.tsx";
import { StatusMark } from "../piggery/status.tsx";
import { contextOf, modelWord, stateLine, tokensOf } from "../piggery/words.ts";
import { useCatalogs } from "../templates/data.ts";
import { sizeWord } from "../templates/draft.ts";
import { Tag } from "./chart.tsx";
import { LiveTail } from "./tail.tsx";

export const INSPECTOR_W = 372;

const KEY_W = 82;

// What stands elsewhere in the panel, so the list of facts does not repeat it.
const SHOWN_FACTS = new Set(["harness", "model", "ctx", "context", "turns", "unacked", "since", "reports", "team", "kind"]);

export interface InspectorProps {
  theme: PluginTheme;
  view: PigView;
  index: ReadonlyMap<string, Row>;
  id: string;
  templateOf: (team: string | undefined) => string | undefined;
  navigation?: Navigation;
  serverId?: string;
  onOpen: (id: string) => void;
  onSession?: (id: string) => void;
  onTemplate: (template: string) => void;
}

function Section({ theme, title, right, children }: { theme: PluginTheme; title?: string; right?: string; children: ReactNode }) {
  return (
    <View style={{ gap: SPACING[2], paddingHorizontal: SPACING[4] + 2, paddingVertical: SPACING[3] + 2, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
      {title ? (
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Text accessibilityRole="header" style={[text(theme, "label"), { fontWeight: "600", flex: 1 }]}>
            {title}
          </Text>
          {right ? <Text style={text(theme, "mono")}>{right}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

function Pair({ theme, label, children }: { theme: PluginTheme; label: string; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], minHeight: 24 }}>
      <Text style={[text(theme, "meta"), { width: KEY_W, fontSize: 13, lineHeight: 18 }]} numberOfLines={1}>
        {label}
      </Text>
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
    </View>
  );
}

function Pick({ theme, label, onPress, children }: { theme: PluginTheme; label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={(state) => ({ flexDirection: "row", alignItems: "center", gap: SPACING[2], minHeight: 32, paddingHorizontal: SPACING[2] + 2, borderRadius: RADIUS.md, borderWidth: 1, borderColor: tint(theme.colors.foregroundMuted, "4d"), backgroundColor: state.pressed || hovered(state) ? theme.colors.surface2 : "transparent" })}>
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: SPACING[2] }}>{children}</View>
      <Icon name="ChevronDown" size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

function Facts({ theme, facts }: { theme: PluginTheme; facts: Fact[] }) {
  return (
    <>
      {facts.map((f, i) => (
        <View key={`${f.label}:${i}`} style={{ flexDirection: "row", gap: SPACING[2] }}>
          <Text style={[text(theme, "meta"), { width: KEY_W, fontSize: 13, lineHeight: 18 }]} numberOfLines={1}>
            {f.label}
          </Text>
          <Text style={[text(theme, "mono"), { flex: 1, minWidth: 0, lineHeight: 18, color: f.muted ? theme.colors.foregroundMuted : theme.colors.foreground }]} selectable>
            {f.value}
            {f.note ? <Text style={{ color: theme.colors.foregroundMuted }}>{` ${f.note}`}</Text> : null}
          </Text>
        </View>
      ))}
    </>
  );
}

function Usage({ theme, row, model }: { theme: PluginTheme; row: Row; model: string }) {
  const catalogs = useCatalogs();
  const used = tokensOf(row.ctx);
  const harness = row.harness ?? "";
  useEffect(() => {
    if (used !== null && model) catalogs.ask(harness);
  }, [harness, model, used === null, catalogs]);
  const size = contextOf(catalogs.of(harness).models, model);
  const turns = row.turns && row.turns !== "-" ? row.turns : null;
  if (used === null && turns === null) return null;
  const share = used !== null && size ? Math.min(1, used / size) : null;
  const colour = share !== null && share >= 0.9 ? theme.colors.statusDanger : share !== null && share >= 0.7 ? theme.colors.statusWarning : theme.colors.foreground;
  return (
    <Section theme={theme} title="Usage">
      {used !== null ? (
        <Pair theme={theme} label="Context">
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[3] }}>
            {share !== null ? (
              <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: tint(theme.colors.foregroundMuted, "33"), overflow: "hidden" }}>
                <View style={{ width: `${Math.max(1, Math.round(share * 100))}%`, height: 4, borderRadius: 2, backgroundColor: colour }} />
              </View>
            ) : null}
            <Text style={[text(theme, "mono"), { color: theme.colors.foreground, fontVariant: ["tabular-nums"] }]}>{size ? `${row.ctx} / ${sizeWord(size)}` : row.ctx}</Text>
          </View>
        </Pair>
      ) : null}
      {turns ? (
        <Pair theme={theme} label="Turns">
          <Text style={[text(theme, "mono"), { color: theme.colors.foreground }]}>{turns}</Text>
        </Pair>
      ) : null}
    </Section>
  );
}

function Agent({ theme, view, row, detail, templateOf, navigation, serverId, onOpen, onSession, onTemplate }: Omit<InspectorProps, "id" | "index"> & { row: Row; detail: Detail | undefined }) {
  const palette = usePalette(theme);
  const run = useRun(row.id);
  const chat = useChatRouting([row.id], row.id, navigation, serverId);
  const turn = turnOf(row);
  const stop = useStop(row.id, chat.routeOf(row.id), turn.active);
  const steps = stepInsOf(row, chat.participant(row.id));
  const step = useStepIn(row.name, () => undefined);
  const toast = useToast();
  const [dialog, setDialog] = useState<StepInDialog>(null);
  const target = { ...step, id: row.id };
  const fact = (label: string) => detail?.facts.find((f) => f.label === label)?.value;
  const team = view.tabs.find((t) => t.key !== "" && t.key === row.team)?.label ?? fact("team");
  const reports = fact("reports");
  const boss = reports && reports !== "-" ? view.all.dirs.flatMap((d) => d.blocks.flatMap((b) => b.rows)).find((r) => r.name === reports && r.team === row.team) : undefined;
  const template = templateOf(row.team);
  const model = run.model ?? (row.model && row.model !== "-" ? row.model : "");
  const colour = row.status === "idle" ? theme.colors.foregroundMuted : ink(theme, palette[row.status]);
  const task = detail?.task;
  const number = /^#\d+/.exec(task?.title ?? "")?.[0];
  const rest = (detail?.facts ?? []).filter((f) => !SHOWN_FACTS.has(f.label));
  const halt = async () => {
    const error = await stop?.onStop();
    if (error) toast.error(error);
  };
  return (
    <>
      <View style={{ paddingHorizontal: SPACING[4] + 2, paddingBottom: SPACING[3] + 2, gap: SPACING[3] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[3], paddingRight: SPACING[6] }}>
          <RoleAvatar theme={theme} name={row.name} role={row.role} id={row.id} size={AVATAR_LG + 4} dim={row.dim} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={text(theme, "rowTitle")} numberOfLines={1}>
              <Text style={{ fontSize: 16, fontWeight: "600" }}>{row.name}</Text>
              <Text style={{ color: theme.colors.foregroundMuted }}>{`  ${row.role ?? "solo"}${team ? ` in ${team}` : ""}`}</Text>
            </Text>
            <Text style={[text(theme, "meta"), { fontSize: 13, lineHeight: 18 }]} numberOfLines={1}>
              <Text style={{ color: colour }}>{stateLine(row)}</Text>
              {boss ? (
                <>
                  {", reports to "}
                  <Text accessibilityRole="link" onPress={() => onOpen(boss.id)} style={{ color: theme.colors.foreground }}>
                    {boss.name}
                  </Text>
                </>
              ) : null}
            </Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING[1.5] }}>
          {stop?.running ? <Button theme={theme} label="Stop" icon="Square" onPress={() => void halt()} /> : null}
          {steps.retry ? <Button theme={theme} label="Retry" icon="RotateCw" disabled={step.busy} onPress={() => void step.run({ verb: "retry", id: row.id })} /> : null}
          {steps.reload ? <Button theme={theme} label="Reload" icon="RefreshCw" disabled={step.busy} onPress={() => void step.run({ verb: "reload", id: row.id })} /> : null}
          {steps.resume ? <Button theme={theme} label="Resume" icon="RotateCcw" disabled={step.busy} onPress={() => setDialog("resume")} /> : null}
          {onSession ? <Button theme={theme} label="Session" icon="MessageSquare" onPress={() => onSession(row.id)} /> : null}
          {steps.kill ? <Button theme={theme} label="Kill" tone="danger" disabled={step.busy} onPress={() => setDialog("kill")} /> : null}
        </View>
        {step.note ? <StepInNotice theme={theme} note={step.note} onDismiss={step.dismiss} inline /> : null}
      </View>
      {task ? (
        <Section theme={theme} title="Task">
          <Text style={[text(theme, "rowTitle"), { fontSize: 13, lineHeight: 19 }]} selectable>
            {task.title.replace(/^#\d+\s*/, "")}
          </Text>
          {task.mail ? <Text style={[text(theme, "label"), { lineHeight: 17 }]} selectable>{`${task.mail.head} ${task.mail.title}${task.mail.tail}`}</Text> : null}
          <Text style={text(theme, "mono")} numberOfLines={1}>
            {[number, task.from, task.chain].filter(Boolean).join(" ")}
          </Text>
        </Section>
      ) : null}
      <Section theme={theme} title="Runs on">
        <Pair theme={theme} label="Harness">
          <Text style={[text(theme, "mono"), { color: theme.colors.foreground }]}>
            {row.harness ?? "unknown"}
            {steps.model ? <Text style={{ color: theme.colors.foregroundMuted }}> fixed while it lives</Text> : null}
          </Text>
        </Pair>
        {model || steps.model ? (
          <Pair theme={theme} label="Model">
            {steps.model ? (
              <Pick theme={theme} label={`Change the model of ${row.name}`} onPress={() => setDialog("model")}>
                <Text style={[text(theme, "mono"), { color: theme.colors.foreground, flexShrink: 1 }]} numberOfLines={1} ellipsizeMode="head">
                  {model || "not set"}
                </Text>
              </Pick>
            ) : (
              <Text style={[text(theme, "mono"), { color: theme.colors.foreground }]} numberOfLines={1} selectable>
                {modelWord(model)}
              </Text>
            )}
          </Pair>
        ) : null}
        {run.thinking || steps.model ? (
          <Pair theme={theme} label="Thinking">
            {steps.model ? (
              <Pick theme={theme} label={`Change how hard ${row.name} thinks`} onPress={() => setDialog("model")}>
                <ThinkingMeter theme={theme} level={run.thinking} height={11} />
                <Text style={[text(theme, "mono"), { color: theme.colors.foreground }]}>{run.thinking ?? "not set"}</Text>
              </Pick>
            ) : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2] }}>
                <ThinkingMeter theme={theme} level={run.thinking} height={11} />
                <Text style={[text(theme, "mono"), { color: theme.colors.foreground }]}>{run.thinking}</Text>
              </View>
            )}
          </Pair>
        ) : null}
        {template && row.role ? (
          <Pair theme={theme} label="Template">
            <Text accessibilityRole="link" onPress={() => onTemplate(template)} style={[text(theme, "mono"), { color: accentInk(theme) }]} numberOfLines={1}>
              {`${template}/${row.role}`}
            </Text>
          </Pair>
        ) : null}
      </Section>
      <Usage theme={theme} row={row} model={model} />
      {row.actions?.tail ? (
        <Section theme={theme} title="Live tail" right="newest first">
          <LiveTail theme={theme} id={row.id} live={turn.active} />
        </Section>
      ) : null}
      {rest.length > 0 ? (
        <Section theme={theme} title="Details">
          <Facts theme={theme} facts={rest} />
        </Section>
      ) : null}
      <KillDialog theme={theme} name={row.name} open={dialog === "kill"} step={target} onClose={() => setDialog(null)} />
      <ResumeDialog theme={theme} name={row.name} open={dialog === "resume"} step={target} onClose={() => setDialog(null)} />
      <ModelDialog theme={theme} name={row.name} harness={row.harness ?? ""} current={model} thinking={run.thinking} open={dialog === "model"} step={target} onClose={() => setDialog(null)} />
    </>
  );
}

function membersOf(view: PigView, detailId: string): { rows: Row[]; template?: string; team?: string } {
  for (const list of [view.all, view.closed])
    for (const dir of list.dirs)
      for (const block of dir.blocks) {
        const team = block.head?.detail === detailId ? block.head : undefined;
        const own = block.rows[0]?.kind === "team" && block.rows[0].id === detailId;
        if (team || own) return { rows: block.rows.filter((r) => r.kind === "member"), template: team?.template };
      }
  return { rows: [] };
}

function Team({ theme, view, id, detail, onOpen, onTemplate }: { theme: PluginTheme; view: PigView; id: string; detail: Detail; onOpen: (id: string) => void; onTemplate: (template: string) => void }) {
  const { rows, template } = membersOf(view, id);
  return (
    <>
      <View style={{ paddingHorizontal: SPACING[4] + 2, paddingBottom: SPACING[3] + 2, gap: SPACING[1] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], paddingRight: SPACING[6] }}>
          <Text style={[text(theme, "detailTitle"), { fontWeight: "600", flexShrink: 1 }]} numberOfLines={1}>
            {detail.title}
          </Text>
          {template ? (
            <Pressable onPress={() => onTemplate(template)} accessibilityRole="link" accessibilityLabel={`Open the template ${template}`} hitSlop={SPACING[1]}>
              <Tag theme={theme} label={template} />
            </Pressable>
          ) : null}
        </View>
        {detail.sub && detail.sub !== template ? <Text style={text(theme, "meta")}>{detail.sub}</Text> : null}
      </View>
      {detail.facts.length > 0 ? (
        <Section theme={theme}>
          <Facts theme={theme} facts={detail.facts} />
        </Section>
      ) : null}
      {rows.length > 0 ? (
        <Section theme={theme} title="Members">
          <View style={{ marginHorizontal: -SPACING[2] }}>
            {rows.map((row) => (
              <PressRow key={row.id} theme={theme} onPress={() => onOpen(row.id)} label={row.name} style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], minHeight: 32, paddingHorizontal: SPACING[2], marginLeft: row.depth * SPACING[3], borderRadius: RADIUS.md }}>
                <StatusMark theme={theme} status={row.status} />
                <Text style={[text(theme, "rowTitle", row.status === "gone" ? "foregroundMuted" : "foreground"), { fontSize: 13, flexShrink: 1 }]} numberOfLines={1}>
                  {row.name}
                  <Text style={{ color: theme.colors.foregroundMuted }}>{`  ${row.role ?? ""}`}</Text>
                </Text>
                <View style={{ flex: 1 }} />
                <Text style={[text(theme, "label"), { fontVariant: ["tabular-nums"] }]}>{stateLine(row)}</Text>
              </PressRow>
            ))}
          </View>
        </Section>
      ) : null}
    </>
  );
}

function Body(props: InspectorProps) {
  const { theme, view, index, id } = props;
  const row = index.get(id);
  const detail = view.details[id];
  if (row && (row.kind === "member" || row.kind === "solo")) return <Agent key={id} {...props} row={row} detail={detail} />;
  if (detail) return <Team theme={theme} view={view} id={id} detail={detail} onOpen={props.onOpen} onTemplate={props.onTemplate} />;
  return <Text style={[text(theme, "meta"), { padding: SPACING[4] }]}>This row is no longer in piggery's list.</Text>;
}

// Beside the chart or the graph when there is room.
export function InspectorPane({ onClose, ...props }: InspectorProps & { onClose: () => void }) {
  const { theme, id } = props;
  return (
    <View style={{ width: INSPECTOR_W, borderLeftWidth: 1, borderLeftColor: theme.colors.border, backgroundColor: theme.colors.surface1 }}>
      <ScrollView key={id} style={{ flex: 1 }} contentContainerStyle={{ paddingTop: SPACING[4], paddingBottom: SPACING[6] }}>
        <Body {...props} />
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={SPACING[2]} style={{ position: "absolute", right: SPACING[3], top: SPACING[4] }}>
          <Icon name="X" size={ICON_SIZE.md} color={theme.colors.foregroundMuted} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

// Over everything when there is none.
export function InspectorSheet({ open, onClose, ...props }: InspectorProps & { open: boolean; onClose: () => void }) {
  const { theme, view, index, id } = props;
  const team = view.details[id]?.kind === "team";
  return (
    <Modal title={team ? "Team" : (index.get(id)?.name ?? "Session")} icon={<Icon name={team ? "Users" : "Info"} size={ICON_SIZE.md} color={theme.colors.foregroundMuted} />} open={open} onOpenChange={(next) => !next && onClose()}>
      <Modal.Content key={id} contentContainerStyle={{ paddingHorizontal: 0, paddingTop: SPACING[4], gap: 0 }}>
        <Body {...props} />
      </Modal.Content>
    </Modal>
  );
}
