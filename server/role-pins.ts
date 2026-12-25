import type { DiffLine, PinChanges, RolePin } from "../shared/piggery/templates.ts";
import { PIN_FIELDS } from "../shared/piggery/templates.ts";
import { commentAt, entryOf, parseYaml, plainOf, type YamlEntry, type YamlNode, type YamlValue } from "./yaml-lite.ts";

export type PinsRead = { ok: true; pins: Record<string, RolePin> } | { ok: false; error: string };

export type PinsWritten = { ok: true; text: string } | { ok: false; error: string };

const PLAIN = /^[A-Za-z][A-Za-z0-9._/@+-]*$/;

function scalarText(value: string): string {
  return PLAIN.test(value) && !/^(true|false|null|yes|no|on|off)$/i.test(value) ? value : JSON.stringify(value);
}

function pinOf(value: YamlValue): RolePin {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const pin: RolePin = {};
  for (const key of PIN_FIELDS) {
    const set = value[key];
    if (set !== null && set !== undefined && set !== "" && set !== "inherit") pin[key] = String(set);
  }
  return pin;
}

export function pinsIn(root: YamlNode): Record<string, RolePin> {
  const roles = entryOf(root, "roles")?.value;
  if (roles?.kind !== "map") return {};
  return Object.fromEntries(roles.entries.map((e) => [e.key, pinOf(plainOf(e.value))]));
}

export function readPins(text: string): PinsRead {
  const parsed = parseYaml(text);
  return parsed.ok ? { ok: true, pins: pinsIn(parsed.root) } : { ok: false, error: `config.yaml, ${parsed.error}` };
}

const fieldsOf = (pin: RolePin): [string, string][] => PIN_FIELDS.flatMap((key) => (pin[key] ? [[key, scalarText(pin[key])] as [string, string]] : []));

function flowOf(pin: RolePin): string {
  return `{${fieldsOf(pin).map(([key, value]) => `${key}: ${value}`).join(", ")}}`;
}

// An entry keeps its key as written, its style and its comments; only harness, model and thinking change.
function rewritten(lines: string[], entry: YamlEntry, pin: RolePin): string[] {
  const own = lines.slice(entry.line, entry.end);
  const head = own[0];
  const indent = /^\s*/.exec(head)?.[0] ?? "";
  if (entry.value.kind === "map" && !entry.value.flow) {
    const inner = /^\s*/.exec(lines[entry.value.line])?.[0] ?? `${indent}  `;
    return [head, ...own.slice(1).filter((line) => line.trim().startsWith("#")), ...fieldsOf(pin).map(([key, value]) => `${inner}${key}: ${value}`)];
  }
  const comment = commentAt(head);
  const { from } = entry.value;
  const before = (entry.value.kind === "scalar" && entry.value.value === null ? head.slice(0, comment < 0 ? undefined : comment) : head.slice(0, from)).trimEnd();
  return [`${before} ${flowOf(pin)}${comment < 0 ? "" : `  ${head.slice(comment)}`}`];
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _, ...rest } = record;
  return rest;
}

function fail(error: string): PinsWritten {
  return { ok: false, error };
}

// Sets (or, with an empty pin, removes) entries of config.yaml's `roles:` and keeps every other line as it is.
export function writePins(source: string, changes: PinChanges): PinsWritten {
  const crlf = source.includes("\r\n");
  let text = crlf ? source.replaceAll("\r\n", "\n") : source;
  const first = parseYaml(text);
  if (!first.ok) return fail(`config.yaml, ${first.error}`);
  const wanted = Object.entries(changes).reduce((pins, [key, pin]) => (fieldsOf(pin).length > 0 ? { ...pins, [key]: pinOf(pin) } : without(pins, key)), pinsIn(first.root));
  for (const [key, pin] of Object.entries(changes)) {
    const parsed = parseYaml(text);
    if (!parsed.ok) return fail(`config.yaml, ${parsed.error}`);
    const { lines } = parsed;
    if (parsed.root.kind !== "map" || parsed.root.flow) return fail("config.yaml is not a list of settings, one under the other.");
    const roles = entryOf(parsed.root, "roles");
    const remove = fieldsOf(pin).length === 0;
    if (roles && roles.value.kind !== "map" && !(roles.value.kind === "scalar" && roles.value.value === null)) return fail("`roles:` in config.yaml is not a mapping.");
    const entries = roles?.value.kind === "map" ? roles.value.entries : [];
    if (roles?.value.kind === "map" && roles.value.flow && entries.length > 0) return fail("`roles:` in config.yaml is written on one line. Put each entry on its own line, then try again.");
    const old = entries.find((e) => e.key === key);
    if (remove) {
      if (!old || !roles) continue;
      lines.splice(old.line, old.end - old.line);
      if (entries.length === 1) lines[roles.line] = emptied(lines[roles.line]);
    } else if (old) lines.splice(old.line, old.end - old.line, ...rewritten(lines, old, pin));
    else {
      const name = PLAIN.test(key) ? key : JSON.stringify(key);
      const kin = entries.filter((e) => e.key.split("/")[0] === key.split("/")[0]).pop() ?? entries[entries.length - 1];
      const indent = kin ? (/^\s*/.exec(lines[kin.line])?.[0] ?? "  ") : "  ";
      const line = `${indent}${name}: ${flowOf(pin)}`;
      if (kin) lines.splice(kin.end, 0, line);
      else if (roles) {
        const head = lines[roles.line];
        const comment = commentAt(head);
        lines[roles.line] = roles.value.kind === "map" ? `${head.slice(0, roles.value.from).trimEnd()}${comment < 0 ? "" : `  ${head.slice(comment)}`}` : head;
        lines.splice(roles.line + 1, 0, line);
      } else {
        while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
        lines.push("roles:", line, "");
      }
    }
    text = lines.join("\n");
  }
  const last = parseYaml(text);
  if (!last.ok) return fail(`The change would leave config.yaml unreadable (${last.error}), so nothing was written.`);
  const rest = (root: YamlNode) => JSON.stringify(without(plainOf(root) as Record<string, YamlValue>, "roles"));
  const sorted = (pins: Record<string, RolePin>) => JSON.stringify(Object.entries(pins).map(([key, pin]) => [key, fieldsOf(pin)]).sort(([a], [b]) => (String(a) < String(b) ? -1 : 1)));
  if (rest(last.root) !== rest(first.root) || sorted(pinsIn(last.root)) !== sorted(wanted)) return fail("The change would touch more of config.yaml than these roles, so nothing was written.");
  return { ok: true, text: crlf ? text.replaceAll("\n", "\r\n") : text };
}

function emptied(line: string): string {
  const comment = commentAt(line);
  return comment < 0 ? `${line.trimEnd()} {}` : `${line.slice(0, comment).trimEnd()} {}  ${line.slice(comment)}`;
}

const DIFF_CELLS = 4_000_000;

// A line diff with `around` lines kept near each change; `skip` stands for what is left out.
export function lineDiff(before: string, after: string, around = 2): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const x = a.slice(head, a.length - tail);
  const y = b.slice(head, b.length - tail);
  const mid: DiffLine[] = [];
  if (x.length * y.length > DIFF_CELLS) mid.push(...x.map((text) => ({ kind: "remove" as const, text })), ...y.map((text) => ({ kind: "add" as const, text })));
  else {
    const w = y.length + 1;
    const lcs = new Uint32Array((x.length + 1) * w);
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) lcs[i * w + j] = x[i] === y[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    for (let i = 0, j = 0; i < x.length || j < y.length; ) {
      if (i < x.length && j < y.length && x[i] === y[j]) {
        mid.push({ kind: "same", text: x[i++] });
        j++;
      } else if (i < x.length && (j >= y.length || lcs[(i + 1) * w + j] >= lcs[i * w + j + 1])) mid.push({ kind: "remove", text: x[i++] });
      else mid.push({ kind: "add", text: y[j++] });
    }
  }
  const all: DiffLine[] = [...a.slice(0, head).map((text) => ({ kind: "same" as const, text })), ...mid, ...a.slice(a.length - tail).map((text) => ({ kind: "same" as const, text }))];
  if (tail === 0) all.splice(head + mid.length);
  const near = new Set<number>();
  all.forEach((line, i) => {
    if (line.kind !== "same") for (let k = i - around; k <= i + around; k++) near.add(k);
  });
  const out: DiffLine[] = [];
  all.forEach((line, i) => {
    if (near.has(i)) out.push(line);
    else if (near.size > 0 && out[out.length - 1]?.kind !== "skip") out.push({ kind: "skip", text: "" });
  });
  while (out[0]?.kind === "skip") out.shift();
  while (out[out.length - 1]?.kind === "skip" || (out[out.length - 1]?.kind === "same" && out[out.length - 1].text === "")) out.pop();
  return out;
}
