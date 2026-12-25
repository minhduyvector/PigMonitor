// The part of YAML that piggery's config.yaml and manifests use, read with the lines each piece stands on, so an edit can change one entry and keep every other byte. Paseo bundles a plugin without installing packages, so there is no YAML library here.
// What it does not know (anchors, tags, block scalars, scalars over several lines, several documents) is refused, never guessed.

export type YamlScalar = string | number | boolean | null;

export interface YamlEntry {
  key: string;
  value: YamlNode;
  // 0-based, end exclusive: the lines of the key and all of its value, without blank lines and comments after it.
  line: number;
  end: number;
}

export type YamlNode =
  | { kind: "scalar"; value: YamlScalar; line: number; from: number; to: number }
  | { kind: "map"; entries: YamlEntry[]; flow: boolean; line: number; from: number; to: number }
  | { kind: "seq"; items: YamlNode[]; flow: boolean; line: number; from: number; to: number };

export type YamlResult = { ok: true; root: YamlNode; lines: string[] } | { ok: false; error: string };

interface Line {
  at: number;
  indent: number;
  text: string;
}

function refuse(at: number, why: string): never {
  throw new Error(`line ${at + 1}: ${why}`);
}

// Where a comment starts on a line: a # at the start or after a space, outside quotes.
export function commentAt(line: string): number {
  let quote = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote === '"' && c === "\\") i++;
    else if (quote) {
      if (c === quote) quote = "";
    } else if ((c === '"' || c === "'") && (i === 0 || /[\s,[{:-]/.test(line[i - 1]))) quote = c;
    else if (c === "#" && (i === 0 || /\s/.test(line[i - 1]))) return i;
  }
  return -1;
}

function scalarOf(raw: string): YamlScalar {
  if (raw === "" || raw === "~" || /^(null|Null|NULL)$/.test(raw)) return null;
  if (/^(true|True|TRUE)$/.test(raw)) return true;
  if (/^(false|False|FALSE)$/.test(raw)) return false;
  if (/^[-+]?[0-9]+$/.test(raw) || /^[-+]?(\.[0-9]+|[0-9]+(\.[0-9]*)?)([eE][-+]?[0-9]+)?$/.test(raw)) return Number(raw);
  return raw;
}

const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", "0": "\0", '"': '"', "\\": "\\", "/": "/", " ": " " };

// A quoted scalar that starts at `from`; returns its text and the column after its closing quote.
function quoted(text: string, from: number, at: number): { value: string; to: number } {
  const quote = text[from];
  let value = "";
  for (let i = from + 1; i < text.length; i++) {
    const c = text[i];
    if (quote === "'" && c === "'" && text[i + 1] === "'") {
      value += "'";
      i++;
    } else if (c === quote) return { value, to: i + 1 };
    else if (quote === '"' && c === "\\") {
      const next = text[++i];
      if (next === "u" && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 1, i + 5))) {
        value += String.fromCharCode(Number.parseInt(text.slice(i + 1, i + 5), 16));
        i += 4;
      } else if (next in ESCAPES) value += ESCAPES[next];
      else refuse(at, `the escape \\${next ?? ""}`);
    } else value += c;
  }
  return refuse(at, "a quoted value that goes on over the line");
}

function checkPlain(raw: string, at: number): void {
  if (/^[&*!|>%@`]/.test(raw)) refuse(at, `"${raw.slice(0, 12)}" uses YAML this plugin does not read`);
}

function skip(text: string, i: number): number {
  while (i < text.length && /\s/.test(text[i])) i++;
  return i;
}

// A flow value ({…}, […], quoted or plain) that starts at `from`, all on one line.
function flowValue(text: string, from: number, at: number): YamlNode {
  const start = skip(text, from);
  const c = text[start];
  if (c === "{" || c === "[") {
    const close = c === "{" ? "}" : "]";
    const entries: YamlEntry[] = [];
    const items: YamlNode[] = [];
    let i = skip(text, start + 1);
    while (text[i] !== close) {
      if (i >= text.length) refuse(at, `a ${c} that is not closed on its line`);
      if (c === "[") {
        const item = flowValue(text, i, at);
        items.push(item);
        i = skip(text, item.to);
      } else {
        const key = text[i] === '"' || text[i] === "'" ? quoted(text, i, at) : plainKey(text, i, at);
        i = skip(text, key.to);
        if (text[i] !== ":") refuse(at, `the entry "${key.value}" has no value`);
        if (entries.some((e) => e.key === key.value)) refuse(at, `the key "${key.value}" is there twice`);
        const value = flowValue(text, i + 1, at);
        entries.push({ key: key.value, value, line: at, end: at + 1 });
        i = skip(text, value.to);
      }
      if (text[i] === ",") i = skip(text, i + 1);
      else if (text[i] !== close) refuse(at, `a , or ${close} is missing`);
    }
    return c === "{" ? { kind: "map", entries, flow: true, line: at, from: start, to: i + 1 } : { kind: "seq", items, flow: true, line: at, from: start, to: i + 1 };
  }
  if (c === '"' || c === "'") {
    const q = quoted(text, start, at);
    return { kind: "scalar", value: q.value, line: at, from: start, to: q.to };
  }
  let to = start;
  while (to < text.length && !/[,[\]{}]/.test(text[to]) && !(text[to] === ":" && /\s/.test(text[to + 1] ?? " "))) to++;
  const raw = text.slice(start, to).trimEnd();
  checkPlain(raw, at);
  return { kind: "scalar", value: scalarOf(raw), line: at, from: start, to: start + raw.length };
}

function plainKey(text: string, from: number, at: number): { value: string; to: number } {
  let to = from;
  while (to < text.length && !/[,[\]{}]/.test(text[to]) && !(text[to] === ":" && /[\s,[\]{}]/.test(text[to + 1] ?? " "))) to++;
  const value = text.slice(from, to).trimEnd();
  if (value === "") refuse(at, "an entry without a key");
  checkPlain(value, at);
  return { value, to };
}

// The key of a block entry and the column after its colon, or null when the line is no entry.
function blockKey(text: string, from: number, at: number): { key: string; after: number } | null {
  if (text[from] === '"' || text[from] === "'") {
    const q = quoted(text, from, at);
    const colon = skip(text, q.to);
    return text[colon] === ":" && /\s/.test(text[colon + 1] ?? " ") ? { key: q.value, after: colon + 1 } : null;
  }
  if (/[[{]/.test(text[from])) return null;
  for (let i = from; i < text.length; i++) {
    if (text[i] === ":" && /\s/.test(text[i + 1] ?? " ")) {
      const key = text.slice(from, i).trimEnd();
      checkPlain(key, at);
      if (key.startsWith("? ") || key === "?") refuse(at, "a ? key");
      return { key, after: i + 1 };
    }
  }
  return null;
}

function inlineValue(text: string, from: number, at: number): YamlNode {
  const start = skip(text, from);
  if (/[[{"']/.test(text[start])) {
    const node = flowValue(text, start, at);
    if (skip(text, node.to) < text.length) refuse(at, "something after the value");
    return node;
  }
  const raw = text.slice(start).trimEnd();
  checkPlain(raw, at);
  if (/:(\s|$)/.test(raw)) refuse(at, "a : inside a value without quotes");
  return { kind: "scalar", value: scalarOf(raw), line: at, from: start, to: start + raw.length };
}

export function parseYaml(source: string): YamlResult {
  const lines = source.split("\n");
  try {
    const live: Line[] = [];
    lines.forEach((whole, at) => {
      const line = whole.endsWith("\r") ? whole.slice(0, -1) : whole;
      const comment = commentAt(line);
      const text = (comment < 0 ? line : line.slice(0, comment)).trimEnd();
      if (text.trim() === "") return;
      const indent = text.length - text.trimStart().length;
      if (text.slice(0, indent).includes("\t")) refuse(at, "a tab at the start");
      if (/^(---|\.\.\.)(\s|$)/.test(text) || text.startsWith("%")) refuse(at, "a document marker");
      live.push({ at, indent, text });
    });
    if (live.length === 0) return { ok: true, root: { kind: "map", entries: [], flow: false, line: 0, from: 0, to: 0 }, lines };
    let i = 0;

    const block = (indent: number): YamlNode => (/^-(\s|$)/.test(live[i].text.slice(live[i].indent)) ? sequence(indent) : mapping(indent));

    // The value that follows a key or a dash: on its line, or the deeper block under it.
    const valueAfter = (text: string, after: number, at: number, indent: number, dashOk: boolean): YamlNode => {
      if (skip(text, after) < text.length) {
        const node = inlineValue(text, after, at);
        if (i < live.length && live[i].indent > indent) refuse(live[i].at, "a value that goes on over several lines");
        return node;
      }
      const next = live[i];
      const sameLevelList = dashOk && next && next.indent === indent && /^-(\s|$)/.test(next.text.slice(next.indent));
      if (next && (next.indent > indent || sameLevelList)) return block(next.indent);
      return { kind: "scalar", value: null, line: at, from: text.length, to: text.length };
    };

    // `indent` is the column of the keys. The first may stand after a list item's dash, so its line starts further left.
    const mapping = (indent: number): YamlNode => {
      const first = live[i];
      const entries: YamlEntry[] = [];
      while (i < live.length && (live[i] === first || live[i].indent === indent)) {
        const line = live[i];
        if (line !== first && /^-(\s|$)/.test(line.text.slice(indent))) refuse(line.at, "a list item among keys");
        const found = blockKey(line.text, indent, line.at);
        if (!found) {
          if (entries.length === 0 && live.length === 1) {
            i++;
            return inlineValue(line.text, indent, line.at);
          }
          refuse(line.at, "a line that is no `key: value`");
        }
        if (entries.some((e) => e.key === found.key)) refuse(line.at, `the key "${found.key}" is there twice`);
        i++;
        const value = valueAfter(line.text, found.after, line.at, indent, true);
        entries.push({ key: found.key, value, line: line.at, end: live[i - 1].at + 1 });
        if (i < live.length && live[i].indent > indent) refuse(live[i].at, "an indent that fits nothing above it");
      }
      return { kind: "map", entries, flow: false, line: first.at, from: indent, to: indent };
    };

    const sequence = (indent: number): YamlNode => {
      const first = live[i];
      const items: YamlNode[] = [];
      while (i < live.length && live[i].indent === indent && /^-(\s|$)/.test(live[i].text.slice(indent))) {
        const line = live[i];
        const inner = skip(line.text, indent + 1);
        if (inner < line.text.length && /^-(\s|$)/.test(line.text.slice(inner))) refuse(line.at, "a list in a list on one line");
        if (inner < line.text.length && blockKey(line.text, inner, line.at)) items.push(mapping(inner));
        else {
          i++;
          items.push(valueAfter(line.text, indent + 1, line.at, indent, false));
        }
      }
      return { kind: "seq", items, flow: false, line: first.at, from: indent, to: indent };
    };

    const root = block(live[0].indent);
    if (i < live.length) refuse(live[i].at, "an indent that fits nothing above it");
    return { ok: true, root, lines };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export type YamlValue = YamlScalar | YamlValue[] | { [key: string]: YamlValue };

export function plainOf(node: YamlNode): YamlValue {
  if (node.kind === "scalar") return node.value;
  if (node.kind === "seq") return node.items.map(plainOf);
  return Object.fromEntries(node.entries.map((e) => [e.key, plainOf(e.value)]));
}

export function entryOf(node: YamlNode | undefined, key: string): YamlEntry | undefined {
  return node?.kind === "map" ? node.entries.find((e) => e.key === key) : undefined;
}
