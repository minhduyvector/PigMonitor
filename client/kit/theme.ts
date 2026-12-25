import type { PluginTheme } from "@getpaseo/plugin";
import type { TextStyle } from "react-native";
import { withAlpha } from "../../shared/piggery/palette.ts";

export const SPACING = { 0.5: 2, 1: 4, 1.5: 6, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32 } as const;

const FONT_SIZE = { code: 12, sm: 12, section: 13, base: 14, lg: 16 } as const;

export const ICON_SIZE = { sm: 14, md: 16 } as const;

export const RADIUS = { sm: 5, md: 6, lg: 8 } as const;

export const ROW_MIN = 44;

export const ROW_ONE = 36;

export const DOT = 8;


export const CARD_RADIUS = 12;

export const ORG_CARD = 248;

export const READABLE = 680;

export const KEY_WIDTH = 96;

export type Colour = keyof PluginTheme["colors"];

// On the web "monospace" alone is Courier in some browsers; the system's own code face comes first.
export const MONO = "document" in globalThis ? "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, monospace" : "monospace";

const ROLES = {
  label: { fontSize: FONT_SIZE.sm, lineHeight: 16, fontWeight: "400", colour: "foregroundMuted" },
  rowTitle: { fontSize: FONT_SIZE.base, lineHeight: 20, fontWeight: "400", colour: "foreground" },
  section: { fontSize: FONT_SIZE.section, lineHeight: 18, fontWeight: "600", colour: "foreground" },
  stat: { fontSize: 20, lineHeight: 24, fontWeight: "500", colour: "foreground" },
  detailTitle: { fontSize: FONT_SIZE.lg, lineHeight: 22, fontWeight: "500", colour: "foreground" },
  meta: { fontSize: FONT_SIZE.base, lineHeight: 20, fontWeight: "400", colour: "foregroundMuted" },
  code: { fontSize: FONT_SIZE.code, lineHeight: 18, fontWeight: "400", colour: "foreground", fontFamily: MONO },
  mono: { fontSize: 11.5, lineHeight: 16, fontWeight: "400", colour: "foregroundMuted", fontFamily: MONO },
} as const satisfies Record<string, TextStyle & { colour: Colour }>;

type Role = keyof typeof ROLES;

export function text(theme: PluginTheme, role: Role, colour?: Colour): TextStyle {
  const { colour: base, ...style } = ROLES[role];
  return { ...style, color: theme.colors[colour ?? base] };
}

export const COMPACT_BELOW = 720;

export const CHAT_SPLIT_MIN = 680;

export const LIST_WIDTH = 300;

export const LIST_MIN_WIDTH = 200;

export const AVATAR_LG = 36;

export const ROW_CHAT = 60;

function channels(colour: string): [number, number, number] | null {
  const hex = /^#([0-9a-f]{6})/i.exec(colour)?.[1];
  if (!hex) return null;
  return [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as [number, number, number];
}

export function mix(from: string, to: string, amount: number): string {
  const a = channels(from);
  const b = channels(to);
  if (!a || !b) return from;
  return `#${a.map((value, index) => Math.round(value + (b[index] - value) * amount).toString(16).padStart(2, "0")).join("")}`;
}

function luminance([r, g, b]: [number, number, number]): number {
  const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}

export function contrast(one: string, other: string): number {
  const a = channels(one);
  const b = channels(other);
  if (!a || !b) return 21;
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const THIN_CONTRAST = 4;

// The accent as a thin line or small words: a theme's accent is made to be a fill, so one too close to the background is drawn nearer the text's colour.
export function accentInk(theme: PluginTheme): string {
  const { accent, surface0, foreground } = theme.colors;
  for (let step = 0; step <= 6; step++) {
    const c = mix(accent, foreground, step / 10);
    if (contrast(c, surface0) >= THIN_CONTRAST) return c;
  }
  return foreground;
}

// What reads on a solid fill of `colour`.
export function onColour(colour: string): string {
  return contrast(colour, "#101413") >= contrast(colour, "#ffffff") ? "#101413" : "#ffffff";
}

export function hostColours(theme: PluginTheme) {
  return {
    surface3: mix(theme.colors.surface2, theme.colors.foreground, 0.1),
    foregroundExtraMuted: mix(theme.colors.foregroundMuted, theme.colors.surface0, 0.3),
    borderAccent: mix(theme.colors.border, theme.colors.foreground, 0.04),
  };
}

export function isDark(theme: PluginTheme): boolean {
  const c = channels(theme.colors.surface0);
  return c ? c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114 < 128 : true;
}

// Text in a palette colour on its own soft tint: the default palette is pastel, made for dark, so on light it is drawn deeper to stay readable.
export function ink(theme: PluginTheme, colour: string): string {
  return isDark(theme) ? colour : mix(colour, theme.colors.foreground, 0.45);
}

// A card as a raised face on a recessed tray, like TavrixUI's Agent Crew: the tray holds the card's footer.
export function cardSurfaces(theme: PluginTheme) {
  const { surface0, surface2, foreground } = theme.colors;
  return isDark(theme)
    ? { tray: surface0, face: surface2, edge: tint(foreground, "14"), fill: tint(foreground, "12") }
    : { tray: surface2, face: surface0, edge: tint(foreground, "12"), fill: tint(foreground, "0f") };
}

export const CONTENT_FONT = 15;
export const CONTENT_LINE = Math.round(CONTENT_FONT * 1.4);
export const STREAM_METADATA_FONT = 13;
export const MAX_CONTENT_WIDTH = 820;

export function tint(colour: string, alpha = "22"): string {
  return withAlpha(colour, alpha);
}
