import type { PluginTheme } from "@getpaseo/plugin";
import { Text, View } from "react-native";
import type { Piece } from "../../shared/piggery/segments.ts";
import type { Status } from "../../shared/piggery/view.ts";
import { statusColour, usePalette, type Palette } from "../piggery/palette.tsx";
import { ink, SPACING, text, tint } from "../kit/theme.ts";

const PAST_WORD_MIN = 64;

const STATE_WORDS: Record<Status, string> = { working: "working", waiting: "waiting", idle: "idle", gone: "gone" };

export function barColours(theme: PluginTheme, palette: Palette, status: Status, own: string): { fill: string; ink: string; border: string } {
  const c = statusColour(palette, status);
  if (status === "idle") return { fill: tint(own, "2a"), ink: theme.colors.foreground, border: tint(own, "88") };
  // TavrixUI's Agent Lanes: a soft fill, the text and edge in the state's colour.
  return { fill: tint(c, "2e"), ink: ink(theme, c), border: tint(c, "77") };
}

export function PastSegments({ theme, pieces, xOf, until, top, height, own }: { theme: PluginTheme; pieces: Piece[]; xOf: (t: number) => number; until: number; top: number; height: number; own: string }) {
  const palette = usePalette(theme);
  return (
    <>
      {pieces.map((piece, i) => {
        const left = xOf(piece.start);
        const room = (i + 1 < pieces.length ? xOf(pieces[i + 1].start) : until) - left;
        const width = Math.min(room, Math.max(2, xOf(piece.end) - left));
        const colours = barColours(theme, palette, piece.state, own);
        return (
          <View key={piece.start} pointerEvents="none" style={{ position: "absolute", left, width, top, height, borderRadius: 6, backgroundColor: colours.fill, borderWidth: 1, borderColor: colours.border, opacity: 0.85, overflow: "hidden", justifyContent: "center", paddingHorizontal: width >= PAST_WORD_MIN ? SPACING[2] : 0 }}>
            {width >= PAST_WORD_MIN ? (
              <Text style={[text(theme, "label"), { color: colours.ink, fontWeight: "600", lineHeight: 16 }]} numberOfLines={1}>
                {STATE_WORDS[piece.state]}
              </Text>
            ) : null}
          </View>
        );
      })}
    </>
  );
}
