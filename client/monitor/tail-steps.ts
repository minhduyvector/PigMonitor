import type { TailKind } from "../../shared/piggery/view.ts";

export interface TailLine {
  kind: TailKind;
  text: string;
  rest?: string;
}

export type TailStep = { kind: "tool"; line: TailLine; results: TailLine[] } | { kind: Exclude<TailKind, "tool">; line: TailLine };

// A tail read as a trail of steps: each tool call keeps the results printed under it; the rest stand on their own.
export function tailSteps(lines: readonly TailLine[]): TailStep[] {
  const steps: TailStep[] = [];
  for (const line of lines) {
    const last = steps[steps.length - 1];
    if (line.kind === "tool") steps.push({ kind: "tool", line, results: [] });
    else if ((line.kind === "result" || line.kind === "error") && last?.kind === "tool") last.results.push(line);
    else steps.push({ kind: line.kind, line });
  }
  return steps;
}

// piggery marks each line with a glyph (▸, ✓, ✗); the trail draws its own marks, so the words start at the first letter or digit.
export function tailWords(text: string): string {
  return text.replace(/^[^\p{L}\p{N}]+/u, "");
}
