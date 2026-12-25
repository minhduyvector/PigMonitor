import type { PluginTheme } from "@getpaseo/plugin";
import { FlatList, Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, useWindowDimensions, View } from "react-native";
import type { HarnessModel } from "../../shared/piggery/templates.ts";
import { Button } from "../kit/button.tsx";
import { Field } from "../kit/field.tsx";
import { hovered } from "../kit/press.tsx";
import { ThinkingMeter } from "../kit/thinking.tsx";
import { accentInk, ICON_SIZE, RADIUS, SPACING, text, tint } from "../kit/theme.ts";
import { matching, sizeWord } from "./draft.ts";

const MODEL_ROW = 44;

function ModelRow({ theme, model, on, onPress }: { theme: PluginTheme; model: HarnessModel; on: boolean; onPress: () => void }) {
  const cut = model.id.lastIndexOf("/");
  const word = model.id.slice(cut + 1);
  const under = [cut > 0 ? model.id.slice(0, cut) : "", model.name && model.name.toLowerCase() !== word.toLowerCase() ? model.name : ""].filter(Boolean).join("  ");
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={model.id} style={(state) => ({ height: MODEL_ROW, flexDirection: "row", alignItems: "center", gap: SPACING[2], paddingHorizontal: SPACING[2], borderRadius: RADIUS.md, backgroundColor: on ? tint(theme.colors.accent, "26") : state.pressed || hovered(state) ? theme.colors.surface2 : "transparent" })}>
      <View style={{ width: ICON_SIZE.sm }}>{on ? <Icon name="Check" size={ICON_SIZE.sm} color={accentInk(theme)} /> : null}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={text(theme, "code")} numberOfLines={1}>
          {word}
        </Text>
        {under ? (
          <Text style={[text(theme, "label"), { fontSize: 11, lineHeight: 14 }]} numberOfLines={1}>
            {under}
          </Text>
        ) : null}
      </View>
      {model.context ? <Text style={[text(theme, "label"), { fontVariant: ["tabular-nums"] }]}>{sizeWord(model.context)}</Text> : null}
    </Pressable>
  );
}

export function Label({ theme, title, note }: { theme: PluginTheme; title: string; note?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: SPACING[2] }}>
      <Text style={text(theme, "section")}>{title}</Text>
      {note ? <Text style={[text(theme, "label"), { flexShrink: 1 }]}>{note}</Text> : null}
    </View>
  );
}

export interface ModelPickerProps {
  theme: PluginTheme;
  harness: string;
  // What the harness offers, null while it is being asked.
  models: readonly HarnessModel[] | null;
  error: string | null;
  chosen: string | undefined;
  thinking: string | undefined;
  onModel: (model: HarnessModel) => void;
  onLevel: (model: HarnessModel, level: string) => void;
  // A harness that lists nothing: the name as a person writes it.
  onTyped?: (name: string) => void;
  onAgain?: () => void;
}

// A model and, under it, only the thinking levels that model has.
export function ModelPicker({ theme, harness, models, error, chosen, thinking, onModel, onLevel, onTyped, onAgain }: ModelPickerProps) {
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState("");
  const model = models?.find((m) => m.id === chosen);
  const levels = model?.levels ?? [];
  const list = matching(models ?? [], query);
  const typed = query.trim();
  const unlisted = models !== null && models.length === 0;
  const accent = accentInk(theme);
  return (
    <>
      <View style={{ gap: SPACING[1.5] }}>
        <Label theme={theme} title="Model" note={models && models.length > 0 ? `${list.length} of ${models.length}` : undefined} />
        <Field theme={theme} label="Find a model" icon="Search" value={query} onChange={setQuery} placeholder={unlisted ? "Type the model's name" : "Find a model"} mono onSubmit={() => (unlisted && typed ? onTyped?.(typed) : list.length === 1 ? onModel(list[0]) : undefined)} />
        <View style={{ height: Math.max(MODEL_ROW * 3, Math.min(MODEL_ROW * 7, Math.round(height * 0.36))), borderRadius: RADIUS.md, borderWidth: 1, borderColor: theme.colors.border, overflow: "hidden" }}>
          {models === null ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], padding: SPACING[3] }}>
              <ActivityIndicator size="small" color={theme.colors.foregroundMuted} />
              <Text style={text(theme, "meta")}>{`Asking ${harness} for its models`}</Text>
            </View>
          ) : unlisted ? (
            <View style={{ gap: SPACING[2], padding: SPACING[3], alignItems: "flex-start" }}>
              <Text style={text(theme, "meta", error ? "statusWarning" : undefined)}>{error ?? `PigMonitor cannot list ${harness}'s models. ${onTyped ? `Type the name as ${harness} writes it.` : ""}`}</Text>
              {error && onAgain ? <Button theme={theme} label="Ask again" icon="RotateCw" onPress={onAgain} /> : null}
              {typed && onTyped ? <Button theme={theme} label={`Use ${typed}`} icon="Check" onPress={() => onTyped(typed)} /> : null}
              {chosen ? <Text style={text(theme, "code")}>{`Set now: ${chosen}`}</Text> : null}
            </View>
          ) : list.length === 0 ? (
            <Text style={[text(theme, "meta"), { padding: SPACING[3] }]}>No model with that name.</Text>
          ) : (
            <FlatList
              data={list}
              keyExtractor={(m: HarnessModel) => m.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: SPACING[1] }}
              getItemLayout={(_: unknown, index: number) => ({ length: MODEL_ROW, offset: MODEL_ROW * index + SPACING[1], index })}
              initialScrollIndex={query === "" && chosen ? Math.max(0, list.findIndex((m) => m.id === chosen) - 1) : 0}
              key={`${harness}:${query === "" ? "all" : "found"}`}
              renderItem={({ item }: { item: HarnessModel }) => <ModelRow theme={theme} model={item} on={item.id === chosen} onPress={() => onModel(item)} />}
            />
          )}
        </View>
      </View>
      <View style={{ gap: SPACING[1.5] }}>
        <Label theme={theme} title="Thinking" note={!chosen ? "Pick a model first" : models !== null && !model ? "PigMonitor does not know this model's levels" : model && levels.length === 0 ? "This model has no levels" : undefined} />
        {levels.length > 0 ? (
          <View accessibilityRole="radiogroup" accessibilityLabel="Thinking level" style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACING[1.5] }}>
            {levels.map((level) => {
              const on = level === thinking;
              return (
                <Pressable key={level} onPress={() => model && onLevel(model, level)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={level} style={(state) => ({ flexDirection: "row", alignItems: "center", gap: SPACING[1.5], minHeight: 32, paddingHorizontal: SPACING[2] + 2, borderRadius: RADIUS.md, borderWidth: 1, borderColor: on ? accent : theme.colors.border, backgroundColor: on ? tint(theme.colors.accent, "26") : state.pressed || hovered(state) ? theme.colors.surface2 : "transparent" })}>
                  <ThinkingMeter theme={theme} level={level} height={11} />
                  <Text style={text(theme, "label", on ? "foreground" : "foregroundMuted")}>{level}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </>
  );
}
