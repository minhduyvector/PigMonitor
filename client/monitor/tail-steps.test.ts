import assert from "node:assert/strict";
import test from "node:test";
import { tailSteps } from "./tail-steps.ts";

test("a tool call keeps the results and errors under it; text, results with no call and the rest stand alone", () => {
  const steps = tailSteps([
    { kind: "result", text: "✓ orphan" },
    { kind: "tool", text: "▸ bash", rest: "ls" },
    { kind: "result", text: "✓ exit 0" },
    { kind: "error", text: "✗ exit 1" },
    { kind: "text", text: "Done." },
    { kind: "result", text: "✓ late" },
  ]);
  assert.deepEqual(
    steps.map((s) => [s.kind, s.line.text, s.kind === "tool" ? s.results.map((r) => r.text) : undefined]),
    [
      ["result", "✓ orphan", undefined],
      ["tool", "▸ bash", ["✓ exit 0", "✗ exit 1"]],
      ["text", "Done.", undefined],
      ["result", "✓ late", undefined],
    ],
  );
});
