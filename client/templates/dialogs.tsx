import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, TextInput } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, useWindowDimensions, View } from "react-native";
import { templateCompare, templateDuplicate, templateLimitsSave, templatePrompt, templatePromptSave } from "../../shared/rpc.ts";
import { TIERS, type DiffLine, type HarnessStatus, type LimitKey, type RolePin, type Tier, type TierPins } from "../../shared/piggery/templates.ts";
import { messageOf } from "../../shared/errors.ts";
import { Actions, Button } from "../kit/button.tsx";
import { Field, Heading, Segment } from "../kit/field.tsx";
import { NO_OUTLINE } from "../kit/platform.ts";
import { PressRow } from "../kit/press.tsx";
import { ThinkingMeter } from "../kit/thinking.tsx";
import { ICON_SIZE, RADIUS, SPACING, text } from "../kit/theme.ts";
import { modelWord } from "../piggery/words.ts";
import { Diff } from "./diff.tsx";
import { PinEditor } from "./pin-editor.tsx";

type Outcome = { ok: true } | { ok: false; error: string };

function useWork(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<Outcome>) => {
    setBusy(true);
    setError(null);
    try {
      const r = await work();
      if (r.ok) onDone();
      else setError(r.error);
    } catch (thrown) {
      setError(messageOf(thrown));
    }
    setBusy(false);
  };
  return { busy, error, run, clear: () => setError(null) };
}

function Wrong({ theme, error }: { theme: PluginTheme; error: string | null }) {
  return error ? (
    <Text accessibilityLiveRegion="polite" selectable style={text(theme, "meta", "statusDanger")}>
      {error}
    </Text>
  ) : null;
}

function Dialog({ theme, title, icon, open, onClose, children }: { theme: PluginTheme; title: string; icon: string; open: boolean; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal title={title} icon={<Icon name={icon} size={ICON_SIZE.md} color={theme.colors.foregroundMuted} />} open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <Modal.Content contentContainerStyle={{ padding: SPACING[4], gap: SPACING[3] }}>{children}</Modal.Content>
    </Modal>
  );
}

export function DuplicateDialog({ theme, from, names, open, onClose, onMade }: { theme: PluginTheme; from: string; names: readonly string[]; open: boolean; onClose: () => void; onMade: (name: string) => void }) {
  const call = useRpc(templateDuplicate);
  const [name, setName] = useState("");
  const work = useWork(() => onMade(name.trim()));
  useEffect(() => {
    if (!open) return;
    let n = 2;
    while (names.includes(`${from}-${n}`)) n++;
    setName(`${from}-${n}`);
    work.clear();
  }, [open, from]);
  const make = () => void work.run(() => call({ from, name: name.trim() }));
  return (
    <Dialog theme={theme} title={`Duplicate ${from}`} icon="Copy" open={open} onClose={onClose}>
      <Text style={text(theme, "meta")}>{`The copy has ${from}'s manifest, prompts and role settings as they are now, and you change it without touching ${from}.`}</Text>
      <Field theme={theme} label="Name of the copy" value={name} onChange={setName} mono autoFocus onSubmit={make} />
      <Wrong theme={theme} error={work.error} />
      <Actions>
        <Button theme={theme} label="Cancel" disabled={work.busy} onPress={onClose} />
        <Button theme={theme} label="Duplicate" icon="Copy" tone="primary" busy={work.busy} disabled={name.trim() === ""} onPress={make} />
      </Actions>
    </Dialog>
  );
}

export function CompareDialog({ theme, template, open, onClose }: { theme: PluginTheme; template: string; open: boolean; onClose: () => void }) {
  const call = useRpc(templateCompare);
  const [state, setState] = useState<{ files: { path: string; diff: DiffLine[] }[] | null; error: string | null }>({ files: null, error: null });
  useEffect(() => {
    if (!open) return;
    let live = true;
    setState({ files: null, error: null });
    call({ template }).then((r) => live && setState(r.ok ? { files: r.files, error: null } : { files: [], error: r.error }), (error: unknown) => live && setState({ files: [], error: messageOf(error) }));
    return () => {
      live = false;
    };
  }, [open, template]);
  return (
    <Dialog theme={theme} title={`${template} against the built-in`} icon="GitCompare" open={open} onClose={onClose}>
      {state.files === null ? <ActivityIndicator size="small" color={theme.colors.foregroundMuted} /> : null}
      <Wrong theme={theme} error={state.error} />
      {state.files?.length === 0 && !state.error ? <Text style={text(theme, "meta")}>It is the same as the built-in of this piggery.</Text> : null}
      {(state.files ?? []).map((file) => (
        <View key={file.path} style={{ gap: SPACING[1.5] }}>
          <Heading theme={theme} title={file.path} note={`+${file.diff.filter((l) => l.kind === "add").length} −${file.diff.filter((l) => l.kind === "remove").length}`} />
          <Diff theme={theme} lines={file.diff} />
        </View>
      ))}
    </Dialog>
  );
}

export function PromptDialog({ theme, template, path, onClose, onSaved }: { theme: PluginTheme; template: string; path: string | null; onClose: () => void; onSaved: () => void }) {
  const { height } = useWindowDimensions();
  const read = useRpc(templatePrompt);
  const save = useRpc(templatePromptSave);
  const [file, setFile] = useState<{ text: string; hash: string } | null>(null);
  const [draft, setDraft] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  const work = useWork(onSaved);
  useEffect(() => {
    if (path === null) return;
    let live = true;
    setFile(null);
    setFailed(null);
    work.clear();
    read({ template, path }).then(
      (r) => {
        if (!live) return;
        if (!r.ok) return setFailed(r.error);
        setFile(r);
        setDraft(r.text);
      },
      (error: unknown) => live && setFailed(messageOf(error)),
    );
    return () => {
      live = false;
    };
  }, [template, path]);
  const dirty = file !== null && draft !== file.text;
  return (
    <Dialog theme={theme} title={path?.split("/").pop() ?? ""} icon="FileText" open={path !== null} onClose={onClose}>
      <Wrong theme={theme} error={failed} />
      {file ? (
        <TextInput accessibilityLabel={`Prompt ${path}`} multiline value={draft} onChangeText={setDraft} scrollEnabled textAlignVertical="top" autoCapitalize="none" autoCorrect={false} spellCheck={false} style={[text(theme, "code"), { height: Math.max(240, Math.round(height * 0.5)), padding: SPACING[3], borderRadius: RADIUS.md, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface0 }, NO_OUTLINE]} />
      ) : failed ? null : (
        <ActivityIndicator size="small" color={theme.colors.foregroundMuted} />
      )}
      <Wrong theme={theme} error={work.error} />
      <Text style={text(theme, "label")}>Teams founded from now on read the new text. A running worker reads it when it is reloaded.</Text>
      <Actions>
        <Button theme={theme} label="Cancel" disabled={work.busy} onPress={onClose} />
        <Button theme={theme} label="Save prompt" icon="Save" tone="primary" busy={work.busy} disabled={!dirty || path === null} onPress={() => file && path && void work.run(() => save({ template, path, hash: file.hash, text: draft }))} />
      </Actions>
    </Dialog>
  );
}

export const LIMIT_WORDS: Record<LimitKey, { label: string; unit: string; hint: string }> = {
  concurrency: { label: "Workers at once", unit: "workers", hint: "How many live workers the team may have." },
  depth: { label: "Spawn depth", unit: "levels", hint: "How long a chain of workers that start workers may get." },
  messages_per_participant_per_minute: { label: "Mail per agent", unit: "a minute", hint: "How many messages one agent may send in a minute." },
  max_respawn_per_hour: { label: "Restarts", unit: "an hour", hint: "How often one worker may be started again in an hour." },
};

export function LimitDialog({ theme, template, limit, value, onClose, onSaved }: { theme: PluginTheme; template: string; limit: LimitKey | null; value: string; onClose: () => void; onSaved: () => void }) {
  const save = useRpc(templateLimitsSave);
  const [number, setNumber] = useState("");
  const [none, setNone] = useState(false);
  const work = useWork(onSaved);
  useEffect(() => {
    if (limit === null) return;
    setNone(value === "none");
    setNumber(value === "none" ? "" : value);
    work.clear();
  }, [limit, value]);
  const next = none ? "none" : number.trim();
  const valid = next === "none" || /^[1-9]\d{0,5}$/.test(next);
  const words = limit ? LIMIT_WORDS[limit] : null;
  const put = () => limit && valid && void work.run(() => save({ template, limits: { [limit]: next } }));
  return (
    <Dialog theme={theme} title={words ? `${words.label} in ${template}` : ""} icon="Gauge" open={limit !== null} onClose={onClose}>
      <Text style={text(theme, "meta")}>{words?.hint}</Text>
      <Segment theme={theme} label="Limit" options={[{ id: "some", label: "A limit" }, { id: "none", label: "No limit" }]} value={none ? "none" : "some"} onPick={(id) => setNone(id === "none")} />
      {none ? null : <Field theme={theme} label={words?.label ?? ""} value={number} onChange={setNumber} placeholder="A whole number from 1" mono onSubmit={put} />}
      <Text style={text(theme, "label")}>It counts for teams founded from now on.</Text>
      <Wrong theme={theme} error={work.error} />
      <Actions>
        <Button theme={theme} label="Cancel" disabled={work.busy} onPress={onClose} />
        <Button theme={theme} label="Save limit" icon="Save" tone="primary" busy={work.busy} disabled={!valid || next === value} onPress={put} />
      </Actions>
    </Dialog>
  );
}

const TIER_WORDS: Record<Tier, { label: string; hint: string }> = {
  strong: { label: "Strong", hint: "Leads; every worker in Strongest" },
  everyday: { label: "Everyday", hint: "Workers in Balanced; leads in Economy" },
  light: { label: "Light", hint: "Workers in Economy" },
  second: { label: "Second opinion", hint: "Reviewers and advisors, best from another model family" },
};

export function TiersDialog({ theme, tiers, own, defaultHarness, statuses, open, onClose, onSave }: { theme: PluginTheme; tiers: TierPins; own: boolean; defaultHarness: string; statuses: HarnessStatus[]; open: boolean; onClose: () => void; onSave: (tiers: TierPins | undefined) => Promise<boolean> }) {
  const [draft, setDraft] = useState<TierPins>(tiers);
  const [editing, setEditing] = useState<Tier | null>(null);
  const work = useWork(onClose);
  useEffect(() => {
    if (!open) return;
    setDraft(tiers);
    setEditing(null);
    work.clear();
  }, [open]);
  const put = (next: TierPins | undefined) => void work.run(async () => ((await onSave(next)) ? { ok: true } : { ok: false, error: "The settings changed elsewhere. Open this again and retry." }));
  const pin: RolePin = editing ? (draft[editing] ?? {}) : {};
  return (
    <>
      <Dialog theme={theme} title="Models behind the presets" icon="SlidersHorizontal" open={open && editing === null} onClose={onClose}>
        <Text style={text(theme, "meta")}>A preset fills a template's roles from these four. It changes nothing until you save the template.</Text>
        <View style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: theme.colors.border, overflow: "hidden" }}>
          {TIERS.map((tier, i) => {
            const set = draft[tier];
            return (
              <PressRow key={tier} theme={theme} label={`${TIER_WORDS[tier].label}: ${set?.model ?? "not set"}. Change`} onPress={() => setEditing(tier)} style={{ flexDirection: "row", alignItems: "center", gap: SPACING[3], minHeight: 56, paddingHorizontal: SPACING[3], paddingVertical: SPACING[2], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: theme.colors.border }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[text(theme, "rowTitle"), { fontWeight: "600" }]}>{TIER_WORDS[tier].label}</Text>
                  <Text style={[text(theme, "label"), { fontSize: 11, lineHeight: 14 }]}>{TIER_WORDS[tier].hint}</Text>
                </View>
                <View style={{ flexShrink: 1, minWidth: 0, alignItems: "flex-end", gap: 3 }}>
                  <Text style={set?.model ? text(theme, "code") : text(theme, "label")} numberOfLines={1}>
                    {set?.model ? `${set.harness} ${modelWord(set.model)}` : "Not set"}
                  </Text>
                  {set?.thinking ? <ThinkingMeter theme={theme} level={set.thinking} height={11} /> : null}
                </View>
                <Icon name="ChevronRight" size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />
              </PressRow>
            );
          })}
        </View>
        <Wrong theme={theme} error={work.error} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING[2] }}>
          {own ? <Button theme={theme} label="Back to the guess" icon="Undo2" disabled={work.busy} onPress={() => put(undefined)} /> : null}
          <View style={{ flex: 1 }} />
          <Button theme={theme} label="Cancel" disabled={work.busy} onPress={onClose} />
          <Button theme={theme} label="Save" icon="Save" tone="primary" busy={work.busy} onPress={() => put(draft)} />
        </View>
      </Dialog>
      <PinEditor theme={theme} title={editing ? `${TIER_WORDS[editing].label} model` : ""} open={open && editing !== null} pin={pin} effective={pin} defaultHarness={defaultHarness} statuses={statuses} onChange={(next) => editing && setDraft((all) => ({ ...all, [editing]: next.model ? next : undefined }))} onClose={() => setEditing(null)} />
    </>
  );
}
