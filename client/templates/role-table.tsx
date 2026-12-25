import type { PluginTheme } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import { resolvePin, type Resolved, type RolePin, type Template, type TemplateRole } from "../../shared/piggery/templates.ts";
import { modelWord } from "../piggery/words.ts";
import { PressRow } from "../kit/press.tsx";
import { ThinkingMeter } from "../kit/thinking.tsx";
import { ICON_SIZE, RADIUS, SPACING, text, tint } from "../kit/theme.ts";

type Pins = Readonly<Record<string, RolePin>>;

function sourceWord(key: string, resolved: Record<"harness" | "model" | "thinking", Resolved>): string {
  const from = resolved.model.from ?? resolved.harness.from ?? resolved.thinking.from;
  if (from === null) return "";
  return from === key ? "this role" : from === "profile" ? `harness/${resolved.harness.value}.json` : from;
}

function Value({ theme, value, otherwise }: { theme: PluginTheme; value: string | undefined; otherwise: string }) {
  return (
    <Text style={value ? text(theme, "code") : text(theme, "label")} numberOfLines={1}>
      {value ?? otherwise}
    </Text>
  );
}

function Changed({ theme }: { theme: PluginTheme }) {
  return <View accessibilityLabel="changed, not saved" style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.colors.accent }} />;
}

const COLUMNS = { role: 3, harness: 1.4, model: 3.2, thinking: 1.7, source: 1.9 } as const;

function Cell({ grow, children }: { grow: number; children: React.ReactNode }) {
  return <View style={{ flexGrow: grow, flexShrink: 1, flexBasis: 0, minWidth: 0, flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>{children}</View>;
}

function Role({ theme, role, changed }: { theme: PluginTheme; role: TemplateRole; changed: boolean }) {
  return (
    <View style={{ minWidth: 0, flexShrink: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>
        <Text style={[text(theme, "rowTitle"), { fontWeight: "600", flexShrink: 1 }]} numberOfLines={1}>
          {role.name}
        </Text>
        {changed ? <Changed theme={theme} /> : null}
      </View>
      {role.spawns.length > 0 ? (
        <Text style={[text(theme, "label"), { fontSize: 11, lineHeight: 14 }]} numberOfLines={1}>
          {`starts ${role.spawns.join(", ")}`}
        </Text>
      ) : null}
    </View>
  );
}

const FOUNDER = "Runs whatever session you open the team from";

export function RoleTable({ theme, template, pins, saved, profiles, defaultHarness, wide, locked, onEdit }: { theme: PluginTheme; template: Template; pins: Pins; saved: Pins; profiles: Pins; defaultHarness: string; wide: boolean; locked: boolean; onEdit: (role: string) => void }) {
  const line = { borderTopWidth: 1, borderTopColor: theme.colors.border } as const;
  const rows = template.roles.map((role, i) => {
    const key = `${template.name}/${role.name}`;
    const founder = role.session === "always";
    const resolved = resolvePin(pins, profiles, template.name, role.name);
    const changed = JSON.stringify(pins[key] ?? {}) !== JSON.stringify(saved[key] ?? {});
    const source = sourceWord(key, resolved);
    const label = founder ? `${role.name}. ${FOUNDER}` : `${role.name}: ${resolved.harness.value ?? "your session's harness"}, ${resolved.model.value ?? "your session's model"}, thinking ${resolved.thinking.value ?? "as your session"}. Change`;
    const border = i === 0 && !wide ? null : line;
    if (founder) {
      return wide ? (
        <View key={role.name} accessibilityLabel={label} style={[{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: SPACING[3], paddingHorizontal: SPACING[3], paddingVertical: SPACING[2] }, border]}>
          <Cell grow={COLUMNS.role}>
            <Role theme={theme} role={role} changed={false} />
          </Cell>
          {/* One cell for the last four: the padding stands for the gaps between them, so the first column keeps its width. */}
          <View style={{ flexGrow: COLUMNS.harness + COLUMNS.model + COLUMNS.thinking + COLUMNS.source, flexShrink: 1, flexBasis: 0, minWidth: 0, paddingRight: SPACING[3] * 3 }}>
            <Text style={text(theme, "label")}>{FOUNDER}</Text>
          </View>
        </View>
      ) : (
        <View key={role.name} accessibilityLabel={label} style={[{ minHeight: 60, justifyContent: "center", gap: 3, paddingHorizontal: SPACING[3], paddingVertical: SPACING[2] }, border]}>
          <Role theme={theme} role={{ ...role, spawns: [] }} changed={false} />
          <Text style={text(theme, "label")}>{FOUNDER}</Text>
        </View>
      );
    }
    const thinking = (
      <>
        <ThinkingMeter theme={theme} level={resolved.thinking.value} height={11} />
        <Value theme={theme} value={resolved.thinking.value} otherwise="inherit" />
      </>
    );
    if (!wide) {
      return (
        <PressRow key={role.name} theme={theme} label={label} onPress={locked ? undefined : () => onEdit(role.name)} style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: SPACING[2], paddingHorizontal: SPACING[3], paddingVertical: SPACING[2], ...border }}>
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
            <Role theme={theme} role={{ ...role, spawns: [] }} changed={changed} />
            <Text style={resolved.model.value ? text(theme, "code", "foregroundMuted") : text(theme, "label")} numberOfLines={1}>
              {resolved.model.value ? `${resolved.harness.value ?? defaultHarness} ${modelWord(resolved.model.value)}` : "Same as the session you open it from"}
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: SPACING[1.5] }}>{thinking}</View>
          <Icon name="ChevronRight" size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />
        </PressRow>
      );
    }
    return (
      <PressRow key={role.name} theme={theme} label={label} onPress={locked ? undefined : () => onEdit(role.name)} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: SPACING[3], paddingHorizontal: SPACING[3], paddingVertical: SPACING[2], ...line }}>
        <Cell grow={COLUMNS.role}>
          <Role theme={theme} role={role} changed={changed} />
        </Cell>
        <Cell grow={COLUMNS.harness}>
          <Value theme={theme} value={resolved.harness.value} otherwise="inherit" />
        </Cell>
        <Cell grow={COLUMNS.model}>
          <Value theme={theme} value={resolved.model.value ? modelWord(resolved.model.value) : undefined} otherwise="inherit" />
        </Cell>
        <Cell grow={COLUMNS.thinking}>{thinking}</Cell>
        <Cell grow={COLUMNS.source}>
          <Text style={[text(theme, "label"), { flex: 1 }]} numberOfLines={1}>
            {source || "your session"}
          </Text>
          {locked ? null : <Icon name="ChevronDown" size={ICON_SIZE.sm} color={theme.colors.foregroundMuted} />}
        </Cell>
      </PressRow>
    );
  });
  return (
    <View style={{ borderRadius: RADIUS.lg, borderWidth: 1, borderColor: theme.colors.border, overflow: "hidden" }}>
      {wide ? (
        <View style={{ flexDirection: "row", gap: SPACING[3], paddingHorizontal: SPACING[3], paddingVertical: SPACING[1.5], backgroundColor: tint(theme.colors.foregroundMuted, "12") }}>
          {(["role", "harness", "model", "thinking", "source"] as const).map((name) => (
            <Cell key={name} grow={COLUMNS[name]}>
              <Text style={text(theme, "label")}>{name === "source" ? "Set by" : name[0].toUpperCase() + name.slice(1)}</Text>
            </Cell>
          ))}
        </View>
      ) : null}
      {rows}
    </View>
  );
}
