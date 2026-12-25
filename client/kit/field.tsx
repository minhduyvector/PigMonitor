import type { PluginTheme } from "@getpaseo/plugin";
import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { NO_OUTLINE } from "./platform.ts";
import { hovered } from "./press.tsx";
import { ICON_SIZE, RADIUS, SPACING, text, tint } from "./theme.ts";

export function Field({ theme, label, value, onChange, placeholder, icon, mono, autoFocus, onSubmit }: { theme: PluginTheme; label: string; value: string; onChange: (value: string) => void; placeholder?: string; icon?: string; mono?: boolean; autoFocus?: boolean; onSubmit?: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], minHeight: 36, paddingHorizontal: SPACING[2] + 2, borderRadius: RADIUS.md, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surface0 }}>
      {icon ? <Icon name={icon} size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} /> : null}
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} onSubmitEditing={onSubmit} autoFocus={autoFocus} placeholder={placeholder} placeholderTextColor={theme.colors.foregroundMuted} autoCapitalize="none" autoCorrect={false} spellCheck={false} style={[mono ? text(theme, "code") : text(theme, "rowTitle"), { flex: 1, minWidth: 0, paddingVertical: SPACING[1.5] }, NO_OUTLINE]} />
      {value !== "" && icon === "Search" ? (
        <Pressable onPress={() => onChange("")} accessibilityRole="button" accessibilityLabel="Clear" hitSlop={SPACING[2]}>
          <Icon name="X" size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  disabled?: boolean;
}

// One choice out of a few, side by side: the chosen one filled, no colour of its own.
export function Segment<T extends string>({ theme, label, options, value, onPick, fill }: { theme: PluginTheme; label: string; options: readonly SegmentOption<T>[]; value: T | null; onPick: (id: T) => void; fill?: boolean }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", alignSelf: fill ? "stretch" : "flex-start", maxWidth: "100%", borderRadius: RADIUS.md, borderWidth: 1, borderColor: theme.colors.border, overflow: "hidden" }}>
      {options.map((option, i) => {
        const on = option.id === value;
        return (
          <Pressable
            key={option.id}
            disabled={option.disabled}
            onPress={() => onPick(option.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, disabled: option.disabled }}
            accessibilityLabel={option.label}
            style={(state) => ({ flexGrow: fill ? 1 : 0, flexShrink: 1, alignItems: "center", justifyContent: "center", minHeight: 30, paddingHorizontal: SPACING[3], borderLeftWidth: i === 0 ? 0 : 1, borderLeftColor: theme.colors.border, backgroundColor: on ? tint(theme.colors.accent, "26") : state.pressed || hovered(state) ? theme.colors.surface2 : "transparent", opacity: option.disabled ? 0.4 : 1 })}
          >
            <Text style={[text(theme, "label", on ? "foreground" : "foregroundMuted"), { fontWeight: on ? "600" : "400" }]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Heading({ theme, title, note, right }: { theme: PluginTheme; title: string; note?: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[2], minHeight: 28 }}>
      <Text accessibilityRole="header" style={text(theme, "section")}>
        {title}
      </Text>
      {note ? (
        <Text style={[text(theme, "label"), { flexShrink: 1 }]} numberOfLines={1}>
          {note}
        </Text>
      ) : null}
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}
