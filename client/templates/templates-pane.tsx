import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Icon, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { rolePinsPreview, rolePinsSave, stepIn } from "../../shared/rpc.ts";
import type { View as PigView } from "../../shared/piggery/view.ts";
import { LIMIT_KEYS, presetOf, presetPins, resolvePin, sameModelRoles, type DiffLine, type HarnessStatus, type LimitKey, type Preset, type RolePin, type Template, type TemplatesPage } from "../../shared/piggery/templates.ts";
import { messageOf } from "../../shared/errors.ts";
import { Button } from "../kit/button.tsx";
import { Heading, Segment } from "../kit/field.tsx";
import { PressRow } from "../kit/press.tsx";
import { ICON_SIZE, RADIUS, SPACING, text, tint } from "../kit/theme.ts";
import { Notice } from "../piggery/notice.tsx";
import { CatalogsContext, useCatalogs, useTemplates, useTiers, type TemplatesData } from "./data.ts";
import { Diff } from "./diff.tsx";
import { CompareDialog, DuplicateDialog, LimitDialog, LIMIT_WORDS, PromptDialog, TiersDialog } from "./dialogs.tsx";
import { draftWith, reloadable, runnersOf, withDraft } from "./draft.ts";
import { PinEditor } from "./pin-editor.tsx";
import { RoleTable } from "./role-table.tsx";

const LIST_W = 248;
const SPLIT_MIN = 860;
const TABLE_MIN = 620;
const CONTENT_MAX = 920;
const PREVIEW_MS = 250;

const PRESET_LABELS: readonly { id: Preset | "custom"; label: string }[] = [
  { id: "economy", label: "Economy" },
  { id: "balanced", label: "Balanced" },
  { id: "strongest", label: "Strongest" },
  { id: "custom", label: "Custom" },
];

type Pins = Readonly<Record<string, RolePin>>;

function Tag({ theme, label }: { theme: PluginTheme; label: string }) {
  return (
    <View style={{ height: 18, paddingHorizontal: SPACING[1.5], justifyContent: "center", borderRadius: RADIUS.sm, borderWidth: 1, borderColor: theme.colors.border }}>
      <Text style={[text(theme, "label"), { fontSize: 11, lineHeight: 14 }]}>{label}</Text>
    </View>
  );
}

function warningOf(template: Template, pins: Pins, profiles: Pins): string | null {
  if (template.error) return "Cannot be read";
  const same = sameModelRoles(template, pins, profiles);
  return same.length > 0 ? "Both lenses run the same model" : null;
}

function TemplateList({ theme, page, pins, draft, statuses, selected, onPick, onNew }: { theme: PluginTheme; page: TemplatesPage; pins: Pins; draft: Pins; statuses: HarnessStatus[]; selected: string | null; onPick: (name: string) => void; onNew: () => void }) {
  return (
    <View style={{ gap: SPACING[4], padding: SPACING[3] }}>
      <View style={{ gap: SPACING[1] }}>
        <View style={{ paddingHorizontal: SPACING[2] }}>
          <Heading theme={theme} title="Templates" right={<Button theme={theme} label="New" icon="Plus" onPress={onNew} />} />
        </View>
        {page.templates.map((template) => {
          const on = template.name === selected;
          const warning = warningOf(template, pins, page.profiles);
          const changed = Object.keys(draft).some((key) => key.startsWith(`${template.name}/`));
          const tag = template.origin === "edited" ? "edited" : template.origin === "yours" ? "yours" : template.taskforce ? "taskforce" : null;
          return (
            <View key={template.name} style={{ borderRadius: RADIUS.md, backgroundColor: on ? tint(theme.colors.accent, "1f") : "transparent" }}>
              <PressRow theme={theme} label={`${template.name}, ${template.roles.length} roles${tag ? `, ${tag}` : ""}${warning ? `. ${warning}` : ""}`} onPress={() => onPick(template.name)} style={{ gap: 2, paddingHorizontal: SPACING[2], paddingVertical: SPACING[2], borderRadius: RADIUS.md }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>
                  <Text style={[text(theme, "rowTitle"), { fontWeight: on ? "600" : "400", flexShrink: 1 }]} numberOfLines={1}>
                    {template.name}
                  </Text>
                  {changed ? <View accessibilityLabel="changed, not saved" style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.accent }} /> : null}
                  <View style={{ flex: 1 }} />
                  {tag ? <Tag theme={theme} label={tag} /> : null}
                </View>
                <Text style={text(theme, "label", warning ? "statusWarning" : undefined)} numberOfLines={1}>
                  {warning ?? (template.roles.length === 1 ? "1 role" : `${template.roles.length} roles`)}
                </Text>
              </PressRow>
            </View>
          );
        })}
      </View>
      {statuses.length > 0 ? (
        <View style={{ gap: SPACING[1], paddingHorizontal: SPACING[2] }}>
          <Heading theme={theme} title="Harnesses" />
          {statuses.map((status) => (
            <View key={status.name} accessibilityLabel={`${status.name} ${status.version}, ${status.ready ? "ready" : status.version ? "not set up" : "not found"}`} style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], minHeight: 24 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: status.ready ? theme.colors.statusSuccess : "transparent", borderWidth: status.ready ? 0 : 1.5, borderColor: theme.colors.foregroundMuted }} />
              <Text style={text(theme, "label", status.ready ? "foreground" : undefined)}>{status.name}</Text>
              <Text style={[text(theme, "label"), { flex: 1, textAlign: "right" }]} numberOfLines={1}>
                {status.ready ? status.version : status.version ? "not set up" : "not found"}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function usePreview(hash: string, draft: Pins): { diff: DiffLine[]; error: string | null } {
  const call = useRpc(rolePinsPreview);
  const [state, setState] = useState<{ diff: DiffLine[]; error: string | null }>({ diff: [], error: null });
  const wanted = JSON.stringify(draft);
  useEffect(() => {
    if (wanted === "{}") return setState({ diff: [], error: null });
    let live = true;
    const timer = setTimeout(() => {
      call({ hash, changes: draft }).then((r) => live && setState(r.ok ? { diff: r.diff, error: null } : { diff: [], error: r.error }), (error: unknown) => live && setState({ diff: [], error: messageOf(error) }));
    }, PREVIEW_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [hash, wanted]);
  return state;
}

function Facts({ theme, title, children }: { theme: PluginTheme; title: string; children: React.ReactNode }) {
  return (
    <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0, gap: SPACING[1.5] }}>
      <Heading theme={theme} title={title} />
      <View style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: theme.colors.border, overflow: "hidden" }}>{children}</View>
    </View>
  );
}

function FactRow({ theme, first, label, value, onPress, spoken }: { theme: PluginTheme; first: boolean; label: string; value: string; onPress?: () => void; spoken: string }) {
  return (
    <PressRow theme={theme} label={spoken} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], minHeight: 38, paddingHorizontal: SPACING[3], paddingVertical: SPACING[1.5], borderTopWidth: first ? 0 : 1, borderTopColor: theme.colors.border }}>
      <Text style={[text(theme, "rowTitle"), { fontSize: 13, flex: 1, minWidth: 0 }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[text(theme, "label"), { fontVariant: ["tabular-nums"] }]}>{value}</Text>
      {onPress ? <Icon name="ChevronRight" size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} /> : null}
    </PressRow>
  );
}

type Opened = { kind: "role"; role: string } | { kind: "duplicate" } | { kind: "compare" } | { kind: "tiers" } | { kind: "prompt"; path: string } | { kind: "limit"; limit: LimitKey } | null;

function TemplatePage({ theme, template, page, statuses, draft, width, onDraft, onDuplicate, reload }: { theme: PluginTheme; template: Template; page: TemplatesPage; statuses: HarnessStatus[]; draft: Pins; width: number; onDraft: (changes: Pins) => void; onDuplicate: () => void; reload: () => Promise<void> }) {
  const [opened, setOpened] = useState<Opened>(null);
  const close = () => setOpened(null);
  const { harness: defaultHarness, locked } = page.config;
  const { tiers, own, save: saveTiers } = useTiers(defaultHarness);
  const pins = withDraft(page.pins, draft);
  const preset = presetOf(template, pins, tiers);
  const canPreset = (id: Preset) => Object.keys(presetPins(id, template, tiers)).length > 0;
  const same = sameModelRoles(template, pins, page.profiles);
  const role = opened?.kind === "role" ? opened.role : null;
  const key = `${template.name}/${role}`;
  const resolved = role ? resolvePin(pins, page.profiles, template.name, role) : null;
  const pinnable = template.roles.filter((r) => r.session !== "always");
  const done = () => {
    close();
    void reload();
  };
  return (
    <View style={{ width: "100%", maxWidth: CONTENT_MAX, gap: SPACING[4], padding: SPACING[4] }}>
      <View style={{ gap: SPACING[2] }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING[2] }}>
          <Text accessibilityRole="header" style={[text(theme, "detailTitle"), { fontSize: 20, lineHeight: 26, fontWeight: "600" }]}>
            {template.name}
          </Text>
          {template.taskforce ? <Tag theme={theme} label="taskforce" /> : null}
          <View style={{ flex: 1 }} />
          {template.origin === "edited" ? <Button theme={theme} label="Compare with built-in" icon="GitCompare" onPress={() => setOpened({ kind: "compare" })} /> : null}
          <Button theme={theme} label="Duplicate" icon="Copy" onPress={onDuplicate} />
        </View>
        {template.summary ? <Text style={[text(theme, "meta"), { maxWidth: 720 }]}>{template.summary}</Text> : null}
      </View>
      {template.error ? <Notice theme={theme} kind="failed" detail={template.error} /> : null}
      {locked ? (
        <View style={{ flexDirection: "row", gap: SPACING[2], padding: SPACING[3], borderRadius: RADIUS.lg, backgroundColor: tint(theme.colors.statusWarning, "1f") }}>
          <Icon name="Lock" size={ICON_SIZE.sm} color={theme.colors.statusWarning} />
          <Text style={[text(theme, "rowTitle"), { flex: 1 }]}>{`PigMonitor cannot change your config.yaml: ${locked}. Edit it by hand.`}</Text>
        </View>
      ) : null}
      {pinnable.length > 0 ? (
        <View style={{ gap: SPACING[2] }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING[2] }}>
            <Segment theme={theme} label="Preset" options={PRESET_LABELS.map((option) => ({ ...option, disabled: Boolean(locked) || (option.id !== "custom" && !canPreset(option.id)) }))} value={preset ?? "custom"} onPick={(id) => (id === "custom" ? setOpened({ kind: "role", role: pinnable[0].name }) : onDraft(presetPins(id, template, tiers)))} />
            <Button theme={theme} label="Preset models" icon="SlidersHorizontal" onPress={() => setOpened({ kind: "tiers" })} />
          </View>
          <RoleTable theme={theme} template={template} pins={pins} saved={page.pins} profiles={page.profiles} defaultHarness={defaultHarness} wide={width >= TABLE_MIN} locked={Boolean(locked)} onEdit={(name) => setOpened({ kind: "role", role: name })} />
          {same.length > 0 ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2] }}>
              <Icon name="TriangleAlert" size={ICON_SIZE.sm} color={theme.colors.statusWarning} />
              <Text style={[text(theme, "label", "statusWarning"), { flex: 1 }]}>{`${same.join(" and ")} run the same model, so the second opinion is the first one again. Give one of them another model family.`}</Text>
            </View>
          ) : null}
          {template.roles.some((r) => r.session === "founded") ? <Text style={text(theme, "label")}>{`${template.roles.find((r) => r.session === "founded")?.name} uses these settings when an agent calls this team up. Opened by you, it is your own session.`}</Text> : null}
        </View>
      ) : template.error ? null : (
        <RoleTable theme={theme} template={template} pins={pins} saved={page.pins} profiles={page.profiles} defaultHarness={defaultHarness} wide={width >= TABLE_MIN} locked onEdit={() => undefined} />
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING[4] }}>
        {template.prompts.length > 0 ? (
          <Facts theme={theme} title="Prompts">
            {template.prompts.map((prompt, i) => (
              <FactRow key={prompt.path} theme={theme} first={i === 0} label={prompt.path.split("/").pop() ?? prompt.path} value={prompt.bytes >= 1024 ? `${(prompt.bytes / 1024).toFixed(1)} KB` : `${prompt.bytes} B`} spoken={`Prompt ${prompt.path}`} onPress={() => setOpened({ kind: "prompt", path: prompt.path })} />
            ))}
          </Facts>
        ) : null}
        {template.error ? null : (
          <Facts theme={theme} title="Limits">
            {LIMIT_KEYS.map((limit, i) => {
              const value = template.limits[limit] ?? "none";
              const words = value === "none" ? "no limit" : `${value} ${LIMIT_WORDS[limit].unit}`;
              return <FactRow key={limit} theme={theme} first={i === 0} label={LIMIT_WORDS[limit].label} value={words} spoken={`${LIMIT_WORDS[limit].label}: ${words}. Change`} onPress={() => setOpened({ kind: "limit", limit })} />;
            })}
          </Facts>
        )}
      </View>
      {resolved && role ? (
        <PinEditor theme={theme} title={key} open pin={pins[key] ?? {}} effective={{ harness: resolved.harness.value, model: resolved.model.value, thinking: resolved.thinking.value }} defaultHarness={defaultHarness} statuses={statuses} others={pinnable.filter((r) => r.name !== role).map((r) => ({ key: `${template.name}/${r.name}`, label: r.name }))} onChange={(pin) => onDraft({ [key]: pin })} onCopy={(other) => onDraft({ [other]: pins[key] ?? {} })} onClose={close} />
      ) : null}
      <CompareDialog theme={theme} template={template.name} open={opened?.kind === "compare"} onClose={close} />
      <PromptDialog theme={theme} template={template.name} path={opened?.kind === "prompt" ? opened.path : null} onClose={close} onSaved={done} />
      <LimitDialog theme={theme} template={template.name} limit={opened?.kind === "limit" ? opened.limit : null} value={opened?.kind === "limit" ? (template.limits[opened.limit] ?? "none") : ""} onClose={close} onSaved={done} />
      <TiersDialog theme={theme} tiers={tiers} own={own} defaultHarness={defaultHarness} statuses={statuses} open={opened?.kind === "tiers"} onClose={close} onSave={saveTiers} />
    </View>
  );
}

function SaveBar({ theme, page, view, draft, narrow, onDiscard, onSaved }: { theme: PluginTheme; page: TemplatesPage; view: PigView; draft: Pins; narrow: boolean; onDiscard: () => void; onSaved: () => Promise<void> }) {
  const save = useRpc(rolePinsSave);
  const step = useRpc(stepIn);
  const toast = useToast();
  const [busy, setBusy] = useState<"save" | "reload" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [diffOpen, setDiffOpen] = useState(!narrow);
  const { diff, error: refused } = usePreview(page.config.hash, draft);
  const keys = Object.keys(draft);
  const pins = withDraft(page.pins, draft);
  const running = runnersOf(view, keys);
  const reloads = running.filter((runner) => reloadable(runner, pins));
  const stuck = running.length - reloads.length;
  const put = async (reload: boolean) => {
    setBusy(reload ? "reload" : "save");
    setError(null);
    try {
      const r = await save({ hash: page.config.hash, changes: draft });
      if (!r.ok) return setError(r.error);
      const refusals: string[] = [];
      if (reload) {
        for (const runner of reloads) {
          const s = await step({ verb: "reload", id: runner.id });
          if (!s.ok) refusals.push(`${runner.name}: ${s.error}`);
        }
      }
      if (refusals.length > 0) toast.error(`Saved, but not reloaded: ${refusals.join("; ")}`);
      else toast.show(reload ? `Saved. ${reloads.length === 1 ? `${reloads[0].name} reloads` : `${reloads.length} workers reload`} when their turn ends.` : "Saved. Workers started from now on use it.", { variant: "success" });
      await onSaved();
    } catch (thrown) {
      setError(messageOf(thrown));
    } finally {
      setBusy(null);
    }
  };
  const wrong = error ?? refused;
  return (
    <View style={{ gap: SPACING[2], padding: SPACING[3], borderTopWidth: 1, borderTopColor: theme.colors.border, backgroundColor: theme.colors.surface1 }}>
      {diffOpen && diff.length > 0 ? (
        <View style={{ maxWidth: CONTENT_MAX }}>
          <Diff theme={theme} lines={diff} />
        </View>
      ) : null}
      {wrong ? (
        <Text accessibilityLiveRegion="polite" selectable style={text(theme, "meta", "statusDanger")}>
          {wrong}
        </Text>
      ) : null}
      {stuck > 0 ? <Text style={text(theme, "label", "statusWarning")}>{`${stuck === 1 ? "1 worker runs" : `${stuck} workers run`} on another harness and cannot be reloaded. Stop ${stuck === 1 ? "it" : "them"} and start new ones to change that.`}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING[2] }}>
        <PressRow theme={theme} expanded={diffOpen} label={`${diffOpen ? "Hide" : "Show"} what will change in config.yaml`} onPress={() => setDiffOpen((is) => !is)} style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5], minHeight: 32, paddingHorizontal: SPACING[2], borderRadius: RADIUS.md, flexShrink: 1 }}>
          <Icon name={diffOpen ? "ChevronDown" : "ChevronRight"} size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />
          <Text style={[text(theme, "rowTitle"), { flexShrink: 1 }]} numberOfLines={1}>{`${keys.length === 1 ? "1 role" : `${keys.length} roles`} changed`}</Text>
          {narrow ? null : (
            <Text style={[text(theme, "label"), { flexShrink: 1 }]} numberOfLines={1}>
              in ~/.piggery/config.yaml, which is backed up first
            </Text>
          )}
        </PressRow>
        <View style={{ flex: 1 }} />
        <Button theme={theme} label="Discard" disabled={busy !== null} onPress={onDiscard} />
        {reloads.length > 0 ? <Button theme={theme} label={`Save and reload ${reloads.length}`} icon="RotateCw" busy={busy === "reload"} disabled={busy !== null || refused !== null} onPress={() => void put(true)} /> : null}
        <Button theme={theme} label="Save" icon="Save" tone="primary" busy={busy === "save"} disabled={busy !== null || refused !== null} onPress={() => void put(false)} />
      </View>
    </View>
  );
}

export interface TemplatesState {
  picked: string | null;
  draft: Pins;
}

export const NO_TEMPLATES_STATE: TemplatesState = { picked: null, draft: {} };

type SetState = (next: (now: TemplatesState) => TemplatesState) => void;

function Loaded({ theme, view, width, data, state, setState }: { theme: PluginTheme; view: PigView; width: number; data: TemplatesData & { page: TemplatesPage }; state: TemplatesState; setState: SetState }) {
  const { page, statuses, reload } = data;
  const { picked, draft } = state;
  const setPicked = (name: string | null) => setState((now) => ({ ...now, picked: name }));
  const setDraft = (next: (draft: Pins) => Pins) => setState((now) => ({ ...now, draft: next(now.draft) }));
  const [copying, setCopying] = useState<string | null>(null);
  const toast = useToast();
  const split = width >= SPLIT_MIN;
  const inUse = view.all.dirs.flatMap((dir) => dir.blocks.map((block) => block.head?.template));
  const first = page.templates.find((t) => inUse.includes(t.name)) ?? page.templates[0];
  const template = page.templates.find((t) => t.name === picked) ?? (split ? first : undefined);
  const pins = withDraft(page.pins, draft);
  const change = (changes: Pins) => setDraft((now) => draftWith(page.pins, now, changes));
  const list = <TemplateList theme={theme} page={page} pins={pins} draft={draft} statuses={statuses} selected={split ? (template?.name ?? null) : null} onPick={setPicked} onNew={() => setCopying((template ?? first)?.name ?? null)} />;
  const pane = split ? width - LIST_W : width;
  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <View style={{ flex: 1, flexDirection: "row", minHeight: 0 }}>
        {split ? (
          <View style={{ width: LIST_W, borderRightWidth: 1, borderRightColor: theme.colors.border }}>
            <ScrollView>{list}</ScrollView>
          </View>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <ScrollView key={template?.name ?? "list"} contentContainerStyle={{ paddingBottom: SPACING[6] }}>
            {!split && template ? (
              <PressRow theme={theme} label="Back to the templates" onPress={() => setPicked(null)} style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1], alignSelf: "flex-start", minHeight: 40, marginLeft: SPACING[2], marginTop: SPACING[2], paddingHorizontal: SPACING[2], borderRadius: RADIUS.md }}>
                <Icon name="ChevronLeft" size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />
                <Text style={text(theme, "meta")}>Templates</Text>
              </PressRow>
            ) : null}
            {template ? <TemplatePage key={template.name} theme={theme} template={template} page={page} statuses={statuses} draft={draft} width={pane - SPACING[4] * 2} onDraft={change} onDuplicate={() => setCopying(template.name)} reload={reload} /> : list}
          </ScrollView>
        </View>
      </View>
      {Object.keys(draft).length > 0 ? (
        <SaveBar
          theme={theme}
          page={page}
          view={view}
          draft={draft}
          narrow={!split}
          onDiscard={() => setDraft(() => ({}))}
          onSaved={async () => {
            await reload();
            setDraft(() => ({}));
          }}
        />
      ) : null}
      <DuplicateDialog
        theme={theme}
        from={copying ?? ""}
        names={page.templates.map((t) => t.name)}
        open={copying !== null}
        onClose={() => setCopying(null)}
        onMade={(name) => {
          setCopying(null);
          toast.show(`Made ${name}.`, { variant: "success" });
          void reload().then(() => setPicked(name));
        }}
      />
    </View>
  );
}

// `state` is kept by the screen, so an edit that is not saved yet is still there after a look at another tab.
export function TemplatesPane({ theme, view, width, state, setState }: { theme: PluginTheme; view: PigView; width: number; state: TemplatesState; setState: SetState }) {
  const catalogs = useCatalogs();
  const data = useTemplates();
  const { page, error } = data;
  if (width === 0) return <View style={{ flex: 1 }} />;
  if (!page) return <Notice theme={theme} kind={error ? error.code : "loading"} detail={error?.message} />;
  if (page.templates.length === 0) return <Notice theme={theme} kind="empty" detail="piggery has no templates here yet. Any piggery command unpacks its own." />;
  return (
    <CatalogsContext.Provider value={catalogs}>
      {error ? <Text style={[text(theme, "label", "statusWarning"), { paddingHorizontal: SPACING[4], paddingTop: SPACING[2] }]}>{`Showing the last read: ${error.message}`}</Text> : null}
      <Loaded theme={theme} view={view} width={width} data={{ ...data, page }} state={state} setState={setState} />
    </CatalogsContext.Provider>
  );
}
