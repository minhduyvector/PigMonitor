import type { PluginTheme } from "@getpaseo/plugin";
import { View } from "react-native";
import { SPACING, tint } from "./theme.ts";
import type { TreeSpot } from "./tree-spots.ts";

export const TREE_STEP = 18;
const TREE_INK = "55";
const RAIL_INSET = 6;

export function treeIndent(depth: number): number {
  return SPACING[3] + depth * TREE_STEP;
}

export function TreeGuides({ theme, spot, reach }: { theme: PluginTheme; spot: TreeSpot; reach: number }) {
  if (spot.depth === 0) return null;
  const x = SPACING[3] + (spot.depth - 1) * TREE_STEP + RAIL_INSET;
  const top = spot.firstChild ? -reach : 0;
  const line = tint(theme.colors.foregroundMuted, TREE_INK);
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: x + TREE_STEP }}>
      {spot.through.map((on, i) => (on ? (
        <View key={i} style={{ position: "absolute", left: SPACING[3] + i * TREE_STEP + RAIL_INSET, top: 0, bottom: 0, width: 1, backgroundColor: line }} />
      ) : null))}
      <View style={{ position: "absolute", left: x, top, bottom: spot.lastSibling ? "50%" : 0, width: 1, backgroundColor: line }} />
      <View style={{ position: "absolute", left: x, top: "50%", width: TREE_STEP - 4, height: 1, backgroundColor: line }} />
    </View>
  );
}
