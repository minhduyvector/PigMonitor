import { z } from "zod";

export const HARNESSES = ["pi", "claude", "codex", "omp", "dsh", "opencode"] as const;

export const ALL_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;

const Word = z.string().max(200).regex(/^[^\p{Cc}]*$/u).optional();

export const RolePin = z.object({ harness: Word, model: Word, thinking: Word });

export type RolePin = z.output<typeof RolePin>;

export type PinField = keyof RolePin;

export const PIN_FIELDS = ["harness", "model", "thinking"] as const satisfies readonly PinField[];

const PinChanges = z.record(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/), RolePin);

export type PinChanges = z.output<typeof PinChanges>;

export const PinEdit = z.object({ hash: z.string(), changes: PinChanges });

// "always": the role is the session a person founds the team from, so a pin never reaches it. "founded": also a worker, when the template is called up as a taskforce.
export const TemplateRole = z.object({
  name: z.string(),
  description: z.string(),
  session: z.enum(["always", "founded", "never"]),
  spawns: z.array(z.string()),
  prompt: z.string().optional(),
});

export type TemplateRole = z.output<typeof TemplateRole>;

export const LIMIT_KEYS = ["concurrency", "depth", "messages_per_participant_per_minute", "max_respawn_per_hour"] as const;

export type LimitKey = (typeof LIMIT_KEYS)[number];

export const TemplatePrompt = z.object({ path: z.string(), bytes: z.number() });

export const Template = z.object({
  name: z.string(),
  summary: z.string(),
  origin: z.enum(["builtin", "edited", "yours"]),
  taskforce: z.boolean(),
  error: z.string().optional(),
  roles: z.array(TemplateRole),
  limits: z.partialRecord(z.enum(LIMIT_KEYS), z.string()),
  timers: z.array(z.object({ on: z.string(), after: z.string(), repeats: z.boolean() })),
  prompts: z.array(TemplatePrompt),
});

export type Template = z.output<typeof Template>;

export const TemplatesPage = z.object({
  templates: z.array(Template),
  pins: z.record(z.string(), RolePin),
  profiles: z.record(z.string(), RolePin),
  config: z.object({ path: z.string(), hash: z.string(), locked: z.string().optional(), harness: z.string() }),
});

export type TemplatesPage = z.output<typeof TemplatesPage>;

export const DiffLine = z.object({ kind: z.enum(["same", "add", "remove", "skip"]), text: z.string() });

export type DiffLine = z.output<typeof DiffLine>;

export const HarnessModel = z.object({ id: z.string(), name: z.string().optional(), context: z.number().optional(), levels: z.array(z.string()) });

export type HarnessModel = z.output<typeof HarnessModel>;

export const HarnessStatus = z.object({ name: z.string(), version: z.string(), ready: z.boolean(), note: z.string() });

export type HarnessStatus = z.output<typeof HarnessStatus>;

export interface Resolved {
  value?: string;
  // The `roles:` key it comes from, "profile" for harness/<harness>.json, or null when the founding session or the harness decides.
  from: string | null;
}

// Field by field, the first entry that sets it wins, in piggery's own order; then the harness's profile.
export function resolvePin(pins: Readonly<Record<string, RolePin>>, profiles: Readonly<Record<string, RolePin>>, template: string, role: string): Record<PinField, Resolved> {
  const field = (key: PinField): Resolved => {
    for (const from of [`${template}/${role}`, `${template}/*`, role, "*"]) {
      const value = pins[from]?.[key];
      if (value) return { value, from };
    }
    return { from: null };
  };
  const harness = field("harness");
  const own = (key: "model" | "thinking"): Resolved => {
    const pinned = field(key);
    const value = harness.value ? profiles[harness.value]?.[key] : undefined;
    return pinned.value || !value ? pinned : { value, from: "profile" };
  };
  return { harness, model: own("model"), thinking: own("thinking") };
}

export function samePin(a: RolePin | undefined, b: RolePin | undefined): boolean {
  return PIN_FIELDS.every((key) => (a?.[key] ?? "") === (b?.[key] ?? ""));
}

// Roles that share one prompt differ only in what runs them (dual-lens): the same model twice is one opinion, not two.
export function sameModelRoles(template: Template, pins: Readonly<Record<string, RolePin>>, profiles: Readonly<Record<string, RolePin>>): string[] {
  const byPrompt = new Map<string, TemplateRole[]>();
  for (const role of template.roles) if (role.prompt && role.session === "never") byPrompt.set(role.prompt, [...(byPrompt.get(role.prompt) ?? []), role]);
  for (const roles of byPrompt.values()) {
    if (roles.length < 2) continue;
    const runs = roles.map((role) => {
      const { harness, model } = resolvePin(pins, profiles, template.name, role.name);
      return `${harness.value ?? ""} ${model.value ?? ""}`;
    });
    if (new Set(runs).size < runs.length) return roles.map((role) => role.name);
  }
  return [];
}

export const TIERS = ["strong", "everyday", "light", "second"] as const;

export type Tier = (typeof TIERS)[number];

export type TierPins = Partial<Record<Tier, RolePin>>;

export const PRESETS = ["economy", "balanced", "strongest"] as const;

export type Preset = (typeof PRESETS)[number];

type Job = "lead" | "worker" | "second";

const PRESET_TIERS: Record<Preset, Record<Job, Tier>> = {
  economy: { lead: "everyday", worker: "light", second: "second" },
  balanced: { lead: "strong", worker: "everyday", second: "second" },
  strongest: { lead: "strong", worker: "strong", second: "second" },
};

const SECOND_ROLES = new Set(["reviewer", "oracle", "advisor", "lens-b"]);

function jobOf(role: TemplateRole): Job {
  if (SECOND_ROLES.has(role.name)) return "second";
  return role.spawns.length > 0 || role.name === "lens-a" ? "lead" : "worker";
}

export function presetPins(preset: Preset, template: Template, tiers: TierPins): PinChanges {
  const out: PinChanges = {};
  for (const role of template.roles) {
    const pin = tiers[PRESET_TIERS[preset][jobOf(role)]];
    if (role.session !== "always" && pin?.harness && pin.model) out[`${template.name}/${role.name}`] = { ...pin };
  }
  return out;
}

export function presetOf(template: Template, pins: Readonly<Record<string, RolePin>>, tiers: TierPins): Preset | null {
  return PRESETS.find((preset) => {
    const want = Object.entries(presetPins(preset, template, tiers));
    return want.length > 0 && want.every(([key, pin]) => samePin(pins[key], pin));
  }) ?? null;
}

// An alias like Claude's `opus` has its version only in its name ("Opus 5.6"). A number of four digits or more is a date.
function versionOf(model: HarnessModel): number[] {
  const id = model.id.split("/").pop() ?? "";
  return ((/\d/.test(id) ? id : (model.name ?? "")).match(/\d+/g) ?? []).map(Number).filter((n) => n < 1000);
}

function newest(models: readonly HarnessModel[], pattern: RegExp): HarnessModel | undefined {
  const found = models.filter((model) => pattern.test(model.id.split("/").pop() ?? ""));
  return found.sort((a, b) => {
    const [x, y] = [versionOf(a), versionOf(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0);
    return a.id.length - b.id.length;
  })[0];
}

export function nearestLevel(levels: readonly string[], want: string): string | undefined {
  if (levels.includes(want)) return want;
  const at = (level: string) => (ALL_LEVELS as readonly string[]).indexOf(level);
  return [...levels].filter((level) => at(level) >= 0).sort((a, b) => Math.abs(at(a) - at(want)) - Math.abs(at(b) - at(want)) || at(a) - at(b))[0];
}

// A first guess from what the harness offers; the user sets the tiers from there.
export function guessTiers(harness: string, models: readonly HarnessModel[]): TierPins {
  const pick = (pattern: RegExp, thinking: string): RolePin | undefined => {
    const model = newest(models, pattern);
    return model && { harness, model: model.id, ...(nearestLevel(model.levels, thinking) ? { thinking: nearestLevel(model.levels, thinking) } : {}) };
  };
  const tiers: TierPins = { strong: pick(/^(claude-)?opus/, "high"), everyday: pick(/^(claude-)?sonnet/, "medium"), light: pick(/^(claude-)?haiku/, "low"), second: pick(/^gpt-\d/, "medium") };
  return Object.fromEntries(Object.entries(tiers).filter(([, pin]) => pin !== undefined));
}
