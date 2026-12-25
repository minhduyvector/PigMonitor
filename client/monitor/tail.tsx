import type { PluginTheme } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { Text, View } from "react-native";
import { tail } from "../../shared/rpc.ts";
import { BUSY_MS, QUIET_MS, usePoll } from "../kit/poll.ts";
import { ink, MONO, SPACING, text } from "../kit/theme.ts";
import { usePalette } from "../piggery/palette.tsx";
import { tailSteps, tailVerb, tailWords, type TailStep } from "./tail-steps.ts";

const LINES = 40;
const VERB_W = 40;

function Step({ theme, step }: { theme: PluginTheme; step: TailStep }) {
  const palette = usePalette(theme);
  const { foreground, foregroundMuted } = theme.colors;
  const danger = ink(theme, palette.gone);
  const line = { fontFamily: MONO, fontSize: 11.5, lineHeight: 17 };
  if (step.kind === "rule") return <View style={{ height: 1, backgroundColor: theme.colors.border, marginVertical: SPACING[1.5] }} />;
  const verb = tailVerb(step);
  const said = step.kind === "tool" ? (step.line.rest?.trim() ?? "") : `${tailWords(step.line.text)}${step.line.rest ? ` ${step.line.rest.trim()}` : ""}`;
  const colour = step.kind === "error" ? danger : step.kind === "warning" ? ink(theme, palette.waiting) : step.kind === "result" ? foregroundMuted : foreground;
  return (
    <View style={{ flexDirection: "row", gap: SPACING[2] }}>
      <Text style={[line, { width: VERB_W, color: verb === "run" ? ink(theme, palette.working) : step.kind === "error" ? danger : foregroundMuted }]} numberOfLines={1}>
        {verb}
      </Text>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[line, { color: colour }]} numberOfLines={step.kind === "text" || step.kind === "user" ? 6 : 2} selectable>
          {said}
        </Text>
        {step.kind === "tool"
          ? step.results.map((r, i) => (
              <Text key={i} style={[line, { color: r.kind === "error" ? danger : foregroundMuted }]} numberOfLines={2} selectable>
                {tailWords(r.text)}
                {r.rest ? ` ${r.rest.trim()}` : ""}
              </Text>
            ))
          : null}
      </View>
    </View>
  );
}

// The end of an agent's log, newest first, so its live end is in view without scrolling.
export function LiveTail({ theme, id, live }: { theme: PluginTheme; id: string; live: boolean }) {
  const call = useRpc(tail);
  const { value, error } = usePoll(
    async () => {
      const r = await call({ id, lines: LINES });
      return r.ok ? { ok: true as const, value: r.lines } : r;
    },
    id,
    () => (live ? BUSY_MS : QUIET_MS),
  );
  const steps = tailSteps(value ?? []).reverse();
  return (
    <View accessibilityLabel="Tail of the session" style={{ gap: 3 }}>
      {error ? <Text style={text(theme, "label", "statusDanger")}>{error.message}</Text> : null}
      {value === null && !error ? <Text style={text(theme, "label")}>Loading…</Text> : null}
      {value !== null && steps.length === 0 ? <Text style={text(theme, "label")}>No output yet.</Text> : null}
      {steps.map((step, i) => (
        <Step key={steps.length - i} theme={theme} step={step} />
      ))}
    </View>
  );
}
