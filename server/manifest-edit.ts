import { LIMIT_KEYS, type LimitKey } from "../shared/piggery/templates.ts";
import { commentAt, entryOf, parseYaml, plainOf, type YamlEntry } from "./yaml-lite.ts";

export type Edited = { ok: true; text: string } | { ok: false; error: string };

function indentOf(line: string): string {
  return /^\s*/.exec(line)?.[0] ?? "";
}

function withScalar(line: string, entry: YamlEntry, value: string): string | null {
  if (entry.value.kind !== "scalar" || entry.value.line !== entry.line) return null;
  if (entry.value.value === null && entry.value.to === entry.value.from) {
    const comment = commentAt(line);
    return comment < 0 ? `${line.trimEnd()} ${value}` : `${line.slice(0, comment).trimEnd()} ${value}  ${line.slice(comment)}`;
  }
  return line.slice(0, entry.value.from) + value + line.slice(entry.value.to);
}

// Sets values under `limits:` of a manifest; every other line stays.
export function writeLimits(source: string, limits: Partial<Record<LimitKey, string>>): Edited {
  let text = source;
  for (const key of LIMIT_KEYS) {
    const value = limits[key];
    if (value === undefined) continue;
    const parsed = parseYaml(text);
    if (!parsed.ok) return { ok: false, error: `manifest.yaml, ${parsed.error}` };
    const { lines, root } = parsed;
    const block = entryOf(root, "limits");
    const empty = block?.value.kind === "scalar" && block.value.value === null;
    if (block && !empty && (block.value.kind !== "map" || block.value.flow)) return { ok: false, error: "`limits:` in manifest.yaml is not written one limit per line." };
    const entries = block?.value.kind === "map" ? block.value.entries : [];
    const old = entries.find((e) => e.key === key);
    if (old) {
      const line = withScalar(lines[old.line], old, value);
      if (line === null) return { ok: false, error: `\`limits.${key}\` in manifest.yaml is not a plain value.` };
      lines[old.line] = line;
    } else if (block) lines.splice(entries.length > 0 ? entries[entries.length - 1].end : block.line + 1, 0, `${entries.length > 0 ? indentOf(lines[entries[0].line]) : "  "}${key}: ${value}`);
    else {
      while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
      lines.push("limits:", `  ${key}: ${value}`, "");
    }
    text = lines.join("\n");
  }
  const after = parseYaml(text);
  const read = after.ok ? (plainOf(after.root) as { limits?: Record<string, unknown> }).limits : undefined;
  for (const key of LIMIT_KEYS) if (limits[key] !== undefined && String(read?.[key]) !== limits[key]) return { ok: false, error: "The change would leave manifest.yaml unreadable, so nothing was written." };
  return { ok: true, text };
}

// `template:` is the name a team founded from the manifest gets, so a copy needs its own.
export function renameTemplate(source: string, name: string): Edited {
  const parsed = parseYaml(source);
  if (!parsed.ok) return { ok: false, error: `manifest.yaml, ${parsed.error}` };
  const entry = entryOf(parsed.root, "template");
  if (!entry) return { ok: true, text: `template: ${name}\n${source}` };
  const line = withScalar(parsed.lines[entry.line], entry, name);
  if (line === null) return { ok: false, error: "`template:` in manifest.yaml is not a plain value." };
  parsed.lines[entry.line] = line;
  return { ok: true, text: parsed.lines.join("\n") };
}
