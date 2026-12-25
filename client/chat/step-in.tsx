import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { MailMessage } from "../../shared/piggery/mail.ts";
import { releasable, type StepIns } from "../../shared/chat/chat-route.ts";
import { mail, models, stepIn, THINKING_LEVELS } from "../../shared/rpc.ts";
import type { MenuItem } from "../kit/menu.tsx";
import { Actions, Button } from "../kit/button.tsx";
import { ConfirmDialog } from "../kit/confirm.tsx";
import { ICON_SIZE, RADIUS, SPACING, text, tint } from "../kit/theme.ts";
import { QUIET_MS, usePoll } from "../kit/poll.ts";
import { HARNESSES, type HarnessModel } from "../../shared/piggery/templates.ts";
import { modelWord } from "../piggery/words.ts";
import { useCatalogs } from "../templates/data.ts";
import { pinFor } from "../templates/draft.ts";
import { ModelPicker } from "../templates/model-picker.tsx";

export type StepInDialog = "kill" | "model" | "resume" | "release" | null;

type ThinkingLevel = (typeof THINKING_LEVELS)[number];

type StepInInput = { verb: "kill" | "resume" | "release" | "retry" | "reload"; id: string } | { verb: "model"; id: string; model?: string; thinking?: ThinkingLevel };

interface StepInNote {
  text: string;
  error: boolean;
}

export interface StepIn {
  busy: boolean;
  note: StepInNote | null;
  dismiss: () => void;
  run: (input: StepInInput) => Promise<boolean>;
}

export function useStepIn(name: string, onDone: () => void): StepIn {
  const call = useRpc(stepIn);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<StepInNote | null>(null);
  return {
    busy,
    note,
    dismiss: () => setNote(null),
    run: async (input) => {
      setBusy(true);
      setNote(null);
      const r = await call(input);
      setNote(r.ok ? { text: (r.said || `${input.verb} done.`).replaceAll(input.id, name), error: false } : { text: r.error.replaceAll(input.id, name), error: true });
      setBusy(false);
      onDone();
      return r.ok;
    },
  };
}

export function useHeld(id: string, bump: number): MailMessage[] {
  const call = useRpc(mail);
  const { value } = usePoll(
    async () => {
      const r = await call({ participant: id, held: true, limit: 50 });
      return r.ok ? { ok: true as const, value: r.messages.filter((m) => releasable(m, r.teams)) } : r;
    },
    `held:${id}:${bump}`,
    () => QUIET_MS,
  );
  return value ?? [];
}

export function stepInItems(theme: PluginTheme, steps: StepIns, held: number, busy: boolean, open: (dialog: Exclude<StepInDialog, null>) => void, run: (verb: "retry" | "reload") => void): MenuItem[] {
  const muted = theme.colors.foregroundMuted;
  const icon = (name: string, colour = muted) => <Icon name={name} size={ICON_SIZE.md} color={colour} />;
  const items: MenuItem[] = [];
  if (steps.model) items.push({ id: "model", label: "Switch model or thinking…", icon: icon("Cpu"), disabled: busy, onSelect: () => open("model") });
  if (steps.retry) items.push({ id: "retry", label: "Retry (tells it to continue)", icon: icon("RotateCw"), disabled: busy, onSelect: () => run("retry") });
  if (steps.reload) items.push({ id: "reload", label: "Reload when its turn ends", icon: icon("RefreshCw"), disabled: busy, onSelect: () => run("reload") });
  if (steps.resume) items.push({ id: "resume-team", label: "Resume in its team…", icon: icon("RotateCcw"), disabled: busy, onSelect: () => open("resume") });
  if (held > 0) items.push({ id: "release", label: `Release held mail (${held})…`, icon: icon("MailCheck"), disabled: busy, onSelect: () => open("release") });
  if (steps.kill) items.push({ id: "kill", label: "Kill worker…", icon: icon("OctagonX", theme.colors.statusDanger), disabled: busy, onSelect: () => open("kill") });
  return items;
}

export function KillDialog({ theme, name, open, step, onClose }: { theme: PluginTheme; name: string; open: boolean; step: StepIn & { id: string }; onClose: () => void }) {
  return (
    <ConfirmDialog theme={theme} title={`Kill ${name}?`} icon="OctagonX" tone="danger" confirmLabel={`Kill ${name}`} busy={step.busy} open={open} onConfirm={() => void step.run({ verb: "kill", id: step.id }).then(onClose)} onClose={onClose}>
      <Text style={text(theme, "rowTitle")}>piggery ends its process group now (SIGKILL). The turn it is on is lost and its mail stays unacked.</Text>
      <Text style={text(theme, "meta")}>Resume in its team starts it again in the same session.</Text>
    </ConfirmDialog>
  );
}

export function ResumeDialog({ theme, name, open, step, onClose }: { theme: PluginTheme; name: string; open: boolean; step: StepIn & { id: string }; onClose: () => void }) {
  return (
    <ConfirmDialog theme={theme} title={`Resume ${name}?`} icon="RotateCcw" tone="primary" confirmLabel={`Resume ${name}`} busy={step.busy} open={open} onConfirm={() => void step.run({ verb: "resume", id: step.id }).then(onClose)} onClose={onClose}>
      <Text style={text(theme, "rowTitle")}>piggery starts it again in its session, with its stored model and thinking level. That is a new paid run.</Text>
      <Text style={text(theme, "meta")}>It reads its pending mail first; it gets no new task.</Text>
    </ConfirmDialog>
  );
}

// The models piggery can switch this worker to, with what the harness says about each: its context and the levels it has.
function useSwitchable(id: string, harness: string, open: boolean): { models: HarnessModel[] | null; error: string | null } {
  const call = useRpc(models);
  const catalogs = useCatalogs();
  const [state, setState] = useState<{ list: string[] | null; error: string | null }>({ list: null, error: null });
  useEffect(() => {
    if (!open) return;
    let live = true;
    setState({ list: null, error: null });
    catalogs.ask(harness);
    void call({ id }).then((r) => live && setState(r.ok ? { list: r.models, error: null } : { list: [], error: r.error }));
    return () => {
      live = false;
    };
  }, [id, open]);
  const known = catalogs.of(harness).models;
  const waits = (HARNESSES as readonly string[]).includes(harness) && known === null;
  if (state.list === null || waits) return { models: null, error: null };
  return { models: state.list.map((model) => known?.find((m) => m.id === model) ?? { id: model, levels: [...THINKING_LEVELS] }), error: state.error };
}

export function ModelDialog({ theme, name, harness, current, thinking, open, step, onClose }: { theme: PluginTheme; name: string; harness: string; current: string | undefined; thinking: string | undefined; open: boolean; step: StepIn & { id: string }; onClose: () => void }) {
  const { models: offered, error } = useSwitchable(step.id, harness, open);
  const [pick, setPick] = useState<{ model?: string; thinking?: string }>({});
  useEffect(() => {
    if (open) setPick({});
  }, [open]);
  const now = offered?.find((m) => m.id === current) ?? offered?.find((m) => modelWord(m.id) === modelWord(current));
  const model = pick.model ?? now?.id;
  const level = pick.thinking ?? thinking;
  const change = { ...(model && model !== now?.id ? { model } : {}), ...(level && level !== thinking ? { thinking: level as ThinkingLevel } : {}) };
  const choose = (chosen: HarnessModel, wanted: string | undefined) => {
    const next = pinFor(harness, chosen, wanted);
    setPick({ model: next.model, thinking: next.thinking });
  };
  return (
    <Modal title={`What ${name} runs on`} icon={<Icon name="Cpu" size={ICON_SIZE.md} color={theme.colors.foregroundMuted} />} open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <Modal.Content scrollable={false} contentContainerStyle={{ padding: SPACING[4], gap: SPACING[3] }}>
        <ModelPicker key={step.id} theme={theme} harness={harness} models={offered} error={error} chosen={model} thinking={level} onModel={(m) => choose(m, level)} onLevel={(m, l) => choose(m, l)} />
        <Text style={text(theme, "label")}>It switches from its next turn and keeps its context. The harness stays the same while it lives.</Text>
        <Actions>
          <Button theme={theme} label="Cancel" onPress={onClose} />
          <Button theme={theme} label="Switch" icon="Check" tone="primary" busy={step.busy} disabled={!change.model && !change.thinking} onPress={() => void step.run({ verb: "model", id: step.id, ...change }).then(onClose)} />
        </Actions>
      </Modal.Content>
    </Modal>
  );
}

export function ReleaseDialog({ theme, held, open, step, onClose }: { theme: PluginTheme; held: MailMessage[]; open: boolean; step: StepIn; onClose: () => void }) {
  return (
    <Modal title="Held mail" icon={<Icon name="MailCheck" size={ICON_SIZE.md} color={theme.colors.foregroundMuted} />} open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <Modal.Content contentContainerStyle={{ padding: SPACING[3], gap: SPACING[2] }}>
        {held.length === 0 ? <Text style={text(theme, "meta")}>Nothing is held now.</Text> : null}
        {held.map((m) => (
          <View key={m.id} style={{ gap: SPACING[1], padding: SPACING[2], borderWidth: 1, borderColor: theme.colors.border, borderRadius: RADIUS.lg }}>
            <Text style={text(theme, "label")} numberOfLines={1}>{`#${m.seq} ${m.from_name} → ${m.to_name} · held: ${m.held}`}</Text>
            <Text style={text(theme, "rowTitle")} numberOfLines={3}>
              {m.body}
            </Text>
            <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
              <Button theme={theme} label="Release" icon="Send" busy={step.busy} onPress={() => void step.run({ verb: "release", id: m.id })} />
            </View>
          </View>
        ))}
      </Modal.Content>
    </Modal>
  );
}

export function StepInNotice({ theme, note, onDismiss, inline }: { theme: PluginTheme; note: StepInNote; onDismiss: () => void; inline?: boolean }) {
  const colour = note.error ? theme.colors.statusDanger : theme.colors.foregroundMuted;
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], paddingHorizontal: inline ? 0 : SPACING[4], paddingVertical: SPACING[2], borderTopWidth: inline ? 0 : 1, borderTopColor: theme.colors.border, backgroundColor: inline ? "transparent" : note.error ? tint(theme.colors.statusDanger, "14") : theme.colors.surface0 }}>
      <Icon name={note.error ? "TriangleAlert" : "Check"} size={ICON_SIZE.sm} color={colour} />
      <Text selectable style={[text(theme, "label"), { flex: 1, minWidth: 0, color: note.error ? theme.colors.statusDanger : theme.colors.foreground }]}>
        {note.text}
      </Text>
      <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={SPACING[2]}>
        <Icon name="X" size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />
      </Pressable>
    </View>
  );
}
