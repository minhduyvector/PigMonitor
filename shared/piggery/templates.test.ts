import assert from "node:assert/strict";
import test from "node:test";
import { guessTiers, presetOf, presetPins, resolvePin, sameModelRoles, type HarnessModel, type Template, type TemplateRole } from "./templates.ts";

const role = (name: string, more: Partial<TemplateRole> = {}): TemplateRole => ({ name, description: "", session: "never", spawns: [], prompt: `prompts/${name}.md`, ...more });
const template = (name: string, roles: TemplateRole[]): Template => ({ name, summary: "", origin: "builtin", taskforce: false, roles, limits: {}, timers: [], prompts: [] });

const slp = template("slp", [role("supervisor", { session: "always", spawns: ["lead"] }), role("lead", { spawns: ["peer"] }), role("peer"), role("reviewer")]);
const lenses = template("dual-lens", [role("lead", { session: "founded", spawns: ["lens-a", "lens-b"] }), role("lens-a", { prompt: "lens.md" }), role("lens-b", { prompt: "lens.md" })]);

test("each field comes from the first entry that sets it, then from the harness's profile", () => {
  const pins = { "slp/lead": { model: "m1" }, "slp/*": { harness: "pi", model: "m2" }, lead: { thinking: "low" }, "*": { thinking: "max" } };
  assert.deepEqual(resolvePin(pins, {}, "slp", "lead"), { harness: { value: "pi", from: "slp/*" }, model: { value: "m1", from: "slp/lead" }, thinking: { value: "low", from: "lead" } });
  assert.deepEqual(resolvePin({ a: { harness: "claude" } }, { claude: { model: "opus" }, pi: { model: "x" } }, "slp", "a"), { harness: { value: "claude", from: "a" }, model: { value: "opus", from: "profile" }, thinking: { from: null } });
  assert.deepEqual(resolvePin({}, { pi: { model: "x" } }, "slp", "peer").model, { from: null });
});

test("two roles on one prompt are told apart by their model alone", () => {
  assert.deepEqual(sameModelRoles(lenses, {}, {}), ["lens-a", "lens-b"]);
  assert.deepEqual(sameModelRoles(lenses, { "dual-lens/lens-b": { harness: "pi", model: "gpt" } }, {}), []);
  assert.deepEqual(sameModelRoles(slp, {}, {}), []);
});

const MODELS: HarnessModel[] = ["cliproxyapi/claude-opus-4-8", "cliproxyapi/claude-opus-5-6", "x/claude-opus-5-6-long-name", "cliproxyapi/claude-sonnet-5", "cliproxyapi/claude-sonnet-5-6", "cliproxyapi/claude-haiku-4-5-20251001", "cliproxyapi/claude-haiku-5-5", "cliproxyapi/gpt-6.3-astra", "cliproxyapi/gpt-6.1", "ollama-cloud/gpt-oss:120b"].map((id) => ({ id, levels: ["low", "high"] }));

test("tiers are guessed from the newest of each family, at a level it has", () => {
  assert.deepEqual(guessTiers("pi", MODELS), {
    strong: { harness: "pi", model: "cliproxyapi/claude-opus-5-6", thinking: "high" },
    everyday: { harness: "pi", model: "cliproxyapi/claude-sonnet-5-6", thinking: "low" },
    light: { harness: "pi", model: "cliproxyapi/claude-haiku-5-5", thinking: "low" },
    second: { harness: "pi", model: "cliproxyapi/gpt-6.3-astra", thinking: "low" },
  });
  assert.deepEqual(guessTiers("codex", []), {});
  const claude = guessTiers("claude", [{ id: "opus", name: "Opus 5.6", levels: ["high"] }, { id: "claude-opus-5-5", name: "Opus 5.5", levels: ["high"] }, { id: "claude-haiku-4-5-20251001", name: "Haiku 4.5", levels: [] }, { id: "haiku", name: "Haiku 5.5", levels: ["low"] }]);
  assert.deepEqual(claude, { strong: { harness: "claude", model: "opus", thinking: "high" }, light: { harness: "claude", model: "haiku", thinking: "low" } });
});

test("a preset sets every role a pin can reach, and is recognised again", () => {
  const tiers = guessTiers("pi", MODELS);
  const pins = presetPins("balanced", slp, tiers);
  assert.deepEqual(Object.entries(pins).map(([key, pin]) => [key, pin.model?.split("/")[1]]), [["slp/lead", "claude-opus-5-6"], ["slp/peer", "claude-sonnet-5-6"], ["slp/reviewer", "gpt-6.3-astra"]]);
  assert.equal(presetOf(slp, pins, tiers), "balanced");
  assert.equal(presetOf(slp, { ...pins, "slp/peer": { thinking: "low" } }, tiers), null);
  assert.equal(presetOf(slp, {}, tiers), null);
  assert.deepEqual(sameModelRoles(lenses, presetPins("strongest", lenses, tiers), {}), []);
});
