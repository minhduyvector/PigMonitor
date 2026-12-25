import type { View } from "../../shared/piggery/view.ts";
import { nearestLevel, samePin, type HarnessModel, type RolePin } from "../../shared/piggery/templates.ts";

type Pins = Readonly<Record<string, RolePin>>;

const empty = (pin: RolePin): boolean => !pin.harness && !pin.model && !pin.thinking;

export function withDraft(pins: Pins, draft: Pins): Record<string, RolePin> {
  const out: Record<string, RolePin> = { ...pins, ...draft };
  for (const [key, pin] of Object.entries(draft)) if (empty(pin)) delete out[key];
  return out;
}

// A draft holds only what differs from the file, so going back to the saved value leaves nothing to save.
export function draftWith(pins: Pins, draft: Pins, changes: Pins): Record<string, RolePin> {
  const out: Record<string, RolePin> = { ...draft };
  for (const [key, pin] of Object.entries(changes)) {
    if (samePin(pins[key], pin)) delete out[key];
    else out[key] = pin;
  }
  return out;
}

// A model alone would run on whatever harness the founding session has, so the two are always set together; the level is one the model takes.
export function pinFor(harness: string, model: HarnessModel, thinking: string | undefined): RolePin {
  const level = thinking ? nearestLevel(model.levels, thinking) : undefined;
  return { harness, model: model.id, ...(level ? { thinking: level } : {}) };
}

export interface Runner {
  id: string;
  name: string;
  key: string;
  harness?: string;
}

// The live workers in the drafted roles: they keep what they started with until they are reloaded.
export function runnersOf(view: View, keys: readonly string[]): Runner[] {
  const wanted = new Set(keys);
  const seen = new Map<string, Runner>();
  for (const dir of view.all.dirs) {
    for (const block of dir.blocks) {
      for (const row of block.rows) {
        const key = `${block.head?.template}/${row.role}`;
        if (row.kind === "member" && row.status !== "gone" && row.actions?.kill && wanted.has(key)) seen.set(row.id, { id: row.id, name: row.name, key, harness: row.harness });
      }
    }
  }
  return [...seen.values()];
}

// piggery reloads a worker into the same session, which another harness cannot read.
export function reloadable(runner: Runner, pins: Pins): boolean {
  const harness = pins[runner.key]?.harness;
  return !harness || !runner.harness || harness === runner.harness;
}

export function matching(models: readonly HarnessModel[], query: string): HarnessModel[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return models.filter((model) => words.every((word) => `${model.id} ${model.name ?? ""}`.toLowerCase().includes(word)));
}

export function sizeWord(tokens: number): string {
  return tokens >= 1_000_000 ? `${Math.round(tokens / 100_000) / 10}M` : `${Math.round(tokens / 1000)}k`;
}
