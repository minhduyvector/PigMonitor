export interface TreeSpot {
  depth: number;
  firstChild: boolean;
  lastSibling: boolean;
  // For each level above this one, whether someone further down still hangs on it.
  through: boolean[];
}

export function treeSpotsOf(depths: number[]): TreeSpot[] {
  const shown: number[] = [];
  for (const depth of depths) shown.push(Math.min(depth, shown.length === 0 ? 0 : shown[shown.length - 1] + 1));
  return shown.map((depth, i) => {
    const later = shown.slice(i + 1);
    const nextAtOrAbove = later.find((d) => d <= depth);
    const through = Array.from({ length: Math.max(0, depth - 1) }, (_, level) => later.find((d) => d <= level + 1) === level + 1);
    return { depth, through, firstChild: depth > 0 && shown[i - 1] < depth, lastSibling: nextAtOrAbove === undefined || nextAtOrAbove < depth };
  });
}
