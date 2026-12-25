import { createHash, randomBytes } from "node:crypto";
import { chmod, cp, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { isRecord } from "../shared/guards.ts";
import { messageOf } from "../shared/errors.ts";
import { HARNESSES, LIMIT_KEYS, type DiffLine, type HarnessStatus, type LimitKey, type PinChanges, type RolePin, type Template, type TemplateRole, type TemplatesPage } from "../shared/piggery/templates.ts";
import { renameTemplate, writeLimits, type Edited } from "./manifest-edit.ts";
import { runPiggery } from "./piggery.ts";
import { lineDiff, readPins, writePins } from "./role-pins.ts";
import { parseYaml, plainOf, entryOf, type YamlValue } from "./yaml-lite.ts";

type Refused = { ok: false; code: "missing" | "down" | "older" | "failed"; error: string };

const MANIFEST = "manifest.yaml";
const PROMPT_MAX_BYTES = 256 * 1024;
const SETUP_TIMEOUT_MS = 15_000;

const failed = (error: string): Refused => ({ ok: false, code: "failed", error });

const hashOf = (text: string | Buffer): string => createHash("sha256").update(text).digest("hex");

const validName = (name: string): boolean => /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(name);

async function readOr(file: string, otherwise: string): Promise<string> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return otherwise;
    throw error;
  }
}

async function filesUnder(dir: string, rel = ""): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(path.join(dir, rel), { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const at = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...(await filesUnder(dir, at)));
    else if (entry.isFile()) out.push(at);
  }
  return out.sort();
}

const words = (value: YamlValue | undefined): string => (typeof value === "string" ? value.split(/\s+/).join(" ").trim() : "");

const recordOf = (value: YamlValue | undefined): Record<string, YamlValue> => (isRecord(value) ? (value as Record<string, YamlValue>) : {});

const listOf = (value: YamlValue | undefined): YamlValue[] => (Array.isArray(value) ? value : []);

export function templateOf(name: string, manifest: string): Omit<Template, "origin" | "prompts"> {
  const bare = { name, summary: "", taskforce: false, roles: [], limits: {}, timers: [] };
  const parsed = parseYaml(manifest);
  if (!parsed.ok) return { ...bare, error: `manifest.yaml, ${parsed.error}` };
  const doc = recordOf(plainOf(parsed.root));
  const taskforce = entryOf(parsed.root, "taskforce") !== undefined;
  const founder = words(doc.auto_join_role);
  const roles = Object.entries(recordOf(doc.roles)).map(([role, value]): TemplateRole => {
    const at = recordOf(value);
    const prompt = words(at.instructions_file);
    return { name: role, description: words(at.description), session: role !== founder ? "never" : taskforce ? "founded" : "always", spawns: listOf(at.can_spawn).map(String), ...(prompt ? { prompt } : {}) };
  });
  const limits: Partial<Record<LimitKey, string>> = {};
  for (const key of LIMIT_KEYS) {
    const value = recordOf(doc.limits)[key];
    if (value !== undefined && value !== null) limits[key] = String(value);
  }
  const timers = listOf(doc.timers).map(recordOf).flatMap((timer) => {
    const after = timer.every ?? timer.working_for ?? timer.idle_for;
    return after === undefined || after === null ? [] : [{ on: words(timer.on) || "any", after: String(after), repeats: timer.every !== undefined }];
  });
  return { ...bare, summary: words(doc.summary), taskforce, roles, limits, timers };
}

export function harnessStatusOf(out: string): HarnessStatus[] {
  return out.split("\n").flatMap((line) => {
    const found = /^(\S+)\s+(not on PATH|\S+)\s+(.+)$/.exec(line);
    if (!found || !(HARNESSES as readonly string[]).includes(found[1])) return [];
    const [, name, version, note] = found;
    return [{ name, version: version === "not on PATH" ? "" : version, ready: version !== "not on PATH" && note.startsWith("installed"), note: note.trim() }];
  });
}

const CheckReport = z.object({ errors: z.array(z.string()) });

export interface TemplateFile {
  text: string;
  hash: string;
}

export class Templates {
  private readonly home: string;
  private readonly bin: () => Promise<string>;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(home: string, bin: () => Promise<string>) {
    this.home = home;
    this.bin = bin;
  }

  private config(): string {
    return path.join(this.home, "config.yaml");
  }

  private dir(name: string): string {
    return path.join(this.home, "templates", name);
  }

  async page(): Promise<({ ok: true } & TemplatesPage) | Refused> {
    try {
      const text = await readOr(this.config(), "");
      const pins = readPins(text);
      const parsed = parseYaml(text);
      const harness = parsed.ok ? words(recordOf(plainOf(parsed.root)).harness) : "";
      const record = await this.builtins();
      const names = await this.names();
      const templates = await Promise.all(names.map((name) => this.template(name, record[name])));
      return { ok: true, templates, pins: pins.ok ? pins.pins : {}, profiles: await this.profiles(), config: { path: this.config(), hash: hashOf(text), harness: harness || "pi", ...(pins.ok ? {} : { locked: pins.error }) } };
    } catch (error) {
      return failed(`Could not read piggery's templates: ${messageOf(error)}`);
    }
  }

  private async names(): Promise<string[]> {
    let entries: string[];
    try {
      entries = await readdir(path.join(this.home, "templates"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    const found = await Promise.all(entries.map(async (name) => validName(name) && (await stat(path.join(this.dir(name), MANIFEST)).then((s) => s.isFile(), () => false))));
    return entries.filter((_, i) => found[i]).sort();
  }

  // piggery writes down the hash of each file of a built-in it unpacked; a file that differs is the user's edit.
  private async builtins(): Promise<Record<string, Record<string, string>>> {
    const parsed = z.record(z.string(), z.record(z.string(), z.string())).safeParse(jsonOf(await readOr(path.join(this.home, "templates", ".builtin.json"), "{}")));
    return parsed.success ? parsed.data : {};
  }

  private async template(name: string, record: Record<string, string> | undefined): Promise<Template> {
    const dir = this.dir(name);
    const files = await filesUnder(dir);
    const contents = await Promise.all(files.map((file) => readFile(path.join(dir, file))));
    const edited = record !== undefined && (files.length !== Object.keys(record).length || files.some((file, i) => record[file] !== hashOf(contents[i])));
    const prompts = files.flatMap((file, i) => (file.endsWith(".md") ? [{ path: file, bytes: contents[i].length }] : []));
    return { ...templateOf(name, contents[files.indexOf(MANIFEST)].toString("utf8")), origin: record === undefined ? "yours" : edited ? "edited" : "builtin", prompts };
  }

  private async profiles(): Promise<Record<string, RolePin>> {
    const out: Record<string, RolePin> = {};
    for (const harness of HARNESSES) {
      const profile = jsonOf(await readOr(path.join(this.home, "harness", `${harness}.json`), "{}"));
      if (!isRecord(profile)) continue;
      const pin: RolePin = {};
      for (const key of ["model", "thinking"] as const) if (typeof profile[key] === "string" && profile[key] !== "" && profile[key] !== "inherit") pin[key] = profile[key];
      if (pin.model || pin.thinking) out[harness] = pin;
    }
    return out;
  }

  async harnesses(): Promise<{ ok: true; harnesses: HarnessStatus[] } | Refused> {
    const r = await runPiggery(await this.bin(), ["setup"], SETUP_TIMEOUT_MS);
    return r.ok ? { ok: true, harnesses: harnessStatusOf(r.out) } : r;
  }

  private async edited(hash: string, changes: PinChanges): Promise<{ ok: true; before: string; text: string } | Refused> {
    const before = await readOr(this.config(), "");
    if (hashOf(before) !== hash) return failed("config.yaml changed since this page read it. Reload the page, then make the change again.");
    const roles = new Map<string, Set<string>>();
    for (const name of await this.names()) roles.set(name, new Set(templateOf(name, await readOr(path.join(this.dir(name), MANIFEST), "")).roles.map((role) => role.name)));
    for (const key of Object.keys(changes)) {
      const [template, role] = key.split("/");
      if (!roles.get(template)?.has(role)) return failed(`There is no role ${key}.`);
    }
    const written = writePins(before, changes);
    return written.ok ? { ok: true, before, text: written.text } : failed(written.error);
  }

  async previewPins(hash: string, changes: PinChanges): Promise<{ ok: true; diff: DiffLine[] } | Refused> {
    try {
      const r = await this.edited(hash, changes);
      return r.ok ? { ok: true, diff: lineDiff(r.before, r.text, 1) } : r;
    } catch (error) {
      return failed(messageOf(error));
    }
  }

  savePins(hash: string, changes: PinChanges): Promise<{ ok: true; backup: string | null } | Refused> {
    return this.oneByOne(async () => {
      const r = await this.edited(hash, changes);
      return r.ok ? this.replace(this.config(), r.before, r.text, "config.yaml") : r;
    });
  }

  async file(template: string, file: string): Promise<({ ok: true } & TemplateFile) | Refused> {
    try {
      const at = await this.prompt(template, file);
      if (!at) return failed(`There is no prompt ${file} in ${template}.`);
      const text = await readFile(at, "utf8");
      return { ok: true, text, hash: hashOf(text) };
    } catch (error) {
      return failed(messageOf(error));
    }
  }

  // Only a prompt the template itself holds: the path comes from the client, and a symlink may lead out.
  private async prompt(template: string, file: string): Promise<string | null> {
    if (!(await this.names()).includes(template) || !file.endsWith(".md") || !(await filesUnder(this.dir(template))).includes(file)) return null;
    const root = await realpath(this.dir(template));
    const at = await realpath(path.join(root, file));
    return at.startsWith(root + path.sep) ? at : null;
  }

  savePrompt(template: string, file: string, hash: string, text: string): Promise<{ ok: true; backup: string | null } | Refused> {
    return this.oneByOne(async () => {
      const at = await this.prompt(template, file);
      if (!at) return failed(`There is no prompt ${file} in ${template}.`);
      if (Buffer.byteLength(text) > PROMPT_MAX_BYTES) return failed("The prompt is larger than 256 KB.");
      const before = await readFile(at, "utf8");
      if (hashOf(before) !== hash) return failed(`${file} changed since you opened it. Open it again, then make the change.`);
      return this.replace(at, before, text, `template-${template}.${file.replaceAll("/", ".")}`);
    });
  }

  saveLimits(template: string, limits: Partial<Record<LimitKey, string>>): Promise<{ ok: true; backup: string | null } | Refused> {
    return this.oneByOne(async () => {
      if (!(await this.names()).includes(template)) return failed(`There is no template ${template}.`);
      const at = path.join(this.dir(template), MANIFEST);
      const before = await readFile(at, "utf8");
      const edit: Edited = writeLimits(before, limits);
      return edit.ok ? this.replace(at, before, edit.text, `template-${template}.${MANIFEST}`) : failed(edit.error);
    });
  }

  // `piggery template new` only copies built-ins as they came; a duplicate takes the user's edits and pins along.
  duplicate(from: string, name: string): Promise<{ ok: true } | Refused> {
    return this.oneByOne(async () => {
      if (!validName(name)) return failed("A template's name has letters, digits, dots, dashes and underscores, and starts with a letter or a digit.");
      if (!(await this.names()).includes(from)) return failed(`There is no template ${from}.`);
      const dir = this.dir(name);
      const manifest = renameTemplate(await readFile(path.join(this.dir(from), MANIFEST), "utf8"), name);
      if (!manifest.ok) return failed(manifest.error);
      try {
        await mkdir(dir, { mode: 0o700 });
      } catch (error) {
        return failed((error as NodeJS.ErrnoException).code === "EEXIST" ? `There is already a template ${name}.` : messageOf(error));
      }
      try {
        const known = await this.errors();
        await cp(this.dir(from), dir, { recursive: true, filter: (source) => !path.basename(source).startsWith(".") });
        await writeFile(path.join(dir, MANIFEST), manifest.text, { mode: 0o600 });
        const wrong = (await this.errors()).filter((error) => !known.includes(error));
        if (wrong.length > 0) throw new Error(wrong[0]);
        const config = await readOr(this.config(), "");
        const pins = readPins(config);
        const mine = Object.entries(pins.ok ? pins.pins : {}).filter(([key]) => key.startsWith(`${from}/`));
        if (mine.length === 0) return { ok: true };
        const written = writePins(config, Object.fromEntries(mine.map(([key, pin]) => [name + key.slice(from.length), pin])));
        if (!written.ok) throw new Error(written.error);
        const saved = await this.replace(this.config(), config, written.text, "config.yaml");
        if (!saved.ok) throw new Error(saved.error);
        return { ok: true };
      } catch (error) {
        await rm(dir, { recursive: true, force: true });
        return failed(`The copy was not made: ${messageOf(error)}`);
      }
    });
  }

  // The built-in as this piggery ships it, unpacked in a home of its own so nothing of the user's is touched.
  async compare(template: string): Promise<{ ok: true; files: { path: string; diff: DiffLine[] }[] } | Refused> {
    let home = "";
    try {
      if (!(await this.names()).includes(template)) return failed(`There is no template ${template}.`);
      home = await mkdtemp(path.join(tmpdir(), "pigmonitor-builtin-"));
      const r = await runPiggery(await this.bin(), ["template", "update", template], undefined, { HOME: home, USERPROFILE: home });
      if (!r.ok) return r;
      const theirs = path.join(home, ".piggery", "templates", template);
      const paths = [...new Set([...(await filesUnder(theirs)), ...(await filesUnder(this.dir(template)))])].sort();
      const files = await Promise.all(paths.map(async (file) => ({ path: file, diff: lineDiff(await readOr(path.join(theirs, file), ""), await readOr(path.join(this.dir(template), file), "")) })));
      return { ok: true, files: files.filter((file) => file.diff.length > 0) };
    } catch (error) {
      return failed(`Could not compare with the built-in: ${messageOf(error)}`);
    } finally {
      if (home) await rm(home, { recursive: true, force: true });
    }
  }

  private async errors(): Promise<string[]> {
    const r = await runPiggery(await this.bin(), ["check", "--json"]);
    const report = CheckReport.safeParse(jsonOf(r.ok ? r.out : r.out ?? ""));
    if (report.success) return report.data.errors;
    throw new Error(r.ok ? "piggery check did not print its report." : r.error);
  }

  // Back up, write, let piggery check it, and put the old file back when piggery would refuse what it did not refuse before: a bad config.yaml stops its daemon.
  private async replace(file: string, before: string, text: string, backupName: string): Promise<{ ok: true; backup: string | null } | Refused> {
    if (text === before) return { ok: true, backup: null };
    const known = await this.errors();
    const exists = await stat(file).then((s) => s.mode & 0o777, () => null);
    let backup: string | null = null;
    if (exists !== null) {
      const dir = path.join(this.home, "backups");
      await mkdir(dir, { recursive: true, mode: 0o700 });
      backup = await freshName(path.join(dir, `${backupName}.${stamp(new Date())}`));
      await writeFile(backup, before, { mode: 0o600, flag: "wx" });
    }
    await writeWhole(file, text, exists ?? 0o600);
    let wrong: string[];
    try {
      wrong = (await this.errors()).filter((error) => !known.includes(error));
    } catch (error) {
      wrong = [messageOf(error)];
    }
    if (wrong.length === 0) return { ok: true, backup };
    if (exists === null) await rm(file, { force: true });
    else await writeWhole(file, before, exists);
    return failed(`piggery refuses the change, so the old file is back: ${wrong[0]}`);
  }

  private oneByOne<T>(work: () => Promise<T | Refused>): Promise<T | Refused> {
    const run = this.queue.then(work).catch((error: unknown): Refused => failed(messageOf(error)));
    this.queue = run;
    return run;
  }
}

function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function stamp(at: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}${two(at.getMonth() + 1)}${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}`;
}

async function freshName(base: string): Promise<string> {
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base}-${n}`;
    if (!(await stat(name).then(() => true, () => false))) return name;
  }
}

// Through a rename, so piggery never reads half a file; into the real file, so a symlinked config.yaml stays a link.
async function writeWhole(file: string, text: string, mode: number): Promise<void> {
  const target = await realpath(file).catch(() => file);
  const part = `${target}.${randomBytes(4).toString("hex")}.part`;
  try {
    await writeFile(part, text, { mode, flag: "wx" });
    await chmod(part, mode);
    await rename(part, target);
  } finally {
    await rm(part, { force: true });
  }
}
