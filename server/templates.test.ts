import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { parse } from "yaml";
import { runPiggery } from "./piggery.ts";
import { writeLimits } from "./manifest-edit.ts";
import { harnessStatusOf, Templates } from "./templates.ts";

const CONFIG = "# mine\nharness: pi\nroles:\n  duo/helper: {harness: pi, model: a/b}\n";
const MANIFEST = `# two of them
template: duo
summary: "One asks, one helps."
auto_join_role: asker   # the founder
roles:
  asker:
    description: Asks.
    instructions_file: prompts/duo/asker.md
    can_spawn: [helper]
  helper:
    description: Helps.
    instructions_file: prompts/duo/helper.md
    can_spawn: []
timers:
  - {on: helper, notify: reports_to, working_for: 20m}
  - {on: asker, every: 30m}
limits:                  # none: no limit
  depth: 2                 # how deep
  max_respawn_per_hour: none
`;

// Stands in for piggery: `check` refuses a file with the word "refused" in it.
const FAKE = `#!/bin/sh
if [ "$1" = check ]; then
  if grep -rqs refused "$PIG/config.yaml" "$PIG/templates"; then echo '{"errors":["config.yaml: refused"],"warnings":[]}'; exit 1; fi
  echo '{"errors":[],"warnings":[]}'
fi
`;

function setUp(t: TestContext): { home: string; store: Templates } {
  const home = mkdtempSync(path.join(tmpdir(), "templates-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(path.join(home, "templates", "duo", "prompts", "duo"), { recursive: true });
  writeFileSync(path.join(home, "config.yaml"), CONFIG, { mode: 0o600 });
  writeFileSync(path.join(home, "templates", "duo", "manifest.yaml"), MANIFEST);
  for (const role of ["asker", "helper"]) writeFileSync(path.join(home, "templates", "duo", "prompts", "duo", `${role}.md`), `You are the ${role}.\n`);
  const bin = path.join(home, "piggery");
  writeFileSync(bin, FAKE.replaceAll("$PIG", home));
  chmodSync(bin, 0o755);
  return { home, store: new Templates(home, async () => bin) };
}

async function pageOf(store: Templates) {
  const page = await store.page();
  assert.ok(page.ok, page.ok ? "" : page.error);
  return page;
}

const read = (...at: string[]) => readFileSync(path.join(...at), "utf8");

test("the page has each template with its roles, limits, timers and prompts", async (t) => {
  const { store } = setUp(t);
  const page = await pageOf(store);
  assert.deepEqual(page.pins, { "duo/helper": { harness: "pi", model: "a/b" } });
  assert.equal(page.config.harness, "pi");
  const [duo] = page.templates;
  assert.equal(duo.origin, "yours");
  assert.deepEqual(duo.roles.map((r) => [r.name, r.session, r.spawns]), [["asker", "always", ["helper"]], ["helper", "never", []]]);
  assert.deepEqual(duo.limits, { depth: "2", max_respawn_per_hour: "none" });
  assert.deepEqual(duo.timers, [{ on: "helper", after: "20m", repeats: false }, { on: "asker", after: "30m", repeats: true }]);
  assert.deepEqual(duo.prompts.map((p) => p.path), ["prompts/duo/asker.md", "prompts/duo/helper.md"]);
});

test("a template it cannot read is shown with the reason, and the others stay", async (t) => {
  const { home, store } = setUp(t);
  mkdirSync(path.join(home, "templates", "bad"));
  writeFileSync(path.join(home, "templates", "bad", "manifest.yaml"), "summary: |\n  text\n");
  const page = await pageOf(store);
  assert.match(page.templates[0].error ?? "", /^manifest.yaml, line 1/);
  assert.equal(page.templates[1].name, "duo");
});

test("saving pins backs the file up, keeps its mode and other lines, and a second save from an old page is refused", async (t) => {
  const { home, store } = setUp(t);
  const { config } = await pageOf(store);
  const changes = { "duo/helper": { harness: "claude", model: "opus", thinking: "high" } };
  const preview = await store.previewPins(config.hash, changes);
  assert.ok(preview.ok && preview.diff.some((l) => l.kind === "add" && l.text.includes("model: opus")));
  assert.equal(read(home, "config.yaml"), CONFIG);
  const saved = await store.savePins(config.hash, changes);
  assert.ok(saved.ok && saved.backup);
  assert.match(path.basename(saved.backup), /^config\.yaml\.\d{8}-\d{6}$/);
  assert.equal(read(saved.backup), CONFIG);
  assert.equal(read(home, "config.yaml"), CONFIG.replace("{harness: pi, model: a/b}", "{harness: claude, model: opus, thinking: high}"));
  assert.equal(statSync(path.join(home, "config.yaml")).mode & 0o777, 0o600);
  assert.equal((await store.savePins(config.hash, changes)).ok, false);
});

test("what piggery refuses is put back as it was", async (t) => {
  const { home, store } = setUp(t);
  const { config } = await pageOf(store);
  const r = await store.savePins(config.hash, { "duo/helper": { harness: "pi", model: "refused" } });
  assert.ok(!r.ok && /old file is back: config.yaml: refused/.test(r.error));
  assert.equal(read(home, "config.yaml"), CONFIG);
});

test("a role no template has is refused, and so is a config.yaml it cannot read", async (t) => {
  const { home, store } = setUp(t);
  const { config } = await pageOf(store);
  assert.equal((await store.savePins(config.hash, { "duo/nobody": { model: "x" } })).ok, false);
  writeFileSync(path.join(home, "config.yaml"), "gc: &a\n  x: 1\n");
  const locked = await pageOf(store);
  assert.match(locked.config.locked ?? "", /line 1/);
  assert.equal((await store.savePins(locked.config.hash, { "duo/helper": { model: "x" } })).ok, false);
});

test("a symlinked config.yaml stays a link", async (t) => {
  const { home, store } = setUp(t);
  const real = path.join(home, "dotfiles.yaml");
  writeFileSync(real, CONFIG);
  rmSync(path.join(home, "config.yaml"));
  symlinkSync(real, path.join(home, "config.yaml"));
  const { config } = await pageOf(store);
  assert.ok((await store.savePins(config.hash, { "duo/helper": {} })).ok);
  assert.equal(parse(read(real)).roles["duo/helper"], undefined);
});

test("two saves at once run one after the other, so the second sees the first", async (t) => {
  const { home, store } = setUp(t);
  const { config } = await pageOf(store);
  const [a, b] = await Promise.all([store.savePins(config.hash, { "duo/helper": { thinking: "low" } }), store.savePins(config.hash, { "duo/asker": { thinking: "max" } })]);
  assert.deepEqual([a.ok, b.ok], [true, false]);
  assert.deepEqual(parse(read(home, "config.yaml")).roles, { "duo/helper": { thinking: "low" } });
});

test("a prompt is read and saved only inside its template", async (t) => {
  const { home, store } = setUp(t);
  writeFileSync(path.join(home, "secret.md"), "secret");
  symlinkSync(path.join(home, "secret.md"), path.join(home, "templates", "duo", "prompts", "duo", "link.md"));
  for (const file of ["../../secret.md", "prompts/duo/link.md", "manifest.yaml", "prompts/duo/none.md"]) assert.equal((await store.file("duo", file)).ok, false, file);
  assert.equal((await store.file("..", "secret.md")).ok, false);
  const prompt = await store.file("duo", "prompts/duo/helper.md");
  assert.ok(prompt.ok);
  const saved = await store.savePrompt("duo", "prompts/duo/helper.md", prompt.hash, "Help more.\n");
  assert.ok(saved.ok && saved.backup && read(saved.backup) === "You are the helper.\n");
  assert.equal(read(home, "templates", "duo", "prompts", "duo", "helper.md"), "Help more.\n");
  assert.equal((await store.savePrompt("duo", "prompts/duo/helper.md", prompt.hash, "Again.\n")).ok, false);
});

test("limits change in place, and a missing one is added", async (t) => {
  const { home, store } = setUp(t);
  assert.ok((await store.saveLimits("duo", { depth: "none", concurrency: "4" })).ok);
  assert.equal(read(home, "templates", "duo", "manifest.yaml"), MANIFEST.replace("depth: 2                 #", "depth: none                 #").replace("max_respawn_per_hour: none\n", "max_respawn_per_hour: none\n  concurrency: 4\n"));
  assert.deepEqual(writeLimits("template: a\n", { depth: "3" }), { ok: true, text: "template: a\nlimits:\n  depth: 3\n" });
  assert.equal(writeLimits("limits: {depth: 2}\n", { depth: "3" }).ok, false);
});

test("a duplicate has its own name, the edits and the pins; one that fails leaves nothing", async (t) => {
  const { home, store } = setUp(t);
  assert.ok((await store.duplicate("duo", "trio")).ok);
  assert.equal(read(home, "templates", "trio", "manifest.yaml"), MANIFEST.replace("template: duo", "template: trio"));
  assert.deepEqual(parse(read(home, "config.yaml")).roles, { "duo/helper": { harness: "pi", model: "a/b" }, "trio/helper": { harness: "pi", model: "a/b" } });
  for (const name of ["duo", "../x", ".x", ""]) assert.equal((await store.duplicate("duo", name)).ok, false, name);
  writeFileSync(path.join(home, "config.yaml"), "a: |\n  b\n");
  assert.ok((await store.duplicate("duo", "four")).ok);
  writeFileSync(path.join(home, "config.yaml"), "roles: {duo/helper: {model: a/b}}\n");
  assert.equal((await store.duplicate("duo", "five")).ok, false);
  assert.deepEqual(readdirSync(path.join(home, "templates")).sort(), ["duo", "four", "trio"]);
});

test("it reads where each harness stands", () => {
  const out = "templates in /x\n  ! slp: you changed 4 files\n\npi      1.11.0       installed: /x (v25)\ncodex   not on PATH  not installed (piggery setup codex)\nopencode not on PATH  not installed (piggery setup opencode)\nomp     18.17.0      not installed (piggery setup omp)\nconfig: /x/config.yaml (a, b)\n";
  assert.deepEqual(harnessStatusOf(out).map((h) => [h.name, h.version, h.ready]), [["pi", "1.11.0", true], ["codex", "", false], ["opencode", "", false], ["omp", "18.17.0", false]]);
});

const real = [path.join(homedir(), ".local", "bin", "piggery"), "/opt/homebrew/bin/piggery", "/usr/local/bin/piggery"].find((bin) => existsSync(bin));

test("the real piggery accepts what is written, and its built-ins compare as unchanged", { skip: !real }, async (t) => {
  const home = mkdtempSync(path.join(tmpdir(), "templates-real-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const had = process.env.HOME;
  process.env.HOME = home;
  t.after(() => {
    process.env.HOME = had;
  });
  const bin = real ?? "";
  for (const name of ["slp", "dual-lens"]) assert.ok((await runPiggery(bin, ["template", "update", name])).ok);
  const store = new Templates(path.join(home, ".piggery"), async () => bin);
  const page = await pageOf(store);
  assert.deepEqual(page.templates.map((x) => [x.name, x.origin, x.error]), [["dual-lens", "builtin", undefined], ["slp", "builtin", undefined]]);
  assert.ok((await store.savePins(page.config.hash, { "slp/peer": { harness: "pi", model: "a/b:c", thinking: "off" } })).ok);
  assert.ok((await store.saveLimits("slp", { concurrency: "4" })).ok);
  assert.ok((await store.duplicate("slp", "slp-2")).ok);
  const after = await pageOf(store);
  assert.deepEqual(after.pins["slp-2/peer"], { harness: "pi", model: "a/b:c", thinking: "off" });
  assert.equal(after.templates.find((x) => x.name === "slp")?.origin, "edited");
  const [same, changed] = [await store.compare("dual-lens"), await store.compare("slp")];
  assert.deepEqual(same, { ok: true, files: [] });
  assert.deepEqual(changed.ok && changed.files.map((f) => f.path), ["manifest.yaml"]);
});
