import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { claudeModels, HarnessModels, piLevels, piModels } from "./harness-models.ts";

test("pi's levels follow its own rule", () => {
  assert.deepEqual(piLevels({ reasoning: false }), ["off"]);
  assert.deepEqual(piLevels({ reasoning: true }), ["off", "minimal", "low", "medium", "high"]);
  assert.deepEqual(piLevels({ reasoning: true, thinkingLevelMap: { minimal: null, xhigh: "xhigh", max: "max" } }), ["off", "low", "medium", "high", "xhigh", "max"]);
});

test("models are named as config.yaml wants them", () => {
  assert.deepEqual(piModels({ type: "response", command: "get_available_models", data: { models: [{ id: "x/y", provider: "p", name: "Y", reasoning: false, contextWindow: 9 }, { odd: true }] } }), [{ id: "p/x/y", name: "Y", context: 9, levels: ["off"] }]);
  assert.equal(piModels({ type: "extension_ui_request" }), null);
  const answer = { type: "control_response", response: { response: { models: [{ value: "default" }, { value: "opus", displayName: "Opus", supportedEffortLevels: ["low", "max"] }, { value: "old" }] } } };
  assert.deepEqual(claudeModels(answer), [{ id: "opus", name: "Opus", levels: ["low", "max"] }, { id: "old", levels: [] }]);
});

test("it asks the command of the harness's profile once, and again after a failure", async (t) => {
  const home = mkdtempSync(path.join(tmpdir(), "harness-models-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(path.join(home, "harness"));
  const fake = path.join(home, "my-pi");
  const write = (answer: string) => {
    writeFileSync(fake, `#!/bin/sh\necho run >> '${home}/runs'\nread line\necho 'not json'\n${answer}\n`);
    chmodSync(fake, 0o755);
  };
  writeFileSync(path.join(home, "harness", "pi.json"), JSON.stringify({ cmd: fake }));
  const catalog = new HarnessModels(home, 3000);
  write("exit 1");
  assert.equal((await catalog.list("pi")).ok, false);
  write(`echo '{"type":"response","command":"get_available_models","data":{"models":[{"id":"m","provider":"p"}]}}'; sleep 5`);
  assert.deepEqual(await catalog.list("pi"), { ok: true, models: [{ id: "p/m", levels: ["off"] }] });
  write("exit 1");
  assert.equal((await catalog.list("pi")).ok, true);
  assert.equal((await catalog.list("pi", true)).ok, false);
  assert.deepEqual(await catalog.list("codex"), { ok: true, models: [] });
  writeFileSync(path.join(home, "harness", "pi.json"), JSON.stringify({ cmd: path.join(home, "nothing") }));
  const gone = await catalog.list("pi");
  assert.equal(!gone.ok && gone.code, "missing");
});
