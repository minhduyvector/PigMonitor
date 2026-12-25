import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, Modal } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { View } from "react-native";
import type { HarnessStatus, RolePin } from "../../shared/piggery/templates.ts";
import { Button } from "../kit/button.tsx";
import { Segment } from "../kit/field.tsx";
import { ICON_SIZE, SPACING } from "../kit/theme.ts";
import { useCatalog } from "./data.ts";
import { pinFor } from "./draft.ts";
import { Label, ModelPicker } from "./model-picker.tsx";

export interface PinEditorProps {
  theme: PluginTheme;
  title: string;
  open: boolean;
  pin: RolePin;
  // What the role runs with this pin, so an entry like `slp/*` still shows its model as the chosen one.
  effective: RolePin;
  defaultHarness: string;
  statuses: HarnessStatus[];
  others?: { key: string; label: string }[];
  onChange: (pin: RolePin) => void;
  onCopy?: (key: string) => void;
  onClose: () => void;
}

// Harness, model and thinking level of one role. Only what the harness itself offers can be picked: piggery's check does not look at these, a wrong one fails when the worker starts.
export function PinEditor({ theme, title, open, pin, effective, defaultHarness, statuses, others = [], onChange, onCopy, onClose }: PinEditorProps) {
  const catalogs = useCatalog();
  const [harness, setHarness] = useState(effective.harness ?? defaultHarness);
  useEffect(() => {
    if (!open) return;
    setHarness(effective.harness ?? defaultHarness);
  }, [open, title]);
  useEffect(() => {
    if (open) catalogs.ask(harness);
  }, [open, harness, catalogs]);
  const { models, error } = catalogs.of(harness);
  const chosen = effective.harness === harness || (!effective.harness && harness === defaultHarness) ? effective.model : undefined;
  const ready = statuses.filter((status) => status.ready).map((status) => status.name);
  const shown = [...new Set([...(ready.length > 0 ? ready : [defaultHarness]), harness])];
  return (
    <Modal title={title} icon={<Icon name="Cpu" size={ICON_SIZE.md} color={theme.colors.foregroundMuted} />} open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <Modal.Content scrollable={false} contentContainerStyle={{ padding: SPACING[4], gap: SPACING[3] }}>
        <View style={{ gap: SPACING[1.5] }}>
          <Label theme={theme} title="Harness" />
          <Segment theme={theme} label="Harness" fill options={shown.map((id) => ({ id, label: id }))} value={harness} onPick={setHarness} />
        </View>
        <ModelPicker
          key={`${title}:${harness}`}
          theme={theme}
          harness={harness}
          models={models}
          error={error}
          chosen={chosen}
          thinking={effective.thinking}
          onModel={(model) => onChange(pinFor(harness, model, effective.thinking))}
          onLevel={(model, level) => onChange(pinFor(harness, model, level))}
          onTyped={(model) => onChange({ harness, model })}
          onAgain={() => catalogs.ask(harness, true)}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACING[2] }}>
          <Button theme={theme} label="Reset to inherit" icon="Undo2" disabled={!pin.harness && !pin.model && !pin.thinking} onPress={() => onChange({})} />
          {onCopy && pin.model ? others.map((other) => <Button key={other.key} theme={theme} label={`Use for ${other.label}`} icon="Copy" onPress={() => onCopy(other.key)} />) : null}
          <View style={{ flex: 1 }} />
          <Button theme={theme} label="Done" tone="primary" onPress={onClose} />
        </View>
      </Modal.Content>
    </Modal>
  );
}
